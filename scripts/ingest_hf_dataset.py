#!/usr/bin/env python3
"""Download Kenney 3D (CC0) and Smithsonian Open Access 3D (CC0) GLB packs
from Hugging Face, validate magic bytes, bulk-upload web GLBs + studio WebP
thumbnails to Cloudflare R2 via a temporary Worker, and emit compact catalog
shards + unified meta.json (v6-multi) without modifying catalog.v1.json.
"""

from __future__ import annotations

import argparse
import collections
import concurrent.futures
import json
import os
import re
import shutil
import sys
import threading
import time
import urllib.parse
from datetime import datetime, timezone
from pathlib import Path

import urllib3

PORTAL_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = PORTAL_DIR / "public" / "data"
WORK_ROOT = Path("/tmp/hf_ingest")

SOURCES_CFG = {
    "kenney": {
        "repo_id": "codepawl/kenney-glb",
        "prefix": "kenney",
        "id_prefix": "kenney__",
        "catalog_file": "catalog.kenney.json",
        "name_tr": "Kenney 3D",
        "name_en": "Kenney 3D",
        "license": "CC0-1.0",
        "repo_url": "https://huggingface.co/datasets/codepawl/kenney-glb",
        "origin_url": "https://kenney.nl/assets?q=3d",
    },
    "smithsonian": {
        "repo_id": "codepawl/smithsonian-3d-glb",
        "prefix": "smithsonian",
        "id_prefix": "si__",
        "catalog_file": "catalog.smithsonian.json",
        "name_tr": "Smithsonian 3D",
        "name_en": "Smithsonian 3D",
        "license": "CC0-1.0",
        "repo_url": "https://huggingface.co/datasets/codepawl/smithsonian-3d-glb",
        "origin_url": "https://3d.si.edu",
    },
    "quaternius": {
        "repo_id": "codepawl/quaternius-glb",
        "prefix": "quaternius",
        "id_prefix": "quat__",
        "catalog_file": "catalog.quaternius.json",
        "name_tr": "Quaternius 3D",
        "name_en": "Quaternius 3D",
        "license": "CC0-1.0",
        "repo_url": "https://huggingface.co/datasets/codepawl/quaternius-glb",
        "origin_url": "https://quaternius.com",
    },
}

KENNEY_CAT_DEFS = [
    ("k-sci", "Bilim Kurgu & Uzay", "Sci-Fi & Space", {"blaster-kit", "modular-space-kit", "space-kit", "space-station-kit"}),
    ("k-city", "Şehir & Ulaşım", "City & Vehicles", {"building-kit", "car-kit", "city-kit-commercial", "city-kit-industrial", "city-kit-roads", "city-kit-suburban", "modular-buildings", "racing-kit", "retro-urban-kit", "toy-car-kit", "train-kit", "watercraft-kit"}),
    ("k-nature", "Doğa & Hayatta Kalma", "Nature & Survival", {"hexagon-kit", "mini-forest", "modular-cave-kit", "nature-kit", "survival-kit"}),
    ("k-fantasy", "Fantastik & Zindan", "Fantasy & Dungeon", {"castle-kit", "fantasy-town-kit", "graveyard-kit", "mini-dungeon", "modular-dungeon-kit", "pirate-kit", "retro-fantasy-kit", "tower-defense-kit"}),
    ("k-interior", "İç Mekan & Yaşam", "Interior & Food", {"food-kit", "furniture-kit", "holiday-kit", "mini-shop"}),
    ("k-chars", "Karakter & Yaratıklar", "Characters & Pets", {"blocky-characters", "cube-pets", "mini-characters"}),
    ("k-arcade", "Oyun & Platform", "Arcade & Platformer", {"brick-kit", "coaster-kit", "marble-kit", "mini-arcade", "mini-arena", "mini-skate", "minigolf-kit", "platformer-kit"}),
    ("k-ind", "Endüstri & Prototip", "Industry & Prototype", {"factory-kit", "prototype-kit"}),
]
KENNEY_KIT_TO_CAT = {
    slug: cat_id for cat_id, _tr, _en, slugs in KENNEY_CAT_DEFS for slug in slugs
}

QUATERNIUS_CAT_DEFS = [
    ("q-chars", "Animasyonlu Karakterler", "Animated Characters", {"animatedalien", "animatedman", "animatedmen", "animatedwoman", "animatedwomen", "animatedzombie", "animatedrobot", "animatedmech", "knightcharacter", "rpgcharacters", "easyenemy", "animatedmonster", "cutemonsters"}),
    ("q-creatures", "Hayvanlar & Dinozorlar", "Animals & Dinosaurs", {"animateddinosaurs", "farmanimal", "cutefish", "animatedfish"}),
    ("q-fantasy", "Orta Çağ & Zindan", "Medieval & Dungeons", {"modulardungeon", "medievaldungeon", "modularmedievalbuildings", "medievalvillage", "medievalweapons", "rpg"}),
    ("q-scifi", "Bilim Kurgu & Cyberpunk", "Sci-Fi & Cyberpunk", {"cyberpunkgamekit", "spaceships", "scifigun", "turretpack", "animatedguns", "animatedtanks"}),
    ("q-world", "Doğa, Çiftlik & Hayatta Kalma", "Nature, Farm & Survival", {"ultimatecrops", "survival", "farmbuildings", "simplenature", "texturedfantasynature"}),
    ("q-city", "Şehir, Ulaşım & Eşyalar", "City, Vehicles & Props", {"modularplatformer", "modularstreets", "furniture", "junkfood", "modulartrain", "publictransport", "buildings", "cars", "ships"}),
]
QUATERNIUS_KIT_TO_CAT = {
    slug: cat_id for cat_id, _tr, _en, slugs in QUATERNIUS_CAT_DEFS for slug in slugs
}

