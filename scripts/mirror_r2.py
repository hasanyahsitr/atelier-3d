#!/usr/bin/env python3
"""Resumable HF -> Cloudflare R2 mirror for ATELIER 3D GLB + WebP assets.

Environment variables:
  CLOUDFLARE_API_TOKEN (or CF_WORKERS_TOKEN) — Bearer token with R2 write access
  CLOUDFLARE_ACCOUNT_ID                      — Cloudflare account ID
  R2_BUCKET                                  — Target bucket (default: atelier-3d-assets)
  R2_PUBLIC_BASE                             — Public base URL (default: https://atelier-assets.hasanyahsi.com)
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import quote, urlencode, urljoin

import urllib3

ROOT = Path(__file__).resolve().parent.parent
CATALOG_PATH = ROOT / "public" / "data" / "catalog.v1.json"
META_PATH = ROOT / "public" / "data" / "meta.json"

DEFAULT_HF_REPO = "codepawl/simready-glb"
DEFAULT_HF_REV = "c8164c030c555b1fac02f4c4eebecb28e028d4d4"
IMMUTABLE_CACHE = "public, max-age=31536000, immutable"


def make_http(pool_size: int) -> urllib3.PoolManager:
    return urllib3.PoolManager(
        num_pools=8,
        maxsize=max(pool_size, 8),
        retries=False,
        timeout=urllib3.Timeout(connect=15.0, read=120.0),
        headers={"User-Agent": "atelier-3d-r2-mirror/1.0"},
    )


def fetch_hf_tree(http: urllib3.PoolManager, repo: str, rev: str, subdir: str) -> dict[str, int]:
    out: dict[str, int] = {}
    url = f"https://huggingface.co/api/datasets/{repo}/tree/{rev}/{subdir}?limit=1000"
    while url:
        resp = http.request("GET", url)
        if resp.status != 200:
            raise RuntimeError(f"HF tree {subdir} failed: HTTP {resp.status}")
        batch = json.loads(resp.data.decode("utf-8"))
        for entry in batch:
            if entry.get("type") == "file":
                name = entry["path"].split("/", 1)[1]
                out[name] = int(entry.get("size") or 0)
        link = resp.headers.get("Link", "")
        next_url = None
        for part in link.split(","):
            if 'rel="next"' in part:
                next_url = part.split(";")[0].strip().strip("<>")
        url = next_url
    return out


def list_r2_objects(
    http: urllib3.PoolManager,
    account_id: str,
    bucket: str,
    token: str,
) -> dict[str, int]:
    existing: dict[str, int] = {}
    cursor: str | None = None
    base = f"https://api.cloudflare.com/client/v4/accounts/{account_id}/r2/buckets/{bucket}/objects"
    auth = {"Authorization": f"Bearer {token}"}

    while True:
        params: dict[str, str] = {"per_page": "1000"}
        if cursor:
            params["cursor"] = cursor
        resp = http.request("GET", f"{base}?{urlencode(params)}", headers=auth)
        if resp.status != 200:
            raise RuntimeError(f"R2 list objects failed: HTTP {resp.status} {resp.data[:200]!r}")
        payload = json.loads(resp.data.decode("utf-8"))
        if not payload.get("success"):
            raise RuntimeError(f"R2 list objects unsuccessful: {payload.get('errors')}")

        objs = payload.get("result") or []
        for obj in objs:
            key = obj.get("key")
            size = obj.get("size")
            if isinstance(key, str) and size is not None:
                existing[key] = int(size)

        info = payload.get("result_info") or {}
        if info.get("is_truncated") and info.get("cursor"):
            cursor = str(info["cursor"])
        else:
            break

    return existing


def download_with_retry(
    http: urllib3.PoolManager,
    url: str,
    expected_size: int,
    max_attempts: int = 4,
) -> bytes:
    last_err: Exception | None = None
    for attempt in range(1, max_attempts + 1):
        try:
            cur_url = url
            resp = None
            for _ in range(6):
                resp = http.request("GET", cur_url, redirect=False)
                if resp.status in (301, 302, 303, 307, 308):
                    loc = resp.headers.get("Location")
                    if not loc:
                        break
                    cur_url = urljoin(cur_url, loc)
                    continue
                break
            if resp is not None and resp.status == 200:
                data = resp.data
                if len(data) == expected_size:
                    return data
                raise RuntimeError(f"size mismatch got={len(data)} expected={expected_size}")
            status = resp.status if resp is not None else 0
            if status in (429, 500, 502, 503, 504):
                last_err = RuntimeError(f"HF HTTP {status}")
            else:
                raise RuntimeError(f"HF HTTP {status}")
        except Exception as exc:
            last_err = exc
        if attempt < max_attempts:
            time.sleep(min(12.0, 0.8 * (2 ** (attempt - 1))))
    raise RuntimeError(f"download failed after {max_attempts} attempts: {last_err}")


class RateLimiter:
    """Thread-safe minimum-interval limiter for Cloudflare v4 REST API requests."""

    def __init__(self, rate_per_sec: float) -> None:
        self._interval = 1.0 / rate_per_sec if rate_per_sec > 0 else 0.0
        self._lock = threading.Lock()
        self._next_time = 0.0

    def wait(self) -> None:
        if self._interval <= 0:
            return
        with self._lock:
            now = time.monotonic()
            if now < self._next_time:
                delay = self._next_time - now
                self._next_time += self._interval
            else:
                delay = 0.0
                self._next_time = now + self._interval
        if delay > 0:
            time.sleep(delay)

    def backoff(self, seconds: float) -> None:
        with self._lock:
            target = time.monotonic() + max(0.0, seconds)
            if target > self._next_time:
                self._next_time = target


def upload_r2_with_retry(
    http: urllib3.PoolManager,
    account_id: str,
    bucket: str,
    token: str,
    key: str,
    data: bytes,
    content_type: str,
    limiter: RateLimiter | None = None,
    max_attempts: int = 5,
) -> None:
    encoded_key = quote(key, safe="/")
    url = (
        f"https://api.cloudflare.com/client/v4/accounts/{account_id}"
        f"/r2/buckets/{bucket}/objects/{encoded_key}"
    )
    headers = {
        "Authorization": f"Bearer {token}",
        "Content-Type": content_type,
        "Cache-Control": IMMUTABLE_CACHE,
        "Content-Length": str(len(data)),
    }
    last_err: Exception | None = None
    for attempt in range(1, max_attempts + 1):
        try:
            if limiter is not None:
                limiter.wait()
            resp = http.request("PUT", url, body=data, headers=headers)
            if resp.status in (200, 201):
                return
            if resp.status == 429:
                retry_after_raw = resp.headers.get("Retry-After", "")
                try:
                    cooldown = float(retry_after_raw) if retry_after_raw else 60.0
                except ValueError:
                    cooldown = 60.0
                if limiter is not None:
                    limiter.backoff(cooldown)
                last_err = RuntimeError(f"R2 HTTP 429 (cooldown {cooldown:.0f}s)")
                time.sleep(cooldown)
                continue
            if resp.status in (500, 502, 503, 504):
                last_err = RuntimeError(f"R2 HTTP {resp.status} {resp.data[:160]!r}")
            else:
                raise RuntimeError(f"R2 HTTP {resp.status} {resp.data[:200]!r}")
        except Exception as exc:
            last_err = exc
        if attempt < max_attempts:
            time.sleep(min(20.0, 1.0 * (2 ** (attempt - 1))))
    raise RuntimeError(f"upload failed after {max_attempts} attempts: {last_err}")


def transfer_one(
    http: urllib3.PoolManager,
    account_id: str,
    bucket: str,
    token: str,
    task: tuple[str, str, int, str],
    limiter: RateLimiter | None = None,
) -> tuple[str, int]:
    key, hf_url, expected_size, content_type = task
    data = download_with_retry(http, hf_url, expected_size)
    upload_r2_with_retry(http, account_id, bucket, token, key, data, content_type, limiter=limiter)
    return key, len(data)


def update_catalog_files(
    glb_sizes: dict[str, int],
    public_base: str,
) -> None:
    catalog = json.loads(CATALOG_PATH.read_text(encoding="utf-8"))
    meta = json.loads(META_PATH.read_text(encoding="utf-8"))

    total_glb_bytes = 0
    for item in catalog:
        if item.get("hasGlb"):
            sz = glb_sizes.get(f"{item['id']}.glb")
            if not sz or sz <= 0:
                raise RuntimeError(f"Missing verified GLB size for {item['id']}")
            item["glbBytes"] = sz
            total_glb_bytes += sz
        else:
            item.pop("glbBytes", None)

    base = public_base.rstrip("/")
    meta["version"] = "v4-r2"
    meta["generatedAt"] = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    meta["endpoints"]["glbBase"] = f"{base}/glb/"
    meta["endpoints"]["thumbBase"] = f"{base}/thumbs/"
    meta["totals"]["glbBytes"] = total_glb_bytes

    cat_text = json.dumps(catalog, ensure_ascii=False, separators=(",", ":"))
    meta_text = json.dumps(meta, ensure_ascii=False, indent=2) + "\n"
    if "drive.google.com" in cat_text or "drive.google.com" in meta_text:
        raise RuntimeError("SECURITY: drive.google.com detected in public JSON!")

    CATALOG_PATH.write_text(cat_text, encoding="utf-8")
    META_PATH.write_text(meta_text, encoding="utf-8")
    print(
        f"Updated catalog.v1.json and meta.json: "
        f"endpoints={base}, total_glb_bytes={total_glb_bytes:,} ({total_glb_bytes/1e9:.3f} GB)",
        flush=True,
    )


def main() -> int:
    parser = argparse.ArgumentParser(description="Mirror ATELIER 3D GLB/WebP assets to Cloudflare R2")
    parser.add_argument("--workers", type=int, default=6)
    parser.add_argument("--rate-limit", type=float, default=3.0, help="Max R2 PUT req/s (0 = unlimited)")
    parser.add_argument("--limit", type=int, default=0, help="Max missing files to upload (0 = all)")
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--update-catalog", action="store_true")
    parser.add_argument("--hf-repo", default=DEFAULT_HF_REPO)
    parser.add_argument("--hf-rev", default=DEFAULT_HF_REV)
    args = parser.parse_args()

    token = (
        os.environ.get("R2_API_TOKEN")
        or os.environ.get("CF_WORKERS_TOKEN")
        or os.environ.get("CLOUDFLARE_API_TOKEN")
    )
    account_id = os.environ.get("CLOUDFLARE_ACCOUNT_ID", "").strip()
    bucket = os.environ.get("R2_BUCKET", "atelier-3d-assets").strip()
    public_base = os.environ.get("R2_PUBLIC_BASE", "https://atelier-assets.hasanyahsi.com").strip()

    if not account_id:
        print("ERROR: CLOUDFLARE_ACCOUNT_ID is required", file=sys.stderr)
        return 2
    if not token and not args.dry_run:
        print("ERROR: CLOUDFLARE_API_TOKEN or CF_WORKERS_TOKEN is required", file=sys.stderr)
        return 2

    http = make_http(args.workers + 8)
    catalog = json.loads(CATALOG_PATH.read_text(encoding="utf-8"))
    glb_ids = [a["id"] for a in catalog if a.get("hasGlb")]

    print(f"Fetching HF tree for {args.hf_repo}@{args.hf_rev[:8]}...", flush=True)
    hf_glb = fetch_hf_tree(http, args.hf_repo, args.hf_rev, "glb")
    hf_th = fetch_hf_tree(http, args.hf_repo, args.hf_rev, "thumbs")

    # Prioritize thumbs + first catalog items so early smoke tests hit real hero assets
    tasks: list[tuple[str, str, int, str]] = []
    missing_from_hf = 0
    for aid in glb_ids:
        th_name = f"{aid}.webp"
        if th_name in hf_th:
            tasks.append(
                (
                    f"thumbs/{th_name}",
                    f"https://huggingface.co/datasets/{args.hf_repo}/resolve/{args.hf_rev}/thumbs/{quote(th_name)}",
                    hf_th[th_name],
                    "image/webp",
                )
            )
        else:
            missing_from_hf += 1

        glb_name = f"{aid}.glb"
        if glb_name in hf_glb:
            tasks.append(
                (
                    f"glb/{glb_name}",
                    f"https://huggingface.co/datasets/{args.hf_repo}/resolve/{args.hf_rev}/glb/{quote(glb_name)}",
                    hf_glb[glb_name],
                    "model/gltf-binary",
                )
            )
        else:
            missing_from_hf += 1

    if missing_from_hf:
        print(f"ERROR: {missing_from_hf} catalog files missing from HF tree", file=sys.stderr)
        return 1

    total_expected_bytes = sum(t[2] for t in tasks)
    print(
        f"Catalog expects {len(tasks)} files ({total_expected_bytes/1e9:.3f} GB). Listing R2 bucket '{bucket}'...",
        flush=True,
    )
    existing = list_r2_objects(http, account_id, bucket, token) if token else {}
    pending = [t for t in tasks if existing.get(t[0]) != t[2]]
    already_ok = len(tasks) - len(pending)
    print(
        f"R2 existing verified: {already_ok}/{len(tasks)} | pending: {len(pending)} "
        f"({sum(t[2] for t in pending)/1e9:.3f} GB)",
        flush=True,
    )

    if args.dry_run:
        return 0

    if args.limit > 0:
        pending = pending[: args.limit]
        print(f"Limiting run to {len(pending)} files: {[t[0] for t in pending]}", flush=True)

    failed: list[tuple[str, str]] = []
    done = 0
    bytes_sent = 0
    t0 = time.monotonic()
    lock = threading.Lock()

    limiter = RateLimiter(args.rate_limit) if args.rate_limit > 0 else None
    if pending:
        with ThreadPoolExecutor(max_workers=max(1, args.workers)) as pool:
            futs = {
                pool.submit(transfer_one, http, account_id, bucket, token, task, limiter): task
                for task in pending
            }
            for fut in as_completed(futs):
                task = futs[fut]
                try:
                    key, nbytes = fut.result()
                    with lock:
                        done += 1
                        bytes_sent += nbytes
                        if done % 200 == 0 or done == len(pending):
                            elapsed = max(time.monotonic() - t0, 0.001)
                            rate = (bytes_sent / 1e6) / elapsed
                            print(
                                f"Progress: {done}/{len(pending)} | "
                                f"{bytes_sent/1e9:.3f} GB | {rate:.1f} MB/s | "
                                f"failed={len(failed)}",
                                flush=True,
                            )
                except Exception as exc:
                    with lock:
                        failed.append((task[0], str(exc)))
                        print(f"FAIL {task[0]}: {exc}", file=sys.stderr, flush=True)

    if failed:
        print(f"Finished with {len(failed)} failures.", file=sys.stderr, flush=True)
        return 1

    if args.update_catalog:
        print("Re-verifying complete R2 bucket before updating catalog...", flush=True)
        verified = list_r2_objects(http, account_id, bucket, token)
        still_missing = [t[0] for t in tasks if verified.get(t[0]) != t[2]]
        if still_missing:
            print(
                f"ERROR: {len(still_missing)} objects still missing/mismatched in R2 (first 5: {still_missing[:5]})",
                file=sys.stderr,
            )
            return 1
        print(f"Verified 100%: {len(tasks)}/{len(tasks)} objects match exact byte sizes in R2!", flush=True)
        update_catalog_files(hf_glb, public_base)

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
