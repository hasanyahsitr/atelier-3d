#!/usr/bin/env python3
"""Upload converted Phase 3 GLB + WebP assets to Cloudflare R2 and update catalog/meta JSON.

Environment variables:
  R2_API_TOKEN / CF_WORKERS_TOKEN / CLOUDFLARE_API_TOKEN — Bearer token with R2 write access
  CLOUDFLARE_ACCOUNT_ID                                  — Cloudflare account ID
  R2_BUCKET                                              — Target bucket (default: atelier-3d-assets)
  R2_PUBLIC_BASE                                         — Public base URL (default: https://atelier-assets.hasanyahsi.com)
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import threading
import time
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import quote, urlencode

import urllib3

ROOT = Path(__file__).resolve().parents[2]
CATALOG_PATH = ROOT / "public" / "data" / "catalog.v1.json"
META_PATH = ROOT / "public" / "data" / "meta.json"
IMMUTABLE_CACHE = "public, max-age=31536000, immutable"
DEFAULT_ACCOUNT_ID = "4a7b08de3e961137ca75c8d7599ba534"
DEFAULT_BUCKET = "atelier-3d-assets"
DEFAULT_PUBLIC_BASE = "https://atelier-assets.hasanyahsi.com"


class RateLimiter:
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


def pick_token() -> str:
    for var in ("R2_API_TOKEN", "CF_WORKERS_TOKEN", "CLOUDFLARE_API_TOKEN"):
        val = (os.environ.get(var) or "").strip()
        if val:
            return val
    raise SystemExit("Missing R2_API_TOKEN / CF_WORKERS_TOKEN / CLOUDFLARE_API_TOKEN")


def make_http() -> urllib3.PoolManager:
    return urllib3.PoolManager(
        num_pools=4,
        maxsize=12,
        retries=False,
        timeout=urllib3.Timeout(connect=15.0, read=120.0),
        headers={"User-Agent": "atelier-3d-phase3-publish/1.0"},
    )


def list_r2_objects(http: urllib3.PoolManager, account_id: str, bucket: str, token: str) -> dict[str, int]:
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
            raise RuntimeError(f"R2 list objects failed: HTTP {resp.status}")
        payload = json.loads(resp.data.decode("utf-8"))
        if not payload.get("success"):
            raise RuntimeError(f"R2 list objects unsuccessful: {payload.get('errors')}")
        for obj in payload.get("result") or []:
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


def upload_r2_object(
    http: urllib3.PoolManager,
    account_id: str,
    bucket: str,
    token: str,
    key: str,
    data: bytes,
    content_type: str,
    limiter: RateLimiter,
    max_attempts: int = 5,
) -> None:
    url = (
        f"https://api.cloudflare.com/client/v4/accounts/{account_id}"
        f"/r2/buckets/{bucket}/objects/{quote(key, safe='/')}"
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
            limiter.wait()
            resp = http.request("PUT", url, body=data, headers=headers)
            if resp.status in (200, 201):
                return
            if resp.status == 429:
                ra = resp.headers.get("Retry-After", "")
                try:
                    cooldown = float(ra) if ra else 60.0
                except ValueError:
                    cooldown = 60.0
                limiter.backoff(cooldown)
                last_err = RuntimeError(f"R2 HTTP 429 cooldown={cooldown:.0f}s")
                time.sleep(cooldown)
                continue
            if resp.status in (500, 502, 503, 504):
                last_err = RuntimeError(f"R2 HTTP {resp.status}")
            else:
                raise RuntimeError(f"R2 HTTP {resp.status}")
        except Exception as exc:
            last_err = exc
        if attempt < max_attempts:
            time.sleep(min(20.0, 1.5 * (2 ** (attempt - 1))))
    raise RuntimeError(f"Upload failed for {key}: {last_err}")


def head_verify(http: urllib3.PoolManager, url: str, expected_size: int) -> None:
    for attempt in range(1, 5):
        resp = http.request("HEAD", url)
        if resp.status == 200:
            cl = resp.headers.get("Content-Length")
            if cl is not None and int(cl) == expected_size:
                return
            raise RuntimeError(f"HEAD size mismatch for {url}: got={cl} expected={expected_size}")
        if attempt < 4:
            time.sleep(1.5 * attempt)
    raise RuntimeError(f"HEAD verify failed for {url}: HTTP {resp.status}")


def update_catalog(verified_glb_bytes: dict[str, int], version: str, public_base: str) -> None:
    catalog: list[dict] = json.loads(CATALOG_PATH.read_text(encoding="utf-8"))
    meta: dict = json.loads(META_PATH.read_text(encoding="utf-8"))

    existing_glb: list[dict] = []
    newly_glb: list[dict] = []
    still_usd: list[dict] = []

    for item in catalog:
        aid = item["id"]
        if item.get("hasGlb"):
            existing_glb.append(item)
        elif aid in verified_glb_bytes:
            item["hasGlb"] = True
            item["glbBytes"] = verified_glb_bytes[aid]
            newly_glb.append(item)
        else:
            still_usd.append(item)

    newly_glb.sort(key=lambda x: (x["catId"], x["id"].lower()))
    reordered = existing_glb + newly_glb + still_usd

    assert len(reordered) == 3285, f"Expected 3285 items, got {len(reordered)}"
    assert len({x["id"] for x in reordered}) == 3285, "Duplicate IDs detected!"

    glb_ready = sum(1 for x in reordered if x.get("hasGlb"))
    pending_usd = len(reordered) - glb_ready
    total_glb_bytes = sum(int(x.get("glbBytes") or 0) for x in reordered if x.get("hasGlb"))

    cat_glb_counts: dict[str, int] = {}
    for x in reordered:
        if x.get("hasGlb"):
            cat_glb_counts[x["catId"]] = cat_glb_counts.get(x["catId"], 0) + 1

    for c in meta["categories"]:
        c["glbCount"] = cat_glb_counts.get(c["id"], 0)

    base = public_base.rstrip("/")
    meta["version"] = version
    meta["generatedAt"] = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    meta["endpoints"]["glbBase"] = f"{base}/glb/"
    meta["endpoints"]["thumbBase"] = f"{base}/thumbs/"
    meta["totals"]["glbReady"] = glb_ready
    meta["totals"]["pendingUsd"] = pending_usd
    meta["totals"]["glbBytes"] = total_glb_bytes

    catalog_json = json.dumps(reordered, ensure_ascii=False, separators=(",", ":"))
    meta_json = json.dumps(meta, ensure_ascii=False, indent=2)

    assert "drive.google.com" not in catalog_json and "drive_file_id" not in catalog_json
    assert "drive.google.com" not in meta_json and "drive_file_id" not in meta_json
    assert glb_ready + pending_usd == 3285

    CATALOG_PATH.write_text(catalog_json, encoding="utf-8")
    META_PATH.write_text(meta_json, encoding="utf-8")
    print(
        f"Catalog updated: version={version} glbReady={glb_ready} (+{len(newly_glb)} new) "
        f"pendingUsd={pending_usd} totalGlbGB={total_glb_bytes/1e9:.3f}"
    )


def sync_from_r2(
    http: urllib3.PoolManager,
    account_id: str,
    bucket: str,
    token: str,
    public_base: str,
    version: str,
) -> None:
    print(f"Listing R2 bucket {bucket} for full sync...")
    existing = list_r2_objects(http, account_id, bucket, token)
    print(f"Existing R2 objects: {len(existing)}")

    catalog: list[dict] = json.loads(CATALOG_PATH.read_text(encoding="utf-8"))
    new_glb_bytes: dict[str, int] = {}
    sample_verify: list[tuple[str, int]] = []

    for item in catalog:
        aid = item["id"]
        if item.get("hasGlb"):
            continue
        gkey = f"glb/{aid}.glb"
        tkey = f"thumbs/{aid}.webp"
        gsize = existing.get(gkey, 0)
        tsize = existing.get(tkey, 0)
        if gsize >= 12 and tsize >= 12:
            new_glb_bytes[aid] = gsize
            if len(sample_verify) < 20:
                sample_verify.append((gkey, gsize))
                sample_verify.append((tkey, tsize))

    if not new_glb_bytes:
        print("No new GLB+WebP pairs found in R2 beyond catalog.")
        return

    print(f"Found {len(new_glb_bytes)} newly available GLB+WebP pairs in R2.")
    print(f"Running sample HEAD verification on {len(sample_verify)} objects...")
    for key, size in sample_verify:
        head_verify(http, f"{public_base}/{quote(key, safe='/')}", size)
    print(f"Sample HEAD verified: {len(sample_verify)}/{len(sample_verify)} OK on {public_base}")

    update_catalog(new_glb_bytes, version, public_base)


def main() -> None:
    parser = argparse.ArgumentParser(description="Publish Phase 3 GLB + WebP outputs to R2 and update catalog")
    parser.add_argument("--out-dir", type=Path, help="Local directory containing glb/ and thumbs/")
    parser.add_argument("--assets-file", type=Path, help="Text file with one asset ID per line")
    parser.add_argument("--version", default="", help="Catalog meta.version string (required unless --upload-only)")
    parser.add_argument("--rate-limit", type=float, default=3.0)
    parser.add_argument(
        "--upload-only",
        action="store_true",
        help="Upload and HEAD-verify without modifying public/data/catalog.v1.json or meta.json",
    )
    parser.add_argument(
        "--sync-from-r2",
        action="store_true",
        help="Discover all completed GLB+WebP pairs already in R2 and update local catalog/meta JSON",
    )
    args = parser.parse_args()

    account_id = (os.environ.get("CLOUDFLARE_ACCOUNT_ID") or DEFAULT_ACCOUNT_ID).strip()
    bucket = (os.environ.get("R2_BUCKET") or DEFAULT_BUCKET).strip()
    public_base = (os.environ.get("R2_PUBLIC_BASE") or DEFAULT_PUBLIC_BASE).strip().rstrip("/")
    token = pick_token()
    http = make_http()

    if args.sync_from_r2:
        if not args.version.strip():
            raise SystemExit("--version is required with --sync-from-r2")
        sync_from_r2(http, account_id, bucket, token, public_base, args.version.strip())
        return

    if not args.out_dir or not args.assets_file:
        raise SystemExit("--out-dir and --assets-file are required unless --sync-from-r2 is set")
    if not args.upload_only and not args.version.strip():
        raise SystemExit("--version is required unless --upload-only is set")

    asset_ids = [
        ln.strip()
        for ln in args.assets_file.read_text(encoding="utf-8").splitlines()
        if ln.strip() and not ln.strip().startswith("#")
    ]
    glb_dir = args.out_dir / "glb"
    thumb_dir = args.out_dir / "thumbs"

    local_files: list[tuple[str, Path, str, int]] = []
    glb_bytes_map: dict[str, int] = {}
    for aid in asset_ids:
        gp = glb_dir / f"{aid}.glb"
        tp = thumb_dir / f"{aid}.webp"
        if not gp.is_file() or not tp.is_file():
            raise FileNotFoundError(f"Missing converted output for {aid}: glb={gp.is_file()} thumb={tp.is_file()}")
        gs = gp.stat().st_size
        ts = tp.stat().st_size
        if gs < 12 or ts < 12:
            raise RuntimeError(f"Invalid tiny output for {aid}: glb={gs} thumb={ts}")
        glb_bytes_map[aid] = gs
        local_files.append((f"glb/{aid}.glb", gp, "model/gltf-binary", gs))
        local_files.append((f"thumbs/{aid}.webp", tp, "image/webp", ts))

    print(f"Listing R2 bucket {bucket}...")
    existing = list_r2_objects(http, account_id, bucket, token)
    print(f"Existing R2 objects: {len(existing)}")

    limiter = RateLimiter(args.rate_limit)
    uploaded = 0
    skipped = 0
    for key, path, ctype, size in local_files:
        if existing.get(key) == size:
            skipped += 1
            continue
        upload_r2_object(http, account_id, bucket, token, key, path.read_bytes(), ctype, limiter)
        uploaded += 1
        print(f"  PUT {key} ({size} bytes)")

    print(f"Upload done: uploaded={uploaded} skipped={skipped} total={len(local_files)}")

    print("Running public HEAD verification...")
    for key, _path, _ctype, size in local_files:
        head_verify(http, f"{public_base}/{quote(key, safe='/')}", size)
    print(f"HEAD verified: {len(local_files)}/{len(local_files)} OK on {public_base}")

    if args.upload_only:
        print("Upload-only mode: skipped updating local catalog JSON.")
        return

    update_catalog(glb_bytes_map, args.version.strip(), public_base)


if __name__ == "__main__":
    main()

