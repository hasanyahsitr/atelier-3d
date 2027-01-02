#!/usr/bin/env python3
"""
Ingest Federated Batch 1 open-source 3D archives into ATELIER 3D (0 bytes added to R2):
  - Poly Haven (522 CC0 PBR models, packed on-the-fly via /api/polyhaven/<id>.glb)
  - NASA 3D Resources (256 Public Domain models from codepawl/nasa-3d-glb)
  - Google Scanned Objects (1,033 CC BY 4.0 models from codepawl/scanned-objects-glb)

Idempotent: safe to re-run anytime to refresh metadata and totals.
"""

from __future__ import annotations

import datetime as dt
import json
import pathlib
import urllib.request
from collections import Counter, defaultdict

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "public" / "data"
META_PATH = DATA_DIR / "meta.json"
UA = "atelier-3d-ingest/1.0 (https://atelier.hasanyahsi.com)"

PH_CAT_MAP = {
    "furniture": ("ph-furniture", "Mobilya", "Furniture"),
    "seating": ("ph-furniture", "Mobilya", "Furniture"),
    "tables": ("ph-furniture", "Mobilya", "Furniture"),
    "beds": ("ph-furniture", "Mobilya", "Furniture"),
    "shelving": ("ph-furniture", "Mobilya", "Furniture"),
    "appliances": ("ph-furniture", "Mobilya", "Furniture"),
    "nature": ("ph-nature", "Doğa & Bitki", "Nature & Foliage"),
    "plants": ("ph-nature", "Doğa & Bitki", "Nature & Foliage"),
    "trees": ("ph-nature", "Doğa & Bitki", "Nature & Foliage"),
    "rocks": ("ph-nature", "Doğa & Bitki", "Nature & Foliage"),
    "ground cover": ("ph-nature", "Doğa & Bitki", "Nature & Foliage"),
    "industrial": ("ph-industrial", "Endüstri & Aletler", "Industrial & Tools"),
    "tools": ("ph-industrial", "Endüstri & Aletler", "Industrial & Tools"),
    "machinery": ("ph-industrial", "Endüstri & Aletler", "Industrial & Tools"),
    "containers": ("ph-industrial", "Endüstri & Aletler", "Industrial & Tools"),
    "decorative": ("ph-decor", "Dekor & Sanat", "Decorative & Art"),
    "sculptures": ("ph-decor", "Dekor & Sanat", "Decorative & Art"),
    "dishes": ("ph-decor", "Dekor & Sanat", "Decorative & Art"),
    "lighting": ("ph-lighting", "Aydınlatma", "Lighting"),
    "structures": ("ph-structures", "Mimari & Yapı", "Structures"),
    "architecture": ("ph-structures", "Mimari & Yapı", "Structures"),
    "food": ("ph-props", "Obje & Gıda", "Props & Food"),
    "props": ("ph-props", "Obje & Gıda", "Props & Food"),
}

GSO_CAT_MAP = {
    "shoe": ("gso-shoes", "Ayakkabı", "Footwear"),
    "footwear": ("gso-shoes", "Ayakkabı", "Footwear"),
    "toy": ("gso-toys", "Oyuncak & Oyun", "Toys & Games"),
    "board game": ("gso-toys", "Oyuncak & Oyun", "Toys & Games"),
    "household": ("gso-household", "Ev & Ofis", "Household"),
    "bag": ("gso-household", "Ev & Ofis", "Household"),
    "electronics": ("gso-electronics", "Elektronik", "Electronics"),
    "kitchen": ("gso-kitchen", "Mutfak", "Kitchen"),
    "bottles and cups": ("gso-kitchen", "Mutfak", "Kitchen"),
    "food and drink": ("gso-food", "Gıda & İçecek", "Food & Drink"),
    "health and beauty": ("gso-personal", "Kişisel Bakım", "Health & Beauty"),
}


def fetch_text(url: str) -> str:
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=30) as resp:
        return resp.read().decode("utf-8", errors="replace")


def fetch_json(url: str):
    return json.loads(fetch_text(url))


def fetch_jsonl(url: str) -> list[dict]:
    return [json.loads(line) for line in fetch_text(url).splitlines() if line.strip()]


