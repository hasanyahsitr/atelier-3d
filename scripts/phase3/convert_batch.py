#!/usr/bin/env python3
"""Resumable batch orchestrator: HF USD -> Blender GLB -> Meshopt+WebP GLB -> studio WebP thumbs.

Usage:
  python3 convert_batch.py --assets-file /home/antigravity/phase3_work/pilot_15.txt \
    --work-dir /home/antigravity/phase3_work \
    --blender /home/antigravity/phase3_work/tools/blender-5.2.6-linux-x64/blender \
    --node-path /home/antigravity/phase3_work/tools/gltf-opt/node_modules
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import shutil
import signal
import subprocess
import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import quote, urljoin

import urllib3

SCRIPT_DIR = Path(__file__).resolve().parent
BLENDER_SCRIPT = SCRIPT_DIR / "blender_usd_to_glb.py"
OPTIMIZE_SCRIPT = SCRIPT_DIR / "optimize_glb.mjs"
THUMB_SCRIPT = SCRIPT_DIR / "render_thumbs.py"

DEFAULT_HF_REPO = "nvidia/simready-assets"
DEFAULT_HF_REV = "c87614185fef57102b9c9dc1d44b5fa7a2a5d844"

_cache_locks_guard = threading.Lock()
_cache_locks: dict[str, threading.Lock] = {}
_log_lock = threading.Lock()


def get_cache_lock(key: str) -> threading.Lock:
    with _cache_locks_guard:
        lock = _cache_locks.get(key)
        if lock is None:
            lock = threading.Lock()
            _cache_locks[key] = lock
        return lock


def make_http(pool_size: int = 16) -> urllib3.PoolManager:
    return urllib3.PoolManager(
        num_pools=8,
        maxsize=max(pool_size, 8),
        retries=False,
        timeout=urllib3.Timeout(connect=15.0, read=120.0),
        headers={"User-Agent": "atelier-3d-phase3/1.0"},
    )


def parse_next_link(link_header: str) -> str | None:
    if not link_header:
        return None
    for part in link_header.split(","):
        if 'rel="next"' in part:
            return part.split(";", 1)[0].strip().strip("<>")
    return None


def http_get_json(http: urllib3.PoolManager, url: str, max_attempts: int = 5) -> tuple[object, str]:
    last_err: Exception | None = None
    for attempt in range(1, max_attempts + 1):
        try:
            resp = http.request("GET", url, redirect=False)
            if resp.status == 200:
                return json.loads(resp.data.decode("utf-8")), resp.headers.get("Link", "")
            if resp.status in (429, 500, 502, 503, 504):
                last_err = RuntimeError(f"HTTP {resp.status} for {url}")
            else:
                raise RuntimeError(f"HTTP {resp.status} for {url}")
        except Exception as exc:
            last_err = exc
            if "HTTP 40" in str(exc) and "HTTP 429" not in str(exc):
                raise
        time.sleep(min(20.0, 1.5 * attempt))
    raise RuntimeError(f"Failed GET JSON after {max_attempts} attempts: {last_err}")


def list_asset_files(http: urllib3.PoolManager, repo: str, rev: str, asset_id: str) -> list[dict]:
    files: list[dict] = []
    url: str | None = (
        f"https://huggingface.co/api/datasets/{repo}/tree/{rev}/{quote(asset_id, safe='')}"
        "?recursive=true&limit=1000"
    )
    while url:
        data, link = http_get_json(http, url)
        if not isinstance(data, list):
            raise RuntimeError(f"Unexpected tree response for {asset_id}")
        for entry in data:
            if entry.get("type") != "file":
                continue
            path = entry.get("path", "")
            size = int(entry.get("size") or 0)
            lfs = entry.get("lfs") or {}
            oid = lfs.get("oid") or entry.get("oid")
            if not oid:
                oid = hashlib.sha256(f"{rev}:{path}".encode("utf-8")).hexdigest()
            files.append({"path": path, "size": size, "oid": str(oid)})
        url = parse_next_link(link)
    return files


def is_needed_file(file_path: str) -> bool:
    if file_path.endswith(".metadata/LICENSE.txt"):
        return True
    if file_path.endswith(".metadata/com.nvidia.simready.root_usds.json"):
        return True
    if "/simready_usd/" not in file_path:
        return False
    if "/.thumbs/" in file_path or "/source_assets/" in file_path:
        return False
    return True


def download_stream_to_file(
    http: urllib3.PoolManager,
    url: str,
    dest: Path,
    expected_size: int,
    max_attempts: int = 5,
) -> None:
    last_err: Exception | None = None
    for attempt in range(1, max_attempts + 1):
        tmp = dest.with_name(f"{dest.name}.part-{os.getpid()}-{threading.get_ident()}")
        try:
            cur_url = url
            resp = None
            for _ in range(6):
                resp = http.request("GET", cur_url, redirect=False, preload_content=False)
                if resp.status in (301, 302, 303, 307, 308):
                    loc = resp.headers.get("Location")
                    try:
                        resp.drain_conn()
                    finally:
                        resp.close()
                    if not loc:
                        resp = None
                        break
                    cur_url = urljoin(cur_url, loc)
                    resp = None
                    continue
                break
            if resp is None:
                raise RuntimeError(f"No response for {url}")
            try:
                if resp.status != 200:
                    if resp.status in (429, 500, 502, 503, 504):
                        raise RuntimeError(f"HF HTTP {resp.status}")
                    raise RuntimeError(f"HF permanent HTTP {resp.status}")
                written = 0
                with tmp.open("wb") as out:
                    for chunk in resp.stream(1024 * 256):
                        out.write(chunk)
                        written += len(chunk)
            finally:
                try:
                    resp.drain_conn()
                except Exception:
                    pass
                resp.close()

            if expected_size > 0 and written != expected_size:
                raise RuntimeError(f"size mismatch got={written} expected={expected_size}")
            tmp.replace(dest)
            return
        except Exception as exc:
            tmp.unlink(missing_ok=True)
            last_err = exc
            if "HF permanent HTTP" in str(exc):
                raise
        time.sleep(min(20.0, 1.5 * attempt))
    raise RuntimeError(f"download failed for {url}: {last_err}")


def fetch_into_cache(
    http: urllib3.PoolManager,
    repo: str,
    rev: str,
    cache_dir: Path,
    file_entry: dict,
) -> tuple[Path, bool]:
    oid = file_entry["oid"]
    cached = cache_dir / oid[:2] / oid
    if cached.is_file() and (file_entry["size"] <= 0 or cached.stat().st_size == file_entry["size"]):
        return cached, True

    lock = get_cache_lock(oid)
    with lock:
        if cached.is_file() and (file_entry["size"] <= 0 or cached.stat().st_size == file_entry["size"]):
            return cached, True
        cached.parent.mkdir(parents=True, exist_ok=True)
        url = f"https://huggingface.co/datasets/{repo}/resolve/{rev}/{quote(file_entry['path'], safe='/')}"
        download_stream_to_file(http, url, cached, file_entry["size"])
        return cached, False


def link_or_copy(src: Path, dst: Path) -> None:
    dst.parent.mkdir(parents=True, exist_ok=True)
    if dst.exists():
        dst.unlink()
    try:
        os.link(src, dst)
    except OSError:
        shutil.copy2(src, dst)


def resolve_root_usd(asset_dir: Path) -> Path:
    root_json = asset_dir / ".metadata" / "com.nvidia.simready.root_usds.json"
    if root_json.is_file():
        payload = json.loads(root_json.read_text(encoding="utf-8"))
        entries = payload.get("entries") or []
        for rel in entries:
            candidate = asset_dir / rel
            if candidate.is_file():
                return candidate

    sim_dir = asset_dir / "simready_usd"
    for ext in ("*.usda", "*.usd", "*.usdc"):
        matches = sorted(sim_dir.glob(ext))
        if matches:
            return matches[0]
    raise FileNotFoundError(f"No root USD found in {asset_dir}")


def run_with_timeout(cmd: list[str], timeout_sec: int, env: dict[str, str] | None = None) -> subprocess.CompletedProcess[str]:
    proc = subprocess.Popen(
        cmd,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
        env=env,
        start_new_session=True,
    )
    try:
        stdout, stderr = proc.communicate(timeout=timeout_sec)
    except subprocess.TimeoutExpired:
        try:
            os.killpg(proc.pid, signal.SIGKILL)
        except ProcessLookupError:
            pass
        proc.communicate()
        raise RuntimeError(f"Command timed out after {timeout_sec}s: {' '.join(cmd)}")
    return subprocess.CompletedProcess(cmd, proc.returncode, stdout, stderr)


def validate_glb_file(path: Path) -> int:
    if not path.is_file():
        raise RuntimeError(f"GLB missing: {path}")
    size = path.stat().st_size
    if size < 12:
        raise RuntimeError(f"GLB too small ({size} bytes): {path}")
    with path.open("rb") as f:
        header = f.read(4)
    if header != b"glTF":
        raise RuntimeError(f"Invalid GLB magic header {header!r}: {path}")
    return size


def load_done_ids(manifest_path: Path) -> set[str]:
    if not manifest_path.is_file():
        return set()
    done: set[str] = set()
    with manifest_path.open("r", encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line:
                continue
            try:
                rec = json.loads(line)
                if rec.get("status") == "ok" and rec.get("asset"):
                    done.add(str(rec["asset"]))
            except json.JSONDecodeError:
                continue
    return done


def append_jsonl(path: Path, obj: dict) -> None:
    line = json.dumps(obj, ensure_ascii=False) + "\n"
    with _log_lock:
        with path.open("a", encoding="utf-8") as f:
            f.write(line)


def convert_one(
    asset_id: str,
    http: urllib3.PoolManager,
    args: argparse.Namespace,
    work_dir: Path,
) -> dict:
    t_total = time.time()
    cache_dir = work_dir / "cache"
    dl_dir = work_dir / "dl" / asset_id
    out_glb = work_dir / "out" / "glb" / f"{asset_id}.glb"
    tmp_glb = work_dir / "out" / "glb" / f".{asset_id}.tmp.glb"

    if dl_dir.exists():
        shutil.rmtree(dl_dir)
    dl_dir.mkdir(parents=True, exist_ok=True)

    try:
        # 1. List and download needed files
        t_dl = time.time()
        all_files = list_asset_files(http, args.hf_repo, args.hf_rev, asset_id)
        needed = [f for f in all_files if is_needed_file(f["path"])]
        if not needed:
            raise RuntimeError(f"No simready_usd files found for {asset_id}")

        dl_bytes = 0
        cache_hits = 0
        prefix = f"{asset_id}/"
        for fentry in needed:
            cached, was_hit = fetch_into_cache(http, args.hf_repo, args.hf_rev, cache_dir, fentry)
            if was_hit:
                cache_hits += 1
            rel = fentry["path"][len(prefix) :] if fentry["path"].startswith(prefix) else fentry["path"]
            link_or_copy(cached, dl_dir / rel)
            dl_bytes += fentry["size"]
        dl_sec = time.time() - t_dl

        # 2. Resolve root USD
        root_usd = resolve_root_usd(dl_dir)

        # 3. Blender USD -> raw GLB
        raw_glb = dl_dir / "raw.glb"
        t_bl = time.time()
        bl_res = run_with_timeout(
            [
                str(args.blender),
                "-b",
                "--factory-startup",
                "--threads",
                str(args.blender_threads),
                "--python-exit-code",
                "1",
                "--python",
                str(BLENDER_SCRIPT),
                "--",
                str(root_usd),
                str(raw_glb),
            ],
            timeout_sec=args.timeout_sec,
        )
        if bl_res.returncode != 0:
            tail = (bl_res.stderr or bl_res.stdout)[-1000:]
            raise RuntimeError(f"Blender failed (rc={bl_res.returncode}): {tail}")
        raw_bytes = validate_glb_file(raw_glb)
        blender_sec = time.time() - t_bl

        # 4. Optimize with glTF-Transform (WebP + Meshopt high)
        t_opt = time.time()
        opt_env = os.environ.copy()
        if args.node_path:
            opt_env["GLTF_OPT_NODE_MODULES"] = str(args.node_path)
            opt_env["NODE_PATH"] = str(args.node_path)
        opt_res = run_with_timeout(
            [
                "node",
                str(OPTIMIZE_SCRIPT),
                str(raw_glb),
                str(tmp_glb),
                str(args.max_texture),
            ],
            timeout_sec=max(300, args.timeout_sec // 2),
            env=opt_env,
        )
        if opt_res.returncode != 0:
            tail = (opt_res.stderr or opt_res.stdout)[-1000:]
            raise RuntimeError(f"optimize_glb failed (rc={opt_res.returncode}): {tail}")
        opt_bytes = validate_glb_file(tmp_glb)
        stats_line = [ln.strip() for ln in opt_res.stdout.splitlines() if ln.strip().startswith("{")][-1]
        opt_stats = json.loads(stats_line)
        tmp_glb.replace(out_glb)
        opt_sec = time.time() - t_opt

        rec = {
            "asset": asset_id,
            "status": "ok",
            "timestamp": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "rootUsd": str(root_usd.relative_to(dl_dir)),
            "files": len(needed),
            "cacheHits": cache_hits,
            "downloadBytes": dl_bytes,
            "rawBytes": raw_bytes,
            "glbBytes": opt_bytes,
            "downloadSec": round(dl_sec, 2),
            "blenderSec": round(blender_sec, 2),
            "optimizeSec": round(opt_sec, 2),
            "totalSec": round(time.time() - t_total, 2),
            "prototypesRemoved": opt_stats.get("prototypesRemoved", 0),
            "duplicateNodesRemoved": opt_stats.get("duplicateNodesRemoved", 0),
            "before": opt_stats.get("before"),
            "after": opt_stats.get("after"),
            "bounds": opt_stats.get("bounds"),
            "extensionsUsed": opt_stats.get("extensionsUsed"),
        }
        return rec
    finally:
        tmp_glb.unlink(missing_ok=True)
        shutil.rmtree(dl_dir, ignore_errors=True)


def prune_cache_if_needed(cache_dir: Path, max_cache_gb: float) -> None:
    if max_cache_gb <= 0 or not cache_dir.is_dir():
        return
    max_bytes = int(max_cache_gb * 1e9)
    target_bytes = int(max_bytes * 0.6)
    entries: list[tuple[float, int, Path]] = []
    total_bytes = 0
    for p in cache_dir.rglob("*"):
        if not p.is_file():
            continue
        try:
            st = p.stat()
        except FileNotFoundError:
            continue
        total_bytes += st.st_size
        entries.append((st.st_mtime, st.st_size, p))
    if total_bytes <= max_bytes:
        return
    entries.sort(key=lambda t: t[0])
    removed = 0
    freed = 0
    with _cache_locks_guard:
        for _mtime, sz, p in entries:
            if total_bytes - freed <= target_bytes:
                break
            try:
                p.unlink()
                freed += sz
                removed += 1
            except FileNotFoundError:
                continue
    if removed:
        print(
            f"[cache] Pruned {removed} oldest files, freed {freed/1e9:.2f} GB "
            f"(remaining {(total_bytes-freed)/1e9:.2f} GB)",
            flush=True,
        )


def main() -> None:
    parser = argparse.ArgumentParser(description="Convert SimReady USD assets to WebP+Meshopt GLBs")
    parser.add_argument("--assets-file", required=True, type=Path)
    parser.add_argument("--work-dir", default=Path("/home/antigravity/phase3_work"), type=Path)
    parser.add_argument(
        "--blender",
        default=Path("/home/antigravity/phase3_work/tools/blender-5.2.6-linux-x64/blender"),
        type=Path,
    )
    parser.add_argument(
        "--node-path",
        default=Path("/home/antigravity/phase3_work/tools/gltf-opt/node_modules"),
        type=Path,
    )
    parser.add_argument("--three-dir", default=None, type=Path, help="Optional Three.js directory for render_thumbs.py")
    parser.add_argument("--chrome", default=None, help="Optional Chrome executable path (pass empty string for Playwright Chromium)")
    parser.add_argument("--max-cache-gb", type=float, default=15.0, help="Prune content cache when exceeding this size (GB)")
    parser.add_argument("--workers", type=int, default=2)
    parser.add_argument("--blender-threads", type=int, default=2)
    parser.add_argument("--max-texture", type=int, default=1024)
    parser.add_argument("--timeout-sec", type=int, default=900)
    parser.add_argument("--hf-repo", default=DEFAULT_HF_REPO)
    parser.add_argument("--hf-rev", default=DEFAULT_HF_REV)
    parser.add_argument("--skip-thumbs", action="store_true")
    parser.add_argument("--force", action="store_true")
    args = parser.parse_args()

    work_dir = args.work_dir.resolve()
    out_dir = work_dir / "out"
    glb_dir = out_dir / "glb"
    thumb_dir = out_dir / "thumbs"
    manifest_path = out_dir / "manifest.jsonl"
    failures_path = out_dir / "failures.jsonl"
    for d in (work_dir / "cache", work_dir / "dl", glb_dir, thumb_dir):
        d.mkdir(parents=True, exist_ok=True)

    asset_ids = [
        ln.strip()
        for ln in args.assets_file.read_text(encoding="utf-8").splitlines()
        if ln.strip() and not ln.strip().startswith("#")
    ]
    done_ids = set() if args.force else load_done_ids(manifest_path)
    todo = [aid for aid in asset_ids if args.force or aid not in done_ids or not (glb_dir / f"{aid}.glb").is_file()]

    print(f"Batch start: total={len(asset_ids)} already_done={len(asset_ids)-len(todo)} todo={len(todo)} workers={args.workers}", flush=True)
    http = make_http(max(16, args.workers * 4))
    started = time.time()
    ok_records: list[dict] = []
    failed: list[tuple[str, str]] = []

    if todo:
        with ThreadPoolExecutor(max_workers=args.workers) as pool:
            futs = {pool.submit(convert_one, aid, http, args, work_dir): aid for aid in todo}
            completed = 0
            for fut in as_completed(futs):
                aid = futs[fut]
                completed += 1
                try:
                    rec = fut.result()
                    append_jsonl(manifest_path, rec)
                    ok_records.append(rec)
                    aft = rec["after"]
                    print(
                        f"[{completed:3d}/{len(todo)}] OK   {aid:42s} "
                        f"dl={rec['downloadBytes']/1e6:5.1f}MB raw={rec['rawBytes']/1e6:5.1f}MB "
                        f"glb={rec['glbBytes']/1e6:5.2f}MB tri={aft['triangles']:7d} "
                        f"tex={aft['textures']:2d} {rec['totalSec']:5.1f}s "
                        f"(dl={rec['downloadSec']:.1f} bl={rec['blenderSec']:.1f} opt={rec['optimizeSec']:.1f})",
                        flush=True,
                    )
                except Exception as exc:
                    err = {"asset": aid, "status": "error", "timestamp": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), "error": str(exc)}
                    append_jsonl(failures_path, err)
                    failed.append((aid, str(exc)))
                    print(f"[{completed:3d}/{len(todo)}] FAIL {aid}: {exc}", flush=True)
                if completed % 10 == 0:
                    prune_cache_if_needed(work_dir / "cache", args.max_cache_gb)

    prune_cache_if_needed(work_dir / "cache", args.max_cache_gb)
    wall_glb = time.time() - started

    thumb_sec = 0.0
    if not args.skip_thumbs:
        t_th = time.time()
        target_ids = [aid for aid in asset_ids if (glb_dir / f"{aid}.glb").is_file()]
        if target_ids:
            cmd = [
                sys.executable,
                str(THUMB_SCRIPT),
                "--glb-dir",
                str(glb_dir),
                "--thumb-dir",
                str(thumb_dir),
                "--only",
                ",".join(target_ids),
            ]
            if args.three_dir is not None:
                cmd.extend(["--three-dir", str(args.three_dir)])
            if args.chrome is not None:
                cmd.extend(["--chrome", str(args.chrome)])
            if args.force:
                cmd.append("--force")
            print(f"\nRendering studio thumbnails for {len(target_ids)} GLBs...", flush=True)
            res = subprocess.run(cmd, check=False)
            if res.returncode != 0:
                print("WARNING: Thumbnail renderer reported failures.", flush=True)
        thumb_sec = time.time() - t_th

    total_wall = time.time() - started
    total_raw_mb = sum(r["rawBytes"] for r in ok_records) / 1e6
    total_glb_mb = sum(r["glbBytes"] for r in ok_records) / 1e6
    total_webp_kb = sum(
        (thumb_dir / f"{aid}.webp").stat().st_size
        for aid in asset_ids
        if (thumb_dir / f"{aid}.webp").is_file()
    ) / 1024.0
    avg_sec = (total_wall / len(ok_records)) if ok_records else 0.0
    eta_842_hr = (avg_sec * 842) / 3600.0 if avg_sec > 0 else 0.0

    print("\n=== PHASE 3 BATCH SUMMARY ===")
    print(f"Succeeded: {len(ok_records)}/{len(todo)} | Failed: {len(failed)}")
    print(f"Raw GLB total: {total_raw_mb:.1f} MB -> Optimized GLB total: {total_glb_mb:.2f} MB")
    print(f"WebP thumbs total: {total_webp_kb:.1f} KB")
    print(f"Wall clock: GLB={wall_glb:.1f}s | Thumbs={thumb_sec:.1f}s | Total={total_wall:.1f}s")
    print(f"Throughput: {avg_sec:.1f}s/asset (wall, {args.workers} workers) -> Projected ETA for 842 assets: {eta_842_hr:.2f} h")
    if failed:
        print("Failures:", failed)
        raise SystemExit(1)


if __name__ == "__main__":
    main()
