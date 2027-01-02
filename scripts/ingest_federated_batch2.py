#!/usr/bin/env python3
"""
Ingest Federated Batch 2 open-source 3D archives into ATELIER 3D (0 bytes added to R2)
and build pre-folded flat edge search index files for ultra-fast Cloudflare Pages Functions:
  - Amazon Berkeley Objects (7,953 CC BY 4.0 models from codepawl/abo-glb)
  - Google Poly Archive (9,971 CC BY 3.0 models from codepawl/google-poly-glb)
  - Objaverse Clean (6,015 CC BY 4.0 / CC0 models from codepawl/objaverse-clean-glb, 654 animated)

Outputs:
  - public/data/catalog.abo.json
  - public/data/catalog.gpoly.json
  - public/data/catalog.objaverse.json
  - public/data/meta.json (v9-federated)
  - public/data/search.index.tsv
  - public/data/search.hay.txt

Idempotent: safe to re-run anytime to refresh metadata, totals, and search indices.
"""

from __future__ import annotations

import datetime as dt
import json
import pathlib
import re
import urllib.request
from collections import Counter, defaultdict

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "public" / "data"
META_PATH = DATA_DIR / "meta.json"
TSV_PATH = DATA_DIR / "search.index.tsv"
HAY_PATH = DATA_DIR / "search.hay.txt"
UA = "atelier-3d-ingest/1.0 (https://atelier.hasanyahsi.com)"

LIC_TO_CODE = {
    "CC0-1.0": "0",
    "Public-Domain": "1",
    "MIT": "2",
    "CC-BY-4.0": "3",
    "CC-BY-3.0": "4",
    "CC-BY-SA-4.0": "5",
    "CC-BY-SA-3.0": "6",
}

ABO_CAT_DEFS: dict[str, tuple[str, str]] = {
    "abo-seating": ("Oturma", "Seating"),
    "abo-tables": ("Masa & Çalışma Masası", "Tables & Desks"),
    "abo-rugs": ("Halı & Tekstil", "Rugs & Textiles"),
    "abo-lighting": ("Aydınlatma", "Lighting"),
    "abo-decor": ("Duvar Sanatı & Dekor", "Wall Art & Decor"),
    "abo-bedroom": ("Yatak Odası", "Bedroom"),
    "abo-storage": ("Depolama & Raf", "Storage & Shelving"),
    "abo-electronics": ("Elektronik & Ev Aletleri", "Electronics & Appliances"),
    "abo-outdoor": ("Dış Mekan & Yaşam", "Outdoor & Lifestyle"),
    "abo-home": ("Ev & Diğer", "Home & Other"),
}

ABO_HERO_ORDER = [
    "abo-seating",
    "abo-lighting",
    "abo-tables",
    "abo-decor",
    "abo-storage",
    "abo-bedroom",
    "abo-electronics",
    "abo-outdoor",
    "abo-rugs",
    "abo-home",
]

GPOLY_CAT_DEFS: dict[str, tuple[str, str]] = {
    "gpoly-objects": ("Objeler", "Objects"),
    "gpoly-animals": ("Hayvanlar", "Animals"),
    "gpoly-nature": ("Doğa", "Nature"),
    "gpoly-food": ("Gıda & İçecek", "Food & Drink"),
    "gpoly-people": ("İnsan & Karakter", "People"),
    "gpoly-architecture": ("Mimari", "Architecture"),
    "gpoly-tech": ("Teknoloji", "Tech"),
    "gpoly-scenes": ("Sahneler", "Scenes"),
    "gpoly-transport": ("Ulaşım & Araç", "Transport"),
    "gpoly-art": ("Sanat", "Art"),
    "gpoly-culture": ("Kültür, Bilim & Tarih", "Culture, Science & History"),
    "gpoly-other": ("Diğer", "Other"),
}