def build_categories(assets: list[dict], defs: dict[str, tuple[str, str]], source_id: str) -> list[dict]:
    by_cat: dict[str, list[dict]] = defaultdict(list)
    for a in assets:
        by_cat[a["catId"]].append(a)
    out = []
    for cid, items in sorted(by_cat.items(), key=lambda kv: (-len(kv[1]), kv[0])):
        name_tr, name_en = defs.get(cid, (cid, cid))
        subs = Counter(a["sub"] for a in items if a.get("sub"))
        out.append(
            {
                "id": cid,
                "source": source_id,
                "nameTr": name_tr,
                "nameEn": name_en,
                "fullTr": f"{name_en} ({name_tr})",
                "count": len(items),
                "glbCount": sum(1 for a in items if a.get("hasGlb")),
                "subcategories": [
                    {"name": k, "count": v}
                    for k, v in sorted(subs.items(), key=lambda kv: (-kv[1], kv[0]))[:30]
                ],
            }
        )
    return out


def ingest_polyhaven() -> tuple[list[dict], list[dict]]:
    raw = fetch_json("https://api.polyhaven.com/assets?t=models")
    assets: list[dict] = []
    cat_defs: dict[str, tuple[str, str]] = {"ph-other": ("Diğer PBR", "Other PBR")}
    for _, val in PH_CAT_MAP.items():
        cat_defs[val[0]] = (val[1], val[2])

    for key, info in sorted(raw.items(), key=lambda kv: kv[0].lower()):
        cats = [c for c in (info.get("categories") or []) if not c.startswith("collection:")]
        collections = [c.replace("collection:", "").strip() for c in (info.get("categories") or []) if c.startswith("collection:")]
        cat_id = "ph-other"
        for c in cats:
            mapped = PH_CAT_MAP.get(c.lower())
            if mapped:
                cat_id = mapped[0]
                break
        sub = collections[0].replace("_", " ").title() if collections else (cats[0].title() if cats else "PBR")
        authors_map = info.get("authors") or {}
        author = ", ".join(list(authors_map.keys())[:3]) if isinstance(authors_map, dict) else "Poly Haven"
        dims_raw = info.get("dimensions")
        dims = None
        if isinstance(dims_raw, list) and len(dims_raw) == 3 and all(isinstance(x, (int, float)) for x in dims_raw):
            # Poly Haven dimensions are in millimeters
            dims = [round(float(x) / 1000.0, 3) for x in dims_raw]

        row: dict = {
            "id": f"ph__{key}",
            "title": info.get("name") or key.replace("_", " ").title(),
            "catId": cat_id,
            "sub": sub,
            "source": "polyhaven",
            "license": "CC0-1.0",
            "glbPath": f"{key}.glb",
            "thumbPath": f"{key}.png?width=384&height=288",
            "sourceUrl": f"https://polyhaven.com/a/{key}",
            "author": author or "Poly Haven",
            "hasGlb": True,
        }
        if info.get("polycount"):
            row["tris"] = int(info["polycount"])
        if dims:
            row["dims"] = dims
        assets.append(row)

    cats_meta = build_categories(assets, cat_defs, "polyhaven")
    return assets, cats_meta


def classify_nasa(title: str, item_id: str) -> tuple[str, str]:
    s = f"{title} {item_id}".lower()
    if any(k in s for k in ("rover", "curiosity", "perseverance", "opportunity", "spirit", "sojourner", "viper", "lunar buggy", "crawler")):
        return "nasa-rovers", "Rovers"
    if any(k in s for k in ("asteroid", "planet", "moon", "mars", "earth", "jupiter", "saturn", "venus", "mercury", "neptune", "uranus", "pluto", "ceres", "vesta", "bennu", "eros", "itokawa", "comet", "nebula", "phobos")):
        return "nasa-planets", "Planets & Asteroids"
    if any(k in s for k in ("satellite", "telescope", "hubble", "jwst", "webb", "kepler", "chandra", "spitzer", "dish", "antenna", "observatory", "tess", "landsat", "aura", "terra", "aqua", "smap", "gpm", "icesat")):
        return "nasa-satellites", "Satellites & Telescopes"
    if any(k in s for k in ("apollo", "shuttle", "voyager", "cassini", "juno", "orion", "iss", "station", "capsule", "lander", "module", "rocket", "falcon", "saturn v", "sls", "probe", "pioneer", "new horizons", "dragon", "starliner", "osiris", "dart", "psyche", "europa clipper", "lucy", "parker", "helios", "dawn", "stardust", "galileo", "magellan", "viking", "mariner", "ingenuity", "helicopter", "spacesuit", "suit", "astronaut")):
        return "nasa-spacecraft", "Spacecraft & Missions"
    return "nasa-science", "Space Science"