SMITHSONIAN_CAT_DEFS = [
    ("si-space", "Uzay & Havacılık", "Air & Space"),
    ("si-history", "Tarih & Kültür", "History & Culture"),
    ("si-art", "Sanat & Tasarım", "Art & Design"),
    ("si-paleo", "Fosiller & Botanik", "Fossils & Flora"),
    ("si-mammals", "Memeliler & Omurgalılar", "Mammals & Vertebrates"),
    ("si-inverts", "Deniz & Omurgasızlar", "Marine & Invertebrates"),
]


def map_smithsonian_cat(author: str) -> str:
    a = author.lower()
    if "air and space" in a or "astrophysical" in a:
        return "si-space"
    if "american history" in a or "african american" in a or "postal museum" in a:
        return "si-history"
    if "portrait" in a or "asian art" in a or "american art" in a or "cooper hewitt" in a or "african art" in a:
        return "si-art"
    if "paleobiology" in a or "botany" in a or "gardens" in a or "environmental research" in a or "education & outreach" in a:
        return "si-paleo"
    if "invertebrate" in a or "entomology" in a:
        return "si-inverts"
    return "si-mammals"


def clean_kenney_title(raw_title: str, kit_slug: str) -> str:
    s = re.sub(r"[_-]+", " ", raw_title or "").strip()
    if not s:
        return kit_slug
    words = s.split()
    out = []
    for w in words:
        if w.isdigit() or (len(w) == 1 and w.isalpha()):
            out.append(w.upper())
        elif re.match(r"^[a-z]+\d+[a-z]*$", w, re.I):
            out.append(w.capitalize())
        else:
            out.append(w.capitalize())
    return " ".join(out)


def clean_smithsonian_sub(author: str) -> str:
    s = re.sub(r"^Smithsonian Institution,\s*", "", (author or "").strip())
    s = s.replace("NMNH - ", "").replace("Vertebrate Zoology - ", "")
    return s or "Smithsonian"


def validate_magic(path: Path, is_glb: bool) -> bool:
    if not path.is_file():
        return False
    with path.open("rb") as f:
        head = f.read(16)
    if is_glb:
        return len(head) >= 12 and head[:4] == b"glTF"
    return len(head) >= 12 and head[:4] == b"RIFF" and head[8:12] == b"WEBP"


def list_existing_keys(http: urllib3.PoolManager, worker_url: str, secret: str, prefix: str) -> set[str]:
    existing: set[str] = set()
    cursor: str | None = None
    headers = {"X-Ingest-Secret": secret}
    while True:
        q = f"{worker_url.rstrip('/')}/__list?prefix={urllib.parse.quote(prefix + '/')}"
        if cursor:
            q += f"&cursor={urllib.parse.quote(cursor)}"
        resp = http.request("GET", q, headers=headers, timeout=30.0)
        try:
            if resp.status != 200:
                raise RuntimeError(f"List failed HTTP {resp.status}: {resp.data[:200]!r}")
            data = json.loads(resp.data.decode("utf-8"))
        finally:
            resp.release_conn()
        existing.update(data.get("keys", []))
        if not data.get("truncated"):
            break
        cursor = data.get("cursor")
    return existing


def upload_one(
    http: urllib3.PoolManager,
    worker_url: str,
    secret: str,
    key: str,
    local_path: Path,
    content_type: str,
) -> int:
    data = local_path.read_bytes()
    url = f"{worker_url.rstrip('/')}/{urllib.parse.quote(key, safe='/')}"
    headers = {
        "X-Ingest-Secret": secret,
        "Content-Type": content_type,
        "Content-Length": str(len(data)),
    }
    last_err = ""
    for attempt in range(6):
        try:
            resp = http.request("PUT", url, body=data, headers=headers, timeout=90.0)
            status = resp.status
            body_preview = resp.data[:120] if status != 200 else b""
            resp.release_conn()
            if status == 200:
                return len(data)
            last_err = f"HTTP {status} {body_preview!r}"
            if status in (429, 500, 502, 503, 504):
                time.sleep(min(15.0, 0.5 * (2 ** attempt)))
                continue
            raise RuntimeError(f"Permanent upload error for {key}: {last_err}")
        except RuntimeError:
            raise
        except Exception as exc:  # noqa: BLE001
            last_err = str(exc)
            time.sleep(min(15.0, 0.5 * (2 ** attempt)))
    raise RuntimeError(f"Failed uploading {key} after retries: {last_err}")


_RL_LOCK = threading.Lock()
_RL_UNTIL = 0.0