GPOLY_CAT_MAP: dict[str, str] = {
    "objects": "gpoly-objects",
    "animals": "gpoly-animals",
    "nature": "gpoly-nature",
    "food": "gpoly-food",
    "people": "gpoly-people",
    "architecture": "gpoly-architecture",
    "tech": "gpoly-tech",
    "scenes": "gpoly-scenes",
    "transport": "gpoly-transport",
    "art": "gpoly-art",
    "culture": "gpoly-culture",
    "science": "gpoly-culture",
    "history": "gpoly-culture",
    "travel": "gpoly-culture",
    "other": "gpoly-other",
}

OBJV_CAT_DEFS: dict[str, tuple[str, str]] = {
    "objv-characters": ("Karakter & Yaratık", "Characters & Creatures"),
    "objv-architecture": ("Mimari & Mekan", "Architecture & Places"),
    "objv-animals": ("Hayvanlar", "Animals & Pets"),
    "objv-art": ("Sanat & Müzik", "Art & Music"),
    "objv-electronics": ("Elektronik & Cihaz", "Electronics & Gadgets"),
    "objv-vehicles": ("Araçlar", "Cars & Vehicles"),
    "objv-furniture": ("Mobilya & Ev", "Furniture & Home"),
    "objv-weapons": ("Silah & Askeri", "Weapons & Military"),
    "objv-nature": ("Doğa & Bitki", "Nature & Plants"),
    "objv-fashion": ("Moda & Stil", "Fashion & Style"),
    "objv-food": ("Gıda & İçecek", "Food & Drink"),
    "objv-science": ("Bilim, Tarih & Spor", "Science, History & Sports"),
    "objv-other": ("Diğer", "Other"),
}

OBJV_CAT_MAP: dict[str, str] = {
    "characters-creatures": "objv-characters",
    "people": "objv-characters",
    "architecture": "objv-architecture",
    "places-travel": "objv-architecture",
    "animals-pets": "objv-animals",
    "art-abstract": "objv-art",
    "music": "objv-art",
    "electronics-gadgets": "objv-electronics",
    "cars-vehicles": "objv-vehicles",
    "furniture-home": "objv-furniture",
    "weapons-military": "objv-weapons",
    "nature-plants": "objv-nature",
    "fashion-style": "objv-fashion",
    "food-drink": "objv-food",
    "science-technology": "objv-science",
    "cultural-heritage-history": "objv-science",
    "sports-fitness": "objv-science",
    "news-politics": "objv-science",
    "other": "objv-other",
}

STANDARD_PREFIXES: dict[str, str] = {
    "kenney": "kenney__",
    "smithsonian": "si__",
    "quaternius": "quat__",
    "nasa": "nasa__",
    "gso": "gso__",
    "abo": "abo__",
    "gpoly": "gpoly__",
    "objaverse": "objv__",
}

TR_FOLD_TABLE = str.maketrans({
    "İ": "i",
    "I": "i",
    "ı": "i",
    "Ş": "s",
    "ş": "s",
    "Ğ": "g",
    "ğ": "g",
    "Ü": "u",
    "ü": "u",
    "Ö": "o",
    "ö": "o",
    "Ç": "c",
    "ç": "c",
})

WS_RE = re.compile(r"[\t\r\n]+")


def fetch_text(url: str) -> str:
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=60) as resp:
        return resp.read().decode("utf-8", errors="replace")


def fetch_jsonl(url: str) -> list[dict]:
    return [json.loads(line) for line in fetch_text(url).splitlines() if line.strip()]


def clean_field(val: object) -> str:
    if val is None:
        return ""
    s = str(val)
    if not s:
        return ""
    return WS_RE.sub(" ", s).strip()


def fold_search(val: object) -> str:
    s = clean_field(val)
    if not s:
        return ""
    return s.translate(TR_FOLD_TABLE).lower()


def utf16_len(s: str) -> int:
    return len(s.encode("utf-16-le")) // 2


def clean_title_case(s: str) -> str:
    return " ".join(part.capitalize() for part in s.replace("-", " ").replace("_", " ").split())