def ingest_nasa() -> tuple[list[dict], list[dict]]:
    rows = fetch_jsonl("https://huggingface.co/datasets/codepawl/nasa-3d-glb/resolve/main/metadata.jsonl")
    cat_defs = {
        "nasa-spacecraft": ("Uzay Araçları & Görevler", "Spacecraft & Missions"),
        "nasa-rovers": ("Gezegen Araçları (Rover)", "Rovers"),
        "nasa-planets": ("Gezegen & Asteroit", "Planets & Asteroids"),
        "nasa-satellites": ("Uydu & Teleskop", "Satellites & Telescopes"),
        "nasa-science": ("Uzay Bilimi & Diğer", "Space Science"),
    }
    assets: list[dict] = []
    for row in sorted(rows, key=lambda r: str(r.get("id", "")).lower()):
        item_id = str(row.get("id") or "").strip()
        files = row.get("files") or {}
        web = files.get("web") or row.get("file_name")
        thumb = row.get("thumbnail")
        if not item_id or not web:
            continue
        title = str(row.get("title") or item_id.replace("-", " ").title()).strip()
        cat_id, sub = classify_nasa(title, item_id)
        entry: dict = {
            "id": f"nasa__{item_id}",
            "title": title,
            "catId": cat_id,
            "sub": sub,
            "source": "nasa",
            "license": "Public-Domain",
            "glbPath": web,
            "thumbPath": thumb or "",
            "author": "NASA",
            "sourceUrl": "https://science.nasa.gov/3d-resources/",
            "hasGlb": True,
        }
        if row.get("web_bytes"):
            entry["glbBytes"] = int(row["web_bytes"])
        if files.get("engine"):
            entry["enginePath"] = files["engine"]
        if row.get("engine_bytes"):
            entry["engineBytes"] = int(row["engine_bytes"])
        if files.get("collision"):
            entry["collisionPath"] = files["collision"]
        if row.get("triangles"):
            entry["tris"] = int(row["triangles"])
        assets.append(entry)

    cats_meta = build_categories(assets, cat_defs, "nasa")
    return assets, cats_meta


def ingest_gso() -> tuple[list[dict], list[dict]]:
    rows = fetch_jsonl("https://huggingface.co/datasets/codepawl/scanned-objects-glb/resolve/main/metadata.jsonl")
    cat_defs: dict[str, tuple[str, str]] = {"gso-other": ("Diğer Objeler", "Other Objects")}
    for _, val in GSO_CAT_MAP.items():
        cat_defs[val[0]] = (val[1], val[2])

    assets: list[dict] = []
    for row in sorted(rows, key=lambda r: str(r.get("id", "")).lower()):
        item_id = str(row.get("id") or "").strip()
        web = row.get("file")
        thumb = row.get("thumb")
        if not item_id or not web:
            continue
        raw_cat = str(row.get("category") or "").strip().lower()
        cat_id = GSO_CAT_MAP.get(raw_cat, ("gso-other", "", ""))[0]
        brand = str(row.get("brand") or "").strip()
        sub = brand if brand else (raw_cat.title() if raw_cat else "Scanned")
        title = str(row.get("name") or item_id.replace("_", " ")).strip()
        entry: dict = {
            "id": f"gso__{item_id}",
            "title": title,
            "catId": cat_id,
            "sub": sub,
            "source": "gso",
            "license": "CC-BY-4.0",
            "glbPath": web,
            "thumbPath": thumb or "",
            "author": brand or "Google Research",
            "sourceUrl": row.get("source") or "https://huggingface.co/datasets/codepawl/scanned-objects-glb",
            "hasGlb": True,
        }
        if row.get("pack_bytes"):
            entry["glbBytes"] = int(row["pack_bytes"])
        if row.get("file_name"):
            entry["enginePath"] = row["file_name"]
        if row.get("triangles"):
            entry["tris"] = int(row["triangles"])
        dims = row.get("size_metres")
        if isinstance(dims, list) and len(dims) == 3 and all(isinstance(x, (int, float)) for x in dims):
            entry["dims"] = [round(float(x), 3) for x in dims]
        assets.append(entry)

    cats_meta = build_categories(assets, cat_defs, "gso")
    return assets, cats_meta