def _wait_rate_limit() -> None:
    while True:
        with _RL_LOCK:
            rem = _RL_UNTIL - time.monotonic()
        if rem <= 0:
            return
        time.sleep(min(rem, 5.0))


def _set_rate_limit(wait_s: float, label: str) -> None:
    global _RL_UNTIL
    target = time.monotonic() + min(320.0, max(5.0, wait_s) + 2.0)
    with _RL_LOCK:
        if target > _RL_UNTIL + 1.0:
            _RL_UNTIL = target
            print(f"  [WARN 429] global cooldown {wait_s + 2.0:.1f}s (triggered by {label})", flush=True)


def download_file_urllib3(
    http: urllib3.PoolManager,
    url: str,
    dest: Path,
    is_glb: bool,
) -> tuple[bool, int]:
    if validate_magic(dest, is_glb=is_glb):
        return False, dest.stat().st_size
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_suffix(dest.suffix + ".part")
    last_err = ""
    headers = {"User-Agent": "atelier-3d-ingest/1.0"}
    for attempt in range(8):
        _wait_rate_limit()
        try:
            resp = http.request(
                "GET",
                url,
                headers=headers,
                timeout=90.0,
                preload_content=True,
                redirect=True,
            )
            status = resp.status
            retry_after = resp.headers.get("Retry-After")
            data = resp.data
            resp.release_conn()
            if status == 200:
                if is_glb and (len(data) < 12 or data[:4] != b"glTF"):
                    last_err = f"bad glb magic len={len(data)}"
                    time.sleep(min(15.0, 0.5 * (2 ** attempt)))
                    continue
                if not is_glb and (len(data) < 12 or data[:4] != b"RIFF" or data[8:12] != b"WEBP"):
                    last_err = f"bad webp magic len={len(data)}"
                    time.sleep(min(15.0, 0.5 * (2 ** attempt)))
                    continue
                tmp.write_bytes(data)
                os.replace(tmp, dest)
                return True, len(data)
            last_err = f"HTTP {status}"
            if status in (429, 500, 502, 503, 504):
                wait = (
                    float(retry_after)
                    if retry_after and retry_after.replace(".", "", 1).isdigit()
                    else min(60.0, 2.0 * (2 ** attempt))
                )
                if status == 429:
                    _set_rate_limit(wait, dest.name)
                    _wait_rate_limit()
                else:
                    time.sleep(min(30.0, wait))
                continue
            raise RuntimeError(f"Permanent HTTP {status} downloading {url}")
        except RuntimeError:
            raise
        except Exception as exc:  # noqa: BLE001
            last_err = str(exc)
            time.sleep(min(15.0, 0.6 * (2 ** attempt)))
    raise RuntimeError(f"Failed downloading {url}: {last_err}")


def fetch_source(source: str, dl_workers: int = 12) -> tuple[Path, list[dict], str]:
    cfg = SOURCES_CFG[source]
    local_dir = WORK_ROOT / source
    local_dir.mkdir(parents=True, exist_ok=True)
    http = urllib3.PoolManager(
        num_pools=8,
        maxsize=dl_workers + 12,
        retries=urllib3.Retry(total=None, connect=2, read=2, redirect=10, status=0),
    )
    headers = {"User-Agent": "atelier-3d-ingest/1.0"}

    # Resolve current revision SHA (pin exact URL for consistency)
    sha = "main"
    try:
        r_info = http.request(
            "GET",
            f"https://huggingface.co/api/datasets/{cfg['repo_id']}",
            headers=headers,
            timeout=20.0,
        )
        if r_info.status == 200:
            sha = json.loads(r_info.data.decode("utf-8")).get("sha") or "main"
        r_info.release_conn()
    except Exception:
        pass

    base_url = f"https://huggingface.co/datasets/{cfg['repo_id']}/resolve/{sha}/"
    meta_path = local_dir / "metadata.jsonl"
    if not meta_path.is_file() or meta_path.stat().st_size == 0:
        r_meta = http.request(
            "GET",
            base_url + "metadata.jsonl",
            headers=headers,
            timeout=45.0,
            preload_content=True,
            redirect=True,
        )
        if r_meta.status != 200:
            raise RuntimeError(f"Failed fetching metadata.jsonl HTTP {r_meta.status}")
        meta_path.write_bytes(r_meta.data)
        r_meta.release_conn()

    rows = [json.loads(line) for line in meta_path.read_text(encoding="utf-8").splitlines() if line.strip()]
    jobs: list[tuple[str, Path, bool]] = []
    for row in rows:
        glb_rel = (row.get("files") or {}).get("web")
        thumb_rel = row.get("thumbnail")
        if glb_rel:
            jobs.append((base_url + urllib.parse.quote(glb_rel, safe="/"), local_dir / glb_rel, True))
        if thumb_rel:
            jobs.append((base_url + urllib.parse.quote(thumb_rel, safe="/"), local_dir / thumb_rel, False))

    print(f"\n[{source}] Fetching {len(jobs)} files from {cfg['repo_id']}@{sha[:8]} ({dl_workers}w, skipping valid cached) ...", flush=True)
    t0 = time.perf_counter()
    done = 0
    fetched = 0
    bytes_dl = 0
    with concurrent.futures.ThreadPoolExecutor(max_workers=dl_workers) as pool:
        futs = [pool.submit(download_file_urllib3, http, u, dest, is_glb) for u, dest, is_glb in jobs]
        for fut in concurrent.futures.as_completed(futs):
            was_dl, n = fut.result()
            done += 1
            if was_dl:
                fetched += 1
                bytes_dl += n
            if done % 250 == 0 or done == len(jobs):
                dt = max(0.01, time.perf_counter() - t0)
                print(
                    f"  [{source}] checked/ready {done}/{len(jobs)} "
                    f"(downloaded={fetched}, {bytes_dl/1e6:.1f} MB, {done/dt:.1f} files/s)",
                    flush=True,
                )
    print(f"[{source}] All {len(rows)} rows ready in {time.perf_counter() - t0:.1f}s (new={fetched})", flush=True)
    return local_dir, rows, sha