def classify_abo(product_type: str) -> str:
    pt = product_type.strip().lower()
    if any(k in pt for k in ("chair", "sofa", "stool", "ottoman", "bench", "sectional", "loveseat", "recliner", "armchair", "chaise", "couch", "seat")):
        return "abo-seating"
    if any(k in pt for k in ("table", "desk", "nightstand")):
        return "abo-tables"
    if any(k in pt for k in ("rug", "pillow", "curtain", "blanket", "towel", "bedding", "cushion", "mat", "furniture cover")):
        return "abo-rugs"
    if any(k in pt for k in ("lamp", "light fixture", "chandelier", "sconce", "ceiling fan", "lighting")):
        return "abo-lighting"
    if any(k in pt for k in ("wall art", "mirror", "vase", "planter", "clock", "sculpture", "picture frame", "figurine", "candle", "home furniture and decor", "decorative")):
        return "abo-decor"
    if any(k in pt for k in ("headboard", "bed", "mattress", "dresser", "home bed and bath", "crib")):
        return "abo-bedroom"
    if any(k in pt for k in ("cabinet", "shelf", "bookcase", "storage box", "clothes rack", "wardrobe", "rack", "chest", "basket", "organizer", "cart")):
        return "abo-storage"
    if any(k in pt for k in ("electric fan", "air conditioner", "multiport hub", "display mount", "office products", "speaker", "headphone", "phone", "laptop", "computer", "camera", "television", "microwave", "appliance", "vacuum", "heater", "electronics")):
        return "abo-electronics"
    if any(k in pt for k in ("outdoor", "shelter", "sporting goods", "auto accessory", "luggage", "bag", "backpack", "bicycle", "pet", "toy")):
        return "abo-outdoor"
    return "abo-home"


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


def ingest_abo() -> tuple[list[dict], list[dict]]:
    rows = fetch_jsonl("https://huggingface.co/datasets/codepawl/abo-glb/resolve/main/metadata.jsonl")
    buckets: dict[str, list[dict]] = defaultdict(list)
    seen_ids: set[str] = set()

    for row in rows:
        item_id = clean_field(row.get("id"))
        web = clean_field(row.get("file"))
        if not item_id or not web or item_id in seen_ids:
            continue
        seen_ids.add(item_id)

        raw_pt = clean_field(row.get("product_type")) or "Product"
        cat_id = classify_abo(raw_pt)
        title = clean_field(row.get("name")) or item_id
        brand = clean_field(row.get("brand")) or "Amazon Berkeley Objects"
        sub = clean_title_case(raw_pt)

        entry: dict = {
            "id": f"abo__{item_id}",
            "title": title,
            "catId": cat_id,
            "sub": sub,
            "source": "abo",
            "license": "CC-BY-4.0",
            "glbPath": web,
            "thumbPath": f"thumbs/{item_id}.webp",
            "author": brand,
            "sourceUrl": "https://amazon-berkeley-objects.s3.amazonaws.com/index.html",
            "hasGlb": True,
        }
        pack_bytes = row.get("pack_bytes")
        if pack_bytes:
            entry["glbBytes"] = int(pack_bytes)
        engine_path = clean_field(row.get("file_name"))
        if engine_path:
            entry["enginePath"] = engine_path
        tris = row.get("triangles")
        if tris:
            entry["tris"] = int(tris)
        dims = row.get("size_metres")
        if isinstance(dims, list) and len(dims) == 3 and all(isinstance(x, (int, float)) for x in dims):
            entry["dims"] = [round(float(x), 3) for x in dims]
        buckets[cat_id].append(entry)

    # Sort inside each bucket by clean shorter titles & moderate GLB size for crisp featured cards
    for cid in buckets:
        buckets[cid].sort(
            key=lambda a: (
                0 if 12 <= len(a["title"]) <= 72 else 1,
                0 if 60_000 <= a.get("glbBytes", 0) <= 1_800_000 else 1,
                len(a["title"]),
                a.get("glbBytes", 0),
                a["id"],
            )
        )

    ordered_cats = [c for c in ABO_HERO_ORDER if c in buckets] + [c for c in sorted(buckets) if c not in ABO_HERO_ORDER]
    assets: list[dict] = []
    max_len = max((len(buckets[c]) for c in ordered_cats), default=0)
    for i in range(max_len):
        for c in ordered_cats:
            if i < len(buckets[c]):
                assets.append(buckets[c][i])

    cats_meta = build_categories(assets, ABO_CAT_DEFS, "abo")
    return assets, cats_meta