def main() -> None:
    meta = json.loads(META_PATH.read_text(encoding="utf-8"))

    print("Fetching Poly Haven...")
    ph_assets, ph_cats = ingest_polyhaven()
    (DATA_DIR / "catalog.polyhaven.json").write_text(
        json.dumps(ph_assets, ensure_ascii=False, separators=(",", ":")), encoding="utf-8"
    )
    print(f"  -> Poly Haven: {len(ph_assets)} models, {len(ph_cats)} categories")

    print("Fetching NASA 3D...")
    nasa_assets, nasa_cats = ingest_nasa()
    (DATA_DIR / "catalog.nasa.json").write_text(
        json.dumps(nasa_assets, ensure_ascii=False, separators=(",", ":")), encoding="utf-8"
    )
    print(f"  -> NASA 3D: {len(nasa_assets)} models, {len(nasa_cats)} categories")

    print("Fetching Google Scanned Objects...")
    gso_assets, gso_cats = ingest_gso()
    (DATA_DIR / "catalog.gso.json").write_text(
        json.dumps(gso_assets, ensure_ascii=False, separators=(",", ":")), encoding="utf-8"
    )
    print(f"  -> Google GSO: {len(gso_assets)} models, {len(gso_cats)} categories")

    # Enrich existing 4 sources cleanly
    enrich_map = {
        "simready": {"shortName": "SimReady", "mobileShortName": "SimReady", "idPrefix": "", "opaqueThumb": False, "federated": False},
        "kenney": {"shortName": "Kenney", "mobileShortName": "Kenney", "idPrefix": "kenney__", "opaqueThumb": True, "federated": False},
        "smithsonian": {"shortName": "Smithsonian", "mobileShortName": "SI", "idPrefix": "si__", "opaqueThumb": True, "federated": False},
        "quaternius": {"shortName": "Quaternius", "mobileShortName": "Quat", "idPrefix": "quat__", "opaqueThumb": True, "federated": False},
    }
    base_sources = []
    for s in meta.get("sources", []):
        if s["id"] in ("polyhaven", "nasa", "gso"):
            continue
        merged = dict(s)
        merged.update(enrich_map.get(s["id"], {}))
        base_sources.append(merged)

    new_sources = [
        {
            "id": "polyhaven",
            "nameTr": "Poly Haven (CC0 PBR)",
            "nameEn": "Poly Haven (CC0 PBR)",
            "shortName": "Poly Haven",
            "mobileShortName": "PH",
            "idPrefix": "ph__",
            "license": "CC0-1.0",
            "count": len(ph_assets),
            "glbBytes": 0,
            "catalogFile": "/data/catalog.polyhaven.json",
            "repoUrl": "https://polyhaven.com/models",
            "glbBaseUrl": "/api/polyhaven/",
            "thumbBaseUrl": "https://cdn.polyhaven.com/asset_img/thumbs/",
            "opaqueThumb": False,
            "federated": True,
        },
        {
            "id": "nasa",
            "nameTr": "NASA 3D Kaynakları (Kamu Malı)",
            "nameEn": "NASA 3D Resources (Public Domain)",
            "shortName": "NASA 3D",
            "mobileShortName": "NASA",
            "idPrefix": "nasa__",
            "license": "Public-Domain",
            "count": len(nasa_assets),
            "glbBytes": 0,
            "catalogFile": "/data/catalog.nasa.json",
            "repoUrl": "https://science.nasa.gov/3d-resources/",
            "glbRepoUrl": "https://huggingface.co/datasets/codepawl/nasa-3d-glb",
            "glbBaseUrl": "https://huggingface.co/datasets/codepawl/nasa-3d-glb/resolve/main/",
            "thumbBaseUrl": "https://huggingface.co/datasets/codepawl/nasa-3d-glb/resolve/main/",
            "engineBaseUrl": "https://huggingface.co/datasets/codepawl/nasa-3d-glb/resolve/main/",
            "opaqueThumb": True,
            "federated": True,
        },
        {
            "id": "gso",
            "nameTr": "Google Scanned Objects (CC BY 4.0)",
            "nameEn": "Google Scanned Objects (CC BY 4.0)",
            "shortName": "Google GSO",
            "mobileShortName": "GSO",
            "idPrefix": "gso__",
            "license": "CC-BY-4.0",
            "count": len(gso_assets),
            "glbBytes": 0,
            "catalogFile": "/data/catalog.gso.json",
            "repoUrl": "https://huggingface.co/datasets/codepawl/scanned-objects-glb",
            "glbRepoUrl": "https://huggingface.co/datasets/codepawl/scanned-objects-glb",
            "glbBaseUrl": "https://huggingface.co/datasets/codepawl/scanned-objects-glb/resolve/main/",
            "thumbBaseUrl": "https://huggingface.co/datasets/codepawl/scanned-objects-glb/resolve/main/",
            "engineBaseUrl": "https://huggingface.co/datasets/codepawl/scanned-objects-glb/resolve/main/",
            "opaqueThumb": True,
            "federated": True,
        },
    ]

    meta["sources"] = base_sources + new_sources
    meta["categories"] = [
        c for c in meta.get("categories", []) if c.get("source") not in ("polyhaven", "nasa", "gso")
    ] + ph_cats + nasa_cats + gso_cats

    # Load all shards to compute exact totals & verify heroIds
    all_ids: set[str] = set()
    total_assets = 0
    total_glb_ready = 0
    total_pending_usd = 0
    total_review = 0
    total_cc0_pd = 0
    total_cc_by = 0
    total_animated = 0
    total_r2_glb_bytes = 0
    total_src_bytes = 0
    total_zip_bytes = 0

    for s in meta["sources"]:
        shard_path = ROOT / "public" / s["catalogFile"].lstrip("/")
        rows = json.loads(shard_path.read_text(encoding="utf-8"))
        for r in rows:
            all_ids.add(r["id"])
            total_assets += 1
            if r.get("hasGlb"):
                total_glb_ready += 1
            else:
                total_pending_usd += 1
            if r.get("review"):
                total_review += 1
            lic = r.get("license") or s["license"]
            if lic in ("CC0-1.0", "Public-Domain", "MIT"):
                total_cc0_pd += 1
            elif str(lic).startswith("CC-BY"):
                total_cc_by += 1
            if r.get("animated"):
                total_animated += 1
            if not s.get("federated"):
                total_r2_glb_bytes += int(r.get("glbBytes") or 0)
            total_src_bytes += int(r.get("srcBytes") or 0)
            total_zip_bytes += int(r.get("zipBytes") or 0)

    meta["version"] = "v8-federated"
    meta["generatedAt"] = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    meta["totals"] = {
        "assets": total_assets,
        "glbReady": total_glb_ready,
        "pendingUsd": total_pending_usd,
        "reviewFlagged": total_review,
        "cc0Count": total_cc0_pd,
        "ccByCount": total_cc_by,
        "animatedCount": total_animated,
        "sourceBytes": total_src_bytes,
        "zipBytes": total_zip_bytes,
        "glbBytes": total_r2_glb_bytes,
    }

    # Pick verified NASA & GSO hero models dynamically
    nasa_hero = next(
        (a["id"] for a in nasa_assets if "perseverance" in a["id"].lower() or "james-webb" in a["id"].lower() or "curiosity" in a["id"].lower()),
        nasa_assets[0]["id"],
    )
    nasa_hero_2 = next(
        (a["id"] for a in nasa_assets if a["id"] != nasa_hero and ("hubble" in a["id"].lower() or "voyager" in a["id"].lower() or "apollo" in a["id"].lower() or "cassini" in a["id"].lower())),
        nasa_assets[1]["id"],
    )
    gso_hero = next(
        (a["id"] for a in gso_assets if "mario" in a["id"].lower() or "shoe" in a["title"].lower() or "canon" in a["title"].lower() or "nintendo" in a["title"].lower() or "toaster" in a["title"].lower()),
        gso_assets[0]["id"],
    )
    candidate_heroes = [
        "powerTool_welding_station_a01",
        "ph__ArmChair_01",
        nasa_hero,
        "quat__animatedalien__Alien",
        "si__command-module-apollo-11-d8c63e8a",
        gso_hero,
        "ph__BarberShopChair_01",
        "kenney__space-kit__turret_double",
        "engineAssembly_v8_engine_a01",
        nasa_hero_2,
        "quat__animatedmech__George",
        "si__1903-wright-flyer-d8c62e5e",
        "ph__Barrel_01",
        "kenney__car-kit__garbage-truck",
        "ultrasound_b01",
        "quat__animateddinosaurs__Apatosaurus",
    ]
    verified_heroes = [hid for hid in candidate_heroes if hid in all_ids]
    meta["heroIds"] = verified_heroes

    META_PATH.write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"\nMETA UPDATED: version={meta['version']} total={total_assets} cc0_pd={total_cc0_pd} cc_by={total_cc_by} anim={total_animated} r2_bytes={total_r2_glb_bytes}")
    print(f"HEROES ({len(verified_heroes)}): {verified_heroes}")


if __name__ == "__main__":
    main()