def build_and_validate_pairs(source: str, local_dir: Path, rows: list[dict]) -> list[tuple[str, Path, str]]:
    prefix = SOURCES_CFG[source]["prefix"]
    tasks: list[tuple[str, Path, str]] = []
    bad = 0
    for row in rows:
        glb_rel = (row.get("files") or {}).get("web")
        thumb_rel = row.get("thumbnail")
        if not glb_rel or not thumb_rel:
            bad += 1
            print(f"  [MISSING REF] {source} {row.get('id')}", flush=True)
            continue
        if source == "kenney":
            stem = row["id"].replace("/", "__")
        elif source == "quaternius":
            stem = Path(glb_rel).stem
        else:
            stem = row["id"]
        glb_path = local_dir / glb_rel
        thumb_path = local_dir / thumb_rel
        if not validate_magic(glb_path, is_glb=True):
            bad += 1
            print(f"  [BAD GLB] {glb_path}", flush=True)
            continue
        if not validate_magic(thumb_path, is_glb=False):
            bad += 1
            print(f"  [BAD WEBP] {thumb_path}", flush=True)
            continue
        tasks.append((f"{prefix}/glb/{stem}.glb", glb_path, "model/gltf-binary"))
        tasks.append((f"{prefix}/thumbs/{stem}.webp", thumb_path, "image/webp"))
    if bad:
        raise RuntimeError(f"[{source}] Validation failed for {bad} files!")
    print(f"[{source}] Validated {len(tasks)} files ({len(rows)} GLB + {len(rows)} WebP) — 0 errors!", flush=True)
    return tasks


def upload_source(source: str, tasks: list[tuple[str, Path, str]], worker_url: str, secret: str, workers: int) -> None:
    prefix = SOURCES_CFG[source]["prefix"]
    http = urllib3.PoolManager(num_pools=4, maxsize=workers + 8, retries=False)
    existing = list_existing_keys(http, worker_url, secret, prefix)
    pending = [t for t in tasks if t[0] not in existing]
    print(f"[{source}] R2 existing={len(existing)}, pending_upload={len(pending)}", flush=True)
    if not pending:
        return

    t0 = time.perf_counter()
    uploaded = 0
    total_bytes = 0
    with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as pool:
        futs = {
            pool.submit(upload_one, http, worker_url, secret, key, path, ctype): key
            for key, path, ctype in pending
        }
        for fut in concurrent.futures.as_completed(futs):
            n = fut.result()
            uploaded += 1
            total_bytes += n
            if uploaded % 1000 == 0 or uploaded == len(pending):
                dt = max(0.01, time.perf_counter() - t0)
                print(
                    f"  [{source}] uploaded {uploaded}/{len(pending)} "
                    f"({total_bytes / 1e6:.1f} MB in {dt:.1f}s, {total_bytes / 1e6 / dt:.1f} MB/s)",
                    flush=True,
                )

    final_existing = list_existing_keys(http, worker_url, secret, prefix)
    expected_keys = {t[0] for t in tasks}
    missing = expected_keys - final_existing
    if missing:
        raise RuntimeError(f"[{source}] After upload, {len(missing)} keys still missing in R2! Sample: {list(missing)[:5]}")
    print(f"[{source}] R2 audit OK: {len(final_existing)} objects verified under {prefix}/", flush=True)