def ingest_gpoly() -> tuple[list[dict], list[dict]]:
    rows = fetch_jsonl("https://huggingface.co/datasets/codepawl/google-poly-glb/resolve/main/metadata.jsonl")
    ranked: list[tuple[tuple, dict]] = []
    seen_ids: set[str] = set()

    for row in rows:
        item_id = clean_field(row.get("id"))
        files = row.get("files") or {}
        web = clean_field(files.get("web") or row.get("file"))
        thumb = clean_field(row.get("thumbnail"))
        if not item_id or not web or not thumb or item_id in seen_ids:
            continue
        seen_ids.add(item_id)

        raw_cat = clean_field(row.get("category") or row.get("kind") or "other").lower()
        cat_id = GPOLY_CAT_MAP.get(raw_cat, "gpoly-other")
        title = clean_field(row.get("title")) or clean_title_case(item_id)
        author = clean_field(row.get("authors")) or "Google Poly Contributor"
        sub = author if (author and len(author) <= 32) else clean_title_case(raw_cat)
        source_url = clean_field(row.get("source_url") or row.get("poly_url")) or "https://polygone.art/"

        entry: dict = {
            "id": f"gpoly__{item_id}",
            "title": title,
            "catId": cat_id,
            "sub": sub,
            "source": "gpoly",
            "license": "CC-BY-3.0",
            "glbPath": web,
            "thumbPath": thumb,
            "author": author,
            "sourceUrl": source_url,
            "hasGlb": True,
        }
        web_bytes = row.get("web_bytes")
        if web_bytes:
            entry["glbBytes"] = int(web_bytes)
        engine_path = clean_field(files.get("engine") or row.get("file_name"))
        if engine_path:
            entry["enginePath"] = engine_path
        engine_bytes = row.get("engine_bytes")
        if engine_bytes:
            entry["engineBytes"] = int(engine_bytes)
        collision_path = clean_field(files.get("collision"))
        if collision_path:
            entry["collisionPath"] = collision_path
        tris = row.get("triangles")
        if tris:
            entry["tris"] = int(tris)

        sort_key = (
            -int(bool(row.get("curated"))),
            -float(row.get("quality_score") or 0.0),
            -int(row.get("likes") or 0),
            item_id,
        )
        ranked.append((sort_key, entry))

    ranked.sort(key=lambda pair: pair[0])
    assets = [pair[1] for pair in ranked]
    cats_meta = build_categories(assets, GPOLY_CAT_DEFS, "gpoly")
    return assets, cats_meta


def ingest_objaverse() -> tuple[list[dict], list[dict]]:
    rows = fetch_jsonl("https://huggingface.co/datasets/codepawl/objaverse-clean-glb/resolve/main/metadata.jsonl")
    ranked: list[tuple[tuple, dict]] = []
    seen_ids: set[str] = set()

    for row in rows:
        item_id = clean_field(row.get("id"))
        files = row.get("files") or {}
        web = clean_field(files.get("web") or row.get("file"))
        thumb = clean_field(row.get("thumbnail"))
        if not item_id or not web or not thumb or item_id in seen_ids:
            continue
        seen_ids.add(item_id)

        raw_cat = clean_field(row.get("category") or row.get("kind") or "other").lower()
        cat_id = OBJV_CAT_MAP.get(raw_cat, "objv-other")
        title = clean_field(row.get("title")) or clean_title_case(item_id)
        author = clean_field(row.get("authors")) or "Objaverse Creator"
        sub = clean_title_case(raw_cat)
        lic = "CC0-1.0" if clean_field(row.get("license")) == "CC0-1.0" else "CC-BY-4.0"
        source_url = clean_field(row.get("source_url")) or "https://objaverse.allenai.org/"

        entry: dict = {
            "id": f"objv__{item_id}",
            "title": title,
            "catId": cat_id,
            "sub": sub,
            "source": "objaverse",
            "license": lic,
            "glbPath": web,
            "thumbPath": thumb,
            "author": author,
            "sourceUrl": source_url,
            "hasGlb": True,
        }
        web_bytes = row.get("web_bytes")
        if web_bytes:
            entry["glbBytes"] = int(web_bytes)
        engine_path = clean_field(files.get("engine") or row.get("file_name"))
        if engine_path:
            entry["enginePath"] = engine_path
        engine_bytes = row.get("engine_bytes")
        if engine_bytes:
            entry["engineBytes"] = int(engine_bytes)
        collision_path = clean_field(files.get("collision"))
        if collision_path:
            entry["collisionPath"] = collision_path
        tris = row.get("triangles")
        if tris:
            entry["tris"] = int(tris)
        if int(row.get("animations") or 0) > 0:
            entry["animated"] = True

        sort_key = (
            -float(row.get("quality_score") or 0.0),
            -int(row.get("likes") or 0),
            item_id,
        )
        ranked.append((sort_key, entry))

    ranked.sort(key=lambda pair: pair[0])
    assets = [pair[1] for pair in ranked]
    cats_meta = build_categories(assets, OBJV_CAT_DEFS, "objaverse")
    return assets, cats_meta