def build_kenney_catalog(rows: list[dict], rev_sha: str) -> tuple[list[dict], list[dict], list[str], int]:
    items = []
    cat_counts: dict[str, int] = collections.Counter()
    cat_subs: dict[str, collections.Counter] = collections.defaultdict(collections.Counter)
    total_glb_bytes = 0

    for row in rows:
        stem = row["id"].replace("/", "__")
        kit_slug = row.get("kit_slug") or "other"
        kit_name = row.get("kit") or "Other"
        cat_id = KENNEY_KIT_TO_CAT.get(kit_slug)
        if not cat_id:
            raise RuntimeError(f"Unmapped Kenney kit_slug: {kit_slug}")
        wb = int(row.get("web_bytes") or 0)
        eb = int(row.get("engine_bytes") or 0)
        total_glb_bytes += wb
        cat_counts[cat_id] += 1
        cat_subs[cat_id][kit_name] += 1

        entry: dict = {
            "id": f"kenney__{stem}",
            "source": "kenney",
            "license": "CC0-1.0",
            "title": clean_kenney_title(row.get("title") or stem, kit_slug),
            "catId": cat_id,
            "sub": kit_name,
            "glbBytes": wb,
            "engineBytes": eb,
            "enginePath": (row.get("files") or {}).get("engine", ""),
            "tris": int(row.get("triangles") or 0),
            "sourceUrl": row.get("source_url") or "https://kenney.nl/assets?q=3d",
            "author": "Kenney",
            "hasGlb": True,
        }
        if row.get("animated"):
            entry["animated"] = True
        if row.get("rigged"):
            entry["rigged"] = True
        items.append(entry)

    # Order iconic, visually recognizable non-debris models first
    preferred_kits = [
        "Space Kit", "Car Kit", "Furniture Kit", "Mini Dungeon", "Food Kit",
        "Castle Kit", "Watercraft Kit", "Train Kit", "Blocky Characters", "Cube Pets",
        "City Kit Commercial", "Pirate Kit", "Fantasy Town Kit", "Nature Kit",
    ]
    kit_rank = {k: i for i, k in enumerate(preferred_kits)}

    def hero_score(it: dict) -> tuple:
        tl = it["title"].lower()
        is_boring = any(w in tl for w in ("debris", "tile ", "corner", "straight", "end ", "wall", "floor", "plate", "block", "cone ", "box"))
        rank = kit_rank.get(it["sub"], 99)
        return (1 if is_boring else 0, rank, -it["tris"], it["title"])

    items.sort(key=hero_score)

    # Pick 4 diverse Kenney hero IDs (1 each from Space, Car, Furniture, Mini Dungeon)
    hero_ids: list[str] = []
    for want_kit in ("Space Kit", "Car Kit", "Furniture Kit", "Mini Dungeon"):
        cand = next((x["id"] for x in items if x["sub"] == want_kit and not any(b in x["title"].lower() for b in ("debris", "tile", "wall", "floor", "track"))), None)
        if cand:
            hero_ids.append(cand)

    cats = []
    for cat_id, name_tr, name_en, _slugs in KENNEY_CAT_DEFS:
        cnt = cat_counts.get(cat_id, 0)
        if cnt == 0:
            continue
        cats.append({
            "id": cat_id,
            "source": "kenney",
            "nameTr": name_tr,
            "nameEn": name_en,
            "fullTr": name_tr,
            "count": cnt,
            "glbCount": cnt,
            "subcategories": [{"name": k, "count": v} for k, v in cat_subs[cat_id].most_common()],
        })

    out_path = DATA_DIR / SOURCES_CFG["kenney"]["catalog_file"]
    out_path.write_text(json.dumps(items, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"[kenney] Wrote {out_path} ({len(items)} items, {out_path.stat().st_size/1e6:.2f} MB, heroes={hero_ids})", flush=True)
    return items, cats, hero_ids, total_glb_bytes


def build_smithsonian_catalog(rows: list[dict], rev_sha: str) -> tuple[list[dict], list[dict], list[str], int]:
    items = []
    cat_counts: dict[str, int] = collections.Counter()
    cat_subs: dict[str, collections.Counter] = collections.defaultdict(collections.Counter)
    total_glb_bytes = 0

    for row in rows:
        sid = row["id"]
        author = row.get("authors") or "Smithsonian Institution"
        cat_id = map_smithsonian_cat(author)
        sub = clean_smithsonian_sub(author)
        wb = int(row.get("web_bytes") or 0)
        eb = int(row.get("engine_bytes") or 0)
        total_glb_bytes += wb
        cat_counts[cat_id] += 1
        cat_subs[cat_id][sub] += 1

        files = row.get("files") or {}
        entry: dict = {
            "id": f"si__{sid}",
            "source": "smithsonian",
            "license": "CC0-1.0",
            "title": (row.get("title") or sid).strip(),
            "catId": cat_id,
            "sub": sub,
            "glbBytes": wb,
            "engineBytes": eb,
            "enginePath": files.get("engine", ""),
            "tris": int(row.get("triangles") or 0),
            "author": author,
            "sourceUrl": "https://3d.si.edu",
            "hasGlb": True,
        }
        coll = files.get("collision")
        if coll:
            entry["collisionPath"] = coll
        items.append(entry)

    # Sort museum showcase collections ahead of bulk zoology scans
    cat_rank = {"si-space": 0, "si-history": 1, "si-art": 2, "si-paleo": 3, "si-mammals": 4, "si-inverts": 5}
    famous_keywords = ("apollo 11", "wright flyer", "abraham lincoln", "george washington", "buddha", "triceratops", "mammoth")

    def si_rank(it: dict) -> tuple:
        tl = it["title"].lower()
        is_famous = 0 if any(k in tl for k in famous_keywords) else 1
        return (is_famous, cat_rank.get(it["catId"], 9), it["title"])

    items.sort(key=si_rank)

    desired_heroes = [
        "si__1903-wright-flyer-d8c62e5e",
        "si__command-module-apollo-11-d8c63e8a",
        "si__abraham-lincoln-d8c642d6",
        "si__george-washington-d8c63fde",
    ]
    id_set = {x["id"] for x in items}
    hero_ids = [hid for hid in desired_heroes if hid in id_set]

    cats = []
    for cat_id, name_tr, name_en in SMITHSONIAN_CAT_DEFS:
        cnt = cat_counts.get(cat_id, 0)
        if cnt == 0:
            continue
        cats.append({
            "id": cat_id,
            "source": "smithsonian",
            "nameTr": name_tr,
            "nameEn": name_en,
            "fullTr": name_tr,
            "count": cnt,
            "glbCount": cnt,
            "subcategories": [{"name": k, "count": v} for k, v in cat_subs[cat_id].most_common()],
        })

    out_path = DATA_DIR / SOURCES_CFG["smithsonian"]["catalog_file"]
    out_path.write_text(json.dumps(items, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"[smithsonian] Wrote {out_path} ({len(items)} items, {out_path.stat().st_size/1e6:.2f} MB, heroes={hero_ids})", flush=True)
    return items, cats, hero_ids, total_glb_bytes


def build_quaternius_catalog(rows: list[dict], rev_sha: str) -> tuple[list[dict], list[dict], list[str], int]:
    items = []
    cat_counts: dict[str, int] = collections.Counter()
    cat_subs: dict[str, collections.Counter] = collections.defaultdict(collections.Counter)
    total_glb_bytes = 0

    for row in rows:
        files = row.get("files") or {}
        glb_rel = files.get("web") or ""
        stem = Path(glb_rel).stem if glb_rel else row["id"].replace("/", "__")
        kit_slug = (row.get("kit_slug") or "").strip()
        sub = (row.get("kit") or kit_slug or "Quaternius").strip()
        cat_id = QUATERNIUS_KIT_TO_CAT.get(kit_slug, "q-city")
        wb = int(row.get("web_bytes") or 0)
        eb = int(row.get("engine_bytes") or 0)
        total_glb_bytes += wb
        cat_counts[cat_id] += 1
        cat_subs[cat_id][sub] += 1

        entry: dict = {
            "id": f"quat__{stem}",
            "source": "quaternius",
            "license": "CC0-1.0",
            "title": (row.get("title") or stem).strip(),
            "catId": cat_id,
            "sub": sub,
            "glbBytes": wb,
            "engineBytes": eb,
            "enginePath": files.get("engine", ""),
            "tris": int(row.get("triangles") or 0),
            "author": (row.get("authors") or "Quaternius").strip(),
            "sourceUrl": row.get("source_url") or "https://quaternius.com",
            "hasGlb": True,
        }
        if row.get("animated"):
            entry["animated"] = True
        if row.get("rigged"):
            entry["rigged"] = True
        clips = row.get("clips")
        if clips:
            entry["clips"] = list(clips)
        items.append(entry)

    cat_rank = {"q-chars": 0, "q-creatures": 1, "q-scifi": 2, "q-fantasy": 3, "q-city": 4, "q-world": 5}
    items.sort(key=lambda it: (0 if it.get("animated") else 1, cat_rank.get(it["catId"], 9), it["title"]))

    id_set = {x["id"] for x in items}
    hero_ids: list[str] = []
    for preferred in ("quat__animatedalien__Alien", "quat__animatedmech__George"):
        if preferred in id_set:
            hero_ids.append(preferred)
    for kit_prefix in ("quat__animateddinosaurs__", "quat__knightcharacter__", "quat__cutemonsters__"):
        if len(hero_ids) >= 4:
            break
        cand = next((x["id"] for x in items if x["id"].startswith(kit_prefix) and x.get("animated") and x["id"] not in hero_ids), None)
        if cand:
            hero_ids.append(cand)
    for it in items:
        if len(hero_ids) >= 4:
            break
        if it.get("animated") and it["id"] not in hero_ids:
            hero_ids.append(it["id"])

    cats = []
    for cat_id, name_tr, name_en, _slugs in QUATERNIUS_CAT_DEFS:
        cnt = cat_counts.get(cat_id, 0)
        if cnt == 0:
            continue
        cats.append({
            "id": cat_id,
            "source": "quaternius",
            "nameTr": name_tr,
            "nameEn": name_en,
            "fullTr": name_tr,
            "count": cnt,
            "glbCount": cnt,
            "subcategories": [{"name": k, "count": v} for k, v in cat_subs[cat_id].most_common()],
        })

    out_path = DATA_DIR / SOURCES_CFG["quaternius"]["catalog_file"]
    out_path.write_text(json.dumps(items, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    anim_cnt = sum(1 for x in items if x.get("animated"))
    print(f"[quaternius] Wrote {out_path} ({len(items)} items, animated={anim_cnt}, {out_path.stat().st_size/1e6:.2f} MB, heroes={hero_ids})", flush=True)
    return items, cats, hero_ids, total_glb_bytes


def update_meta_json(
    kenney_meta: tuple[int, int, list[dict], list[str], str] | None,
    smith_meta: tuple[int, int, list[dict], list[str], str] | None,
    quat_meta: tuple[int, int, list[dict], list[str], str] | None,
) -> None:
    meta_path = DATA_DIR / "meta.json"
    meta = json.loads(meta_path.read_text(encoding="utf-8"))

    # Keep original 12 SimReady categories cleanly tagged
    sim_cats = [c for c in meta["categories"] if c.get("source", "simready") == "simready"]
    for c in sim_cats:
        c["source"] = "simready"

    sim_assets = json.loads((DATA_DIR / "catalog.v1.json").read_text(encoding="utf-8"))
    sim_count = len(sim_assets)
    sim_glb_bytes = sum(int(a.get("glbBytes") or 0) for a in sim_assets)
    sim_src_bytes = sum(int(a.get("srcBytes") or 0) for a in sim_assets)
    sim_zip_bytes = sum(int(a.get("zipBytes") or 0) for a in sim_assets)
    sim_heroes = [
        "powerTool_welding_station_a01",
        "engineAssembly_v8_engine_a01",
        "ultrasound_b01",
        "airSystem_compressor_a01",
    ]

    all_cats = list(sim_cats)
    sources = [
        {
            "id": "simready",
            "nameTr": "NVIDIA SimReady",
            "nameEn": "NVIDIA SimReady",
            "license": "CC-BY-4.0",
            "count": sim_count,
            "glbBytes": sim_glb_bytes,
            "catalogFile": "/data/catalog.v1.json",
            "repoUrl": "https://huggingface.co/datasets/nvidia/simready-assets",
            "glbRepoUrl": "https://huggingface.co/datasets/codepawl/simready-glb",
        }
    ]
    k_heroes: list[str] = []
    si_heroes: list[str] = []
    q_heroes: list[str] = []
    total_assets = sim_count
    total_glb_bytes = sim_glb_bytes
    cc0_count = 0

    if kenney_meta:
        k_cnt, k_bytes, k_cats, k_heroes, k_sha = kenney_meta
        all_cats.extend(k_cats)
        total_assets += k_cnt
        total_glb_bytes += k_bytes
        cc0_count += k_cnt
        sources.append({
            "id": "kenney",
            "nameTr": "Kenney 3D",
            "nameEn": "Kenney 3D",
            "license": "CC0-1.0",
            "count": k_cnt,
            "glbBytes": k_bytes,
            "catalogFile": f"/data/{SOURCES_CFG['kenney']['catalog_file']}",
            "repoUrl": SOURCES_CFG["kenney"]["origin_url"],
            "glbRepoUrl": SOURCES_CFG["kenney"]["repo_url"],
            "engineBaseUrl": f"https://huggingface.co/datasets/codepawl/kenney-glb/resolve/{k_sha}/",
        })

    if smith_meta:
        s_cnt, s_bytes, s_cats, si_heroes, s_sha = smith_meta
        all_cats.extend(s_cats)
        total_assets += s_cnt
        total_glb_bytes += s_bytes
        cc0_count += s_cnt
        sources.append({
            "id": "smithsonian",
            "nameTr": "Smithsonian 3D",
            "nameEn": "Smithsonian 3D",
            "license": "CC0-1.0",
            "count": s_cnt,
            "glbBytes": s_bytes,
            "catalogFile": f"/data/{SOURCES_CFG['smithsonian']['catalog_file']}",
            "repoUrl": SOURCES_CFG["smithsonian"]["origin_url"],
            "glbRepoUrl": SOURCES_CFG["smithsonian"]["repo_url"],
            "engineBaseUrl": f"https://huggingface.co/datasets/codepawl/smithsonian-3d-glb/resolve/{s_sha}/",
        })

    if quat_meta:
        q_cnt, q_bytes, q_cats, q_heroes, q_sha = quat_meta
        all_cats.extend(q_cats)
        total_assets += q_cnt
        total_glb_bytes += q_bytes
        cc0_count += q_cnt
        sources.append({
            "id": "quaternius",
            "nameTr": "Quaternius 3D",
            "nameEn": "Quaternius 3D",
            "license": "CC0-1.0",
            "count": q_cnt,
            "glbBytes": q_bytes,
            "catalogFile": f"/data/{SOURCES_CFG['quaternius']['catalog_file']}",
            "repoUrl": SOURCES_CFG["quaternius"]["origin_url"],
            "glbRepoUrl": SOURCES_CFG["quaternius"]["repo_url"],
            "engineBaseUrl": f"https://huggingface.co/datasets/codepawl/quaternius-glb/resolve/{q_sha}/",
        })

    # Compute animatedCount across all catalog shards
    animated_count = 0
    for s_def in sources:
        shard_path = DATA_DIR / Path(s_def["catalogFile"]).name
        if shard_path.is_file():
            shard_rows = json.loads(shard_path.read_text(encoding="utf-8"))
            animated_count += sum(1 for r in shard_rows if r.get("animated"))

    # Interleave 16 heroes across all 4 libraries so Page 1 row 1 shows all archives
    interleaved_heroes: list[str] = []
    for i in range(4):
        if i < len(sim_heroes):
            interleaved_heroes.append(sim_heroes[i])
        if i < len(q_heroes):
            interleaved_heroes.append(q_heroes[i])
        if i < len(si_heroes):
            interleaved_heroes.append(si_heroes[i])
        if i < len(k_heroes):
            interleaved_heroes.append(k_heroes[i])

    meta["version"] = "v7-multi"
    meta["generatedAt"] = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    meta["heroIds"] = interleaved_heroes
    meta["sources"] = sources
    meta["totals"] = {
        "assets": total_assets,
        "glbReady": total_assets,
        "pendingUsd": 0,
        "reviewFlagged": meta["totals"].get("reviewFlagged", 0),
        "cc0Count": cc0_count,
        "ccByCount": sim_count,
        "animatedCount": animated_count,
        "sourceBytes": sim_src_bytes,
        "zipBytes": sim_zip_bytes,
        "glbBytes": total_glb_bytes,
    }
    meta["categories"] = all_cats

    meta_path.write_text(json.dumps(meta, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"[meta] Updated {meta_path} -> v7-multi, total={total_assets}, cc0={cc0_count}, animated={animated_count}, glbBytes={total_glb_bytes/1e9:.3f} GB", flush=True)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--source", choices=["kenney", "smithsonian", "quaternius", "both", "all"], required=True)
    parser.add_argument("--worker-url", default="")
    parser.add_argument("--secret-file", default="")
    parser.add_argument("--workers", type=int, default=24)
    parser.add_argument("--skip-upload", action="store_true")
    parser.add_argument("--keep-download", action="store_true")
    args = parser.parse_args()

    secret = ""
    if not args.skip_upload:
        if not args.worker_url or not args.secret_file:
            sys.exit("--worker-url and --secret-file are required unless --skip-upload is set")
        secret = Path(args.secret_file).read_text(encoding="utf-8").strip()

    if args.source == "both":
        targets = ["kenney", "smithsonian"]
    elif args.source == "all":
        targets = ["kenney", "smithsonian", "quaternius"]
    else:
        targets = [args.source]

    kenney_meta = None
    smith_meta = None
    quat_meta = None

    for src in targets:
        local_dir, rows, sha = fetch_source(src)
        if not args.skip_upload:
            tasks = build_and_validate_pairs(src, local_dir, rows)
            upload_source(src, tasks, args.worker_url, secret, args.workers)
        if src == "kenney":
            items, cats, heroes, gb = build_kenney_catalog(rows, sha)
            kenney_meta = (len(items), gb, cats, heroes, sha)
        elif src == "smithsonian":
            items, cats, heroes, gb = build_smithsonian_catalog(rows, sha)
            smith_meta = (len(items), gb, cats, heroes, sha)
        else:
            items, cats, heroes, gb = build_quaternius_catalog(rows, sha)
            quat_meta = (len(items), gb, cats, heroes, sha)
        if not args.keep_download:
            shutil.rmtree(local_dir, ignore_errors=True)
            print(f"[{src}] Cleaned local cache {local_dir}", flush=True)

    # Preserve previously built source metadata when running one source at a time
    meta_path = DATA_DIR / "meta.json"
    existing_meta = json.loads(meta_path.read_text(encoding="utf-8"))
    existing_sources = {s["id"]: s for s in existing_meta.get("sources", [])}
    if kenney_meta is None and (DATA_DIR / "catalog.kenney.json").exists() and "kenney" in existing_sources:
        s = existing_sources["kenney"]
        k_items = json.loads((DATA_DIR / "catalog.kenney.json").read_text(encoding="utf-8"))
        k_cats = [c for c in existing_meta["categories"] if c.get("source") == "kenney"]
        k_heroes = [h for h in existing_meta.get("heroIds", []) if h.startswith("kenney__")]
        k_sha = s.get("engineBaseUrl", "").rstrip("/").split("/")[-1] or "main"
        kenney_meta = (len(k_items), s["glbBytes"], k_cats, k_heroes, k_sha)
    if smith_meta is None and (DATA_DIR / "catalog.smithsonian.json").exists() and "smithsonian" in existing_sources:
        s = existing_sources["smithsonian"]
        s_items = json.loads((DATA_DIR / "catalog.smithsonian.json").read_text(encoding="utf-8"))
        s_cats = [c for c in existing_meta["categories"] if c.get("source") == "smithsonian"]
        s_heroes = [h for h in existing_meta.get("heroIds", []) if h.startswith("si__")]
        s_sha = s.get("engineBaseUrl", "").rstrip("/").split("/")[-1] or "main"
        smith_meta = (len(s_items), s["glbBytes"], s_cats, s_heroes, s_sha)
    if quat_meta is None and (DATA_DIR / "catalog.quaternius.json").exists() and "quaternius" in existing_sources:
        s = existing_sources["quaternius"]
        q_items = json.loads((DATA_DIR / "catalog.quaternius.json").read_text(encoding="utf-8"))
        q_cats = [c for c in existing_meta["categories"] if c.get("source") == "quaternius"]
        q_heroes = [h for h in existing_meta.get("heroIds", []) if h.startswith("quat__")]
        q_sha = s.get("engineBaseUrl", "").rstrip("/").split("/")[-1] or "main"
        quat_meta = (len(q_items), s["glbBytes"], q_cats, q_heroes, q_sha)

    update_meta_json(kenney_meta, smith_meta, quat_meta)


if __name__ == "__main__":
    main()