def compact_path(path: str, expected: str) -> str:
    if not path:
        return ""
    if expected and path == expected:
        return "="
    return path


def interleave_featured(shards: list[list[dict]], hero_ids: list[str]) -> list[dict]:
    by_id: dict[str, dict] = {}
    for lst in shards:
        for item in lst:
            by_id[item["id"]] = item

    used: set[str] = set()
    out: list[dict] = []
    for hid in hero_ids:
        hero = by_id.get(hid)
        if hero and hid not in used:
            out.append(hero)
            used.add(hid)

    queues = [[a for a in lst if a["id"] not in used] for lst in shards]
    max_len = max((len(q) for q in queues), default=0)
    for i in range(max_len):
        for q in queues:
            if i < len(q):
                out.append(q[i])
    return out


def write_search_indices(meta: dict, shard_lists: list[list[dict]]) -> tuple[int, int, int]:
    src_to_idx = {s["id"]: str(i) for i, s in enumerate(meta["sources"])}
    src_by_id = {s["id"]: s for s in meta["sources"]}

    featured = interleave_featured(shard_lists, meta.get("heroIds") or [])

    tsv_lines: list[str] = []
    hay_lines: list[str] = []
    offset = 1  # account for leading '\n'

    for asset in featured:
        aid = clean_field(asset["id"])
        src = clean_field(asset.get("source") or "simready")
        s_meta = src_by_id[src]
        src_idx = src_to_idx[src]
        lic = clean_field(asset.get("license") or s_meta["license"])
        lic_code = LIC_TO_CODE.get(lic, "3")
        cat_id = clean_field(asset.get("catId"))
        sub = clean_field(asset.get("sub"))
        title = clean_field(asset.get("title") or aid)
        glb_bytes = int(asset.get("glbBytes") or 0)
        zip_bytes = int(asset.get("zipBytes") or 0)
        src_bytes = int(asset.get("srcBytes") or 0)
        primary_bytes = glb_bytes if glb_bytes > 0 else zip_bytes
        tris = int(asset.get("tris") or 0)
        has_glb = bool(asset.get("hasGlb"))
        animated = bool(asset.get("animated"))
        rigged = bool(asset.get("rigged"))
        review = bool(asset.get("review"))
        flags = (
            ("g" if has_glb else "")
            + ("a" if animated else "")
            + ("r" if rigged else "")
            + ("v" if review else "")
        )
        author = clean_field(asset.get("author"))
        clips_list = [clean_field(c) for c in (asset.get("clips") or []) if clean_field(c)]
        clips_str = "|".join(clips_list)

        prefix = s_meta.get("idPrefix") or STANDARD_PREFIXES.get(src, "")
        stem = aid[len(prefix):] if prefix and aid.startswith(prefix) else aid

        glb_path = compact_path(
            clean_field(asset.get("glbPath")),
            f"objects/{stem}/{stem}.glb" if src in ("abo", "gpoly", "objaverse", "nasa", "gso") else "",
        )
        thumb_path = compact_path(
            clean_field(asset.get("thumbPath")),
            f"thumbs/{stem}.webp" if src in ("abo", "gpoly", "objaverse", "nasa", "gso") else "",
        )
        engine_path = compact_path(
            clean_field(asset.get("enginePath")),
            f"engine/{stem}/{stem}.glb" if src in ("abo", "gpoly", "objaverse", "nasa", "gso") else "",
        )
        collision_path = compact_path(
            clean_field(asset.get("collisionPath")),
            f"collision/{stem}/{stem}_collision.glb" if src in ("gpoly", "objaverse", "nasa") else "",
        )
        engine_bytes = int(asset.get("engineBytes") or 0)

        dims_val = asset.get("dims")
        dims_str = ""
        if isinstance(dims_val, list) and len(dims_val) == 3:
            dims_str = f"{dims_val[0]},{dims_val[1]},{dims_val[2]}"

        source_url = clean_field(asset.get("sourceUrl"))
        sha256 = clean_field(asset.get("sha256"))

        tsv_cols = [
            aid,
            src_idx,
            lic_code,
            cat_id,
            sub,
            title,
            str(glb_bytes) if glb_bytes else "",
            str(tris) if tris else "",
            flags,
            author,
            clips_str,
            glb_path,
            thumb_path,
            engine_path,
            collision_path,
            str(engine_bytes) if engine_bytes else "",
            str(zip_bytes) if zip_bytes else "",
            str(src_bytes) if src_bytes else "",
            dims_str,
            source_url,
            sha256,
        ]
        tsv_line = "\t".join(tsv_cols)
        tsv_lines.append(tsv_line)

        lic_bucket = "l0" if lic in ("CC0-1.0", "Public-Domain", "MIT") else "l1"
        hay_flags = f"g{'1' if has_glb else '0'}a{'1' if animated else '0'}"
        folded_title = fold_search(title)
        meta_blob = fold_search(" ".join(filter(None, [aid, sub, author, " ".join(clips_list)])))
        hay_cols = [
            str(offset),
            f"s{src_idx}",
            lic_bucket,
            fold_search(cat_id),
            hay_flags,
            str(primary_bytes),
            folded_title,
            meta_blob,
        ]
        hay_lines.append("\t".join(hay_cols))
        offset += utf16_len(tsv_line) + 1  # +1 for '\n'

    tsv_payload = "\n" + "\n".join(tsv_lines) + "\n"
    hay_payload = "\n" + "\n".join(hay_lines) + "\n"
    TSV_PATH.write_text(tsv_payload, encoding="utf-8")
    HAY_PATH.write_text(hay_payload, encoding="utf-8")
    return len(featured), TSV_PATH.stat().st_size, HAY_PATH.stat().st_size


def main() -> None:
    meta = json.loads(META_PATH.read_text(encoding="utf-8"))

    print("Fetching Amazon Berkeley Objects (codepawl/abo-glb)...")
    abo_assets, abo_cats = ingest_abo()
    (DATA_DIR / "catalog.abo.json").write_text(
        json.dumps(abo_assets, ensure_ascii=False, separators=(",", ":")), encoding="utf-8"
    )
    print(f"  -> ABO: {len(abo_assets)} models, {len(abo_cats)} categories")

    print("Fetching Google Poly Archive (codepawl/google-poly-glb)...")
    gpoly_assets, gpoly_cats = ingest_gpoly()
    (DATA_DIR / "catalog.gpoly.json").write_text(
        json.dumps(gpoly_assets, ensure_ascii=False, separators=(",", ":")), encoding="utf-8"
    )
    print(f"  -> Google Poly: {len(gpoly_assets)} models, {len(gpoly_cats)} categories")

    print("Fetching Objaverse Clean (codepawl/objaverse-clean-glb)...")
    objv_assets, objv_cats = ingest_objaverse()
    (DATA_DIR / "catalog.objaverse.json").write_text(
        json.dumps(objv_assets, ensure_ascii=False, separators=(",", ":")), encoding="utf-8"
    )
    objv_anim = sum(1 for a in objv_assets if a.get("animated"))
    objv_cc0 = sum(1 for a in objv_assets if a.get("license") == "CC0-1.0")
    print(f"  -> Objaverse Clean: {len(objv_assets)} models ({objv_anim} animated, {objv_cc0} CC0), {len(objv_cats)} categories")

    batch2_ids = ("abo", "gpoly", "objaverse")
    base_sources = [s for s in meta.get("sources", []) if s["id"] not in batch2_ids]
    new_sources = [
        {
            "id": "abo",
            "nameTr": "Amazon Berkeley Objects (CC BY 4.0)",
            "nameEn": "Amazon Berkeley Objects (CC BY 4.0)",
            "shortName": "Amazon ABO",
            "mobileShortName": "ABO",
            "idPrefix": "abo__",
            "license": "CC-BY-4.0",
            "count": len(abo_assets),
            "glbBytes": 0,
            "catalogFile": "/data/catalog.abo.json",
            "repoUrl": "https://amazon-berkeley-objects.s3.amazonaws.com/index.html",
            "glbRepoUrl": "https://huggingface.co/datasets/codepawl/abo-glb",
            "glbBaseUrl": "https://huggingface.co/datasets/codepawl/abo-glb/resolve/main/",
            "thumbBaseUrl": "https://huggingface.co/datasets/codepawl/abo-glb/resolve/main/",
            "engineBaseUrl": "https://huggingface.co/datasets/codepawl/abo-glb/resolve/main/",
            "opaqueThumb": True,
            "federated": True,
        },
        {
            "id": "gpoly",
            "nameTr": "Google Poly Arşivi (CC BY 3.0)",
            "nameEn": "Google Poly Archive (CC BY 3.0)",
            "shortName": "Google Poly",
            "mobileShortName": "Poly",
            "idPrefix": "gpoly__",
            "license": "CC-BY-3.0",
            "count": len(gpoly_assets),
            "glbBytes": 0,
            "catalogFile": "/data/catalog.gpoly.json",
            "repoUrl": "https://polygone.art/",
            "glbRepoUrl": "https://huggingface.co/datasets/codepawl/google-poly-glb",
            "glbBaseUrl": "https://huggingface.co/datasets/codepawl/google-poly-glb/resolve/main/",
            "thumbBaseUrl": "https://huggingface.co/datasets/codepawl/google-poly-glb/resolve/main/",
            "engineBaseUrl": "https://huggingface.co/datasets/codepawl/google-poly-glb/resolve/main/",
            "opaqueThumb": True,
            "federated": True,
        },
        {
            "id": "objaverse",
            "nameTr": "Objaverse Clean (CC BY 4.0 / CC0)",
            "nameEn": "Objaverse Clean (CC BY 4.0 / CC0)",
            "shortName": "Objaverse",
            "mobileShortName": "Objv",
            "idPrefix": "objv__",
            "license": "CC-BY-4.0",
            "count": len(objv_assets),
            "glbBytes": 0,
            "catalogFile": "/data/catalog.objaverse.json",
            "repoUrl": "https://objaverse.allenai.org/",
            "glbRepoUrl": "https://huggingface.co/datasets/codepawl/objaverse-clean-glb",
            "glbBaseUrl": "https://huggingface.co/datasets/codepawl/objaverse-clean-glb/resolve/main/",
            "thumbBaseUrl": "https://huggingface.co/datasets/codepawl/objaverse-clean-glb/resolve/main/",
            "engineBaseUrl": "https://huggingface.co/datasets/codepawl/objaverse-clean-glb/resolve/main/",
            "opaqueThumb": True,
            "federated": True,
        },
    ]

    meta["sources"] = base_sources + new_sources
    meta["categories"] = [
        c for c in meta.get("categories", []) if c.get("source") not in batch2_ids
    ] + abo_cats + gpoly_cats + objv_cats

    # Load all shards to compute exact totals, verify heroIds, and build search indices
    shard_lists: list[list[dict]] = []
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
        normalized_rows = []
        for r in rows:
            item = dict(r)
            item.setdefault("source", s["id"])
            item.setdefault("license", s["license"])
            normalized_rows.append(item)

            all_ids.add(item["id"])
            total_assets += 1
            if item.get("hasGlb"):
                total_glb_ready += 1
            else:
                total_pending_usd += 1
            if item.get("review"):
                total_review += 1
            lic = item["license"]
            if lic in ("CC0-1.0", "Public-Domain", "MIT"):
                total_cc0_pd += 1
            elif str(lic).startswith("CC-BY"):
                total_cc_by += 1
            if item.get("animated"):
                total_animated += 1
            if not s.get("federated"):
                total_r2_glb_bytes += int(item.get("glbBytes") or 0)
            total_src_bytes += int(item.get("srcBytes") or 0)
            total_zip_bytes += int(item.get("zipBytes") or 0)
        shard_lists.append(normalized_rows)

    existing_heroes = list(meta.get("heroIds") or [])
    abo_hero_1 = next((a["id"] for a in abo_assets if a["catId"] == "abo-seating"), abo_assets[0]["id"])
    abo_hero_2 = next((a["id"] for a in abo_assets if a["catId"] == "abo-lighting"), abo_assets[1]["id"])
    gpoly_hero_1 = next((a["id"] for a in gpoly_assets if a["id"] == "gpoly__pond-5rf3yuzfjaw"), gpoly_assets[0]["id"])
    gpoly_hero_2 = next((a["id"] for a in gpoly_assets if a["id"] == "gpoly__robot-kit-v-1-9l2lt-sxzdp"), gpoly_assets[1]["id"])
    objv_hero_1 = next((a["id"] for a in objv_assets if a["id"] == "objv__phoenix-bird-844ba0cf"), objv_assets[0]["id"])
    objv_hero_2 = next((a["id"] for a in objv_assets if a["id"] == "objv__skull-downloadable-1a9db900"), objv_assets[1]["id"])

    candidate_heroes = [
        "powerTool_welding_station_a01",
        "ph__ArmChair_01",
        objv_hero_1,
        "nasa__james-webb-space-telescope-a",
        abo_hero_1,
        gpoly_hero_1,
        "quat__animatedalien__Alien",
        "si__command-module-apollo-11-d8c63e8a",
        "gso__11pro_SL_TRX_FG",
        "kenney__space-kit__turret_double",
        objv_hero_2,
        abo_hero_2,
        gpoly_hero_2,
        "ph__BarberShopChair_01",
        "engineAssembly_v8_engine_a01",
        "quat__animatedmech__George",
        "si__1903-wright-flyer-d8c62e5e",
        "ph__Barrel_01",
        "kenney__car-kit__garbage-truck",
        "quat__animateddinosaurs__Apatosaurus",
    ] + existing_heroes

    verified_heroes: list[str] = []
    for hid in candidate_heroes:
        if hid in all_ids and hid not in verified_heroes:
            verified_heroes.append(hid)
        if len(verified_heroes) >= 20:
            break

    meta["version"] = "v9-federated"
    meta["generatedAt"] = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    meta["heroIds"] = verified_heroes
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

    META_PATH.write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")

    row_count, tsv_bytes, hay_bytes = write_search_indices(meta, shard_lists)
    print(
        f"\nMETA UPDATED: version={meta['version']} sources={len(meta['sources'])} "
        f"total={total_assets} cc0_pd={total_cc0_pd} cc_by={total_cc_by} "
        f"anim={total_animated} r2_bytes={total_r2_glb_bytes}"
    )
    print(f"HEROES ({len(verified_heroes)}): {verified_heroes}")
    print(
        f"SEARCH INDEX: rows={row_count} "
        f"search.index.tsv={tsv_bytes / 1_000_000:.2f} MB "
        f"search.hay.txt={hay_bytes / 1_000_000:.2f} MB"
    )


if __name__ == "__main__":
    main()
