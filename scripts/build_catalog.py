#!/usr/bin/env python3
"""Merge SimReady_Katalog.json and transfer-log.jsonl into public catalog + private Drive manifest."""

from __future__ import annotations

import json
import os
import re
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
KATALOG_PATH = Path(os.environ.get("SIMREADY_KATALOG_PATH", "SimReady_Katalog.json"))
TRANSFER_LOG_PATH = Path(os.environ.get("SIMREADY_TRANSFER_LOG_PATH", "transfer-log.jsonl"))

PUBLIC_DATA_DIR = ROOT / "public" / "data"
PRIVATE_DATA_DIR = ROOT / "data-private"

_PILOT_OVERRIDES_RAW = os.environ.get("SIMREADY_PILOT_OVERRIDES_JSON", "{}")
PILOT_FALLBACK: dict[str, dict[str, str]] = json.loads(_PILOT_OVERRIDES_RAW)

CATEGORY_EN = {
    "01": "Healthcare & Laboratory",
    "02": "Automotive & Vehicle Parts",
    "03": "Industrial, Factory & Robotics",
    "04": "Office, Furniture & Decor",
    "05": "Kitchen, Food & Grocery",
    "06": "Warehouse & Logistics",
    "07": "Computers, Electronics & Energy",
    "08": "Construction, Facilities & HVAC",
    "09": "Hand Tools, Repair & Paint",
    "10": "Safety & Protective Equipment",
    "11": "Cleaning & Everyday Utility",
    "12": "General, Toys & Miscellaneous",
}

ACRONYMS = {
    "hv": "HV",
    "ac": "AC",
    "dc": "DC",
    "tv": "TV",
    "pc": "PC",
    "led": "LED",
    "usb": "USB",
    "hvac": "HVAC",
    "agv": "AGV",
    "amr": "AMR",
    "cnc": "CNC",
    "pcb": "PCB",
    "cpu": "CPU",
    "gpu": "GPU",
    "ups": "UPS",
    "pvc": "PVC",
    "led": "LED",
    "dvd": "DVD",
    "cd": "CD",
    "id": "ID",
    "ppe": "PPE",
    "iv": "IV",
    "ct": "CT",
    "mri": "MRI",
    "qr": "QR",
}


def humanize_title(asset_id: str) -> str:
    # Split underscores and camelCase boundaries cleanly (e.g. HVgenerator -> HV generator)
    spaced = asset_id.replace("_", " ").replace("-", " ")
    spaced = re.sub(r"([A-Z]{2,})([a-z]{3,})", r"\1 \2", spaced)
    spaced = re.sub(r"([a-z0-9])([A-Z])", r"\1 \2", spaced)
    spaced = re.sub(r"([A-Z]+)([A-Z][a-z])", r"\1 \2", spaced)
    tokens = []
    for raw in spaced.split():
        low = raw.lower()
        if low in ACRONYMS:
            tokens.append(ACRONYMS[low])
        elif re.match(r"^[a-z]\d+$", low):
            tokens.append(raw.upper())
        elif re.match(r"^\d+(mm|cm|m|ml|l|g|kg|v|w|oz|in|ft)$", low):
            tokens.append(low)
        else:
            tokens.append(raw.capitalize())
    return " ".join(tokens)


def parse_category(cat_tr: str) -> tuple[str, str]:
    m = re.match(r"^(\d{2})\s*-\s*(.+)$", cat_tr.strip())
    if not m:
        raise ValueError(f"Unexpected category format: {cat_tr!r}")
    return m.group(1), m.group(2).strip()


def load_transfer_log() -> dict[str, dict]:
    records: dict[str, dict] = {}
    with TRANSFER_LOG_PATH.open("r", encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line:
                continue
            rec = json.loads(line)
            asset_id = rec.get("asset")
            if not asset_id:
                continue
            if asset_id not in records:
                records[asset_id] = rec
            else:
                # Prefer records containing drive_file_id
                if rec.get("drive_file_id") and not records[asset_id].get("drive_file_id"):
                    records[asset_id] = rec
    return records


def main() -> None:
    if not KATALOG_PATH.is_file():
        raise FileNotFoundError(KATALOG_PATH)
    if not TRANSFER_LOG_PATH.is_file():
        raise FileNotFoundError(TRANSFER_LOG_PATH)

    katalog = json.loads(KATALOG_PATH.read_text(encoding="utf-8"))
    transfer_log = load_transfer_log()

    PUBLIC_DATA_DIR.mkdir(parents=True, exist_ok=True)
    PRIVATE_DATA_DIR.mkdir(parents=True, exist_ok=True)

    public_items: list[dict] = []
    private_manifest: list[dict] = []

    cat_meta: dict[str, dict] = {}
    cat_sub_counts: dict[str, Counter] = defaultdict(Counter)

    source_revision = None
    glb_revision = None
    total_src_bytes = 0
    total_zip_bytes = 0
    glb_ready = 0
    pending_usd = 0
    review_flagged = 0

    glb_base = "https://huggingface.co/datasets/codepawl/simready-glb/resolve/c8164c030c555b1fac02f4c4eebecb28e028d4d4/glb/"
    thumb_base = "https://huggingface.co/datasets/codepawl/simready-glb/resolve/c8164c030c555b1fac02f4c4eebecb28e028d4d4/thumbs/"
    usd_base = "https://huggingface.co/datasets/nvidia/simready-assets/tree/c87614185fef57102b9c9dc1d44b5fa7a2a5d844/"

    for entry in katalog:
        aid = entry["asset_id"]
        log_rec = transfer_log.get(aid)
        if log_rec is None:
            raise AssertionError(f"Missing transfer log record for {aid}")

        cat_id, name_tr = parse_category(entry["category_tr"])
        name_en = CATEGORY_EN.get(cat_id, name_tr)
        sub = (entry.get("subcategory") or "General").strip()

        src_bytes = int(log_rec.get("source_bytes") or 0)
        zip_bytes = int(log_rec.get("zip_bytes") or 0)
        sha256 = (log_rec.get("zip_sha256") or "").strip().lower()
        if zip_bytes <= 0 or len(sha256) != 64:
            raise AssertionError(f"Invalid size/sha256 for {aid}: bytes={zip_bytes}, sha={sha256}")

        glb_url = (entry.get("web_glb_source_url") or "").strip() or None
        thumb_url = (entry.get("web_thumbnail_source_url") or "").strip() or None
        usd_url = entry["source_url"].strip()
        if glb_url is not None:
            assert glb_url == f"{glb_base}{aid}.glb", f"Unexpected GLB URL for {aid}: {glb_url}"
            assert thumb_url == f"{thumb_base}{aid}.webp", f"Unexpected thumb URL for {aid}: {thumb_url}"
        assert usd_url == f"{usd_base}{aid}", f"Unexpected USD URL for {aid}: {usd_url}"

        has_glb = glb_url is not None
        review = entry.get("category_review") == "Gözden geçir"

        if source_revision is None and entry.get("source_revision"):
            source_revision = entry["source_revision"]
        if glb_revision is None and entry.get("web_glb_revision"):
            glb_revision = entry["web_glb_revision"]

        total_src_bytes += src_bytes
        total_zip_bytes += zip_bytes
        if has_glb:
            glb_ready += 1
        else:
            pending_usd += 1
        if review:
            review_flagged += 1

        if cat_id not in cat_meta:
            cat_meta[cat_id] = {
                "id": cat_id,
                "nameTr": name_tr,
                "nameEn": name_en,
                "fullTr": entry["category_tr"],
                "count": 0,
                "glbCount": 0,
            }
        cat_meta[cat_id]["count"] += 1
        if has_glb:
            cat_meta[cat_id]["glbCount"] += 1
        cat_sub_counts[cat_id][sub] += 1

        public_items.append(
            {
                "id": aid,
                "title": humanize_title(aid),
                "catId": cat_id,
                "sub": sub,
                "srcBytes": src_bytes,
                "zipBytes": zip_bytes,
                "sha256": sha256,
                "hasGlb": has_glb,
                "review": review,
            }
        )

        drive_file_id = log_rec.get("drive_file_id")
        drive_web_link = log_rec.get("drive_web_link")
        if not drive_file_id and aid in PILOT_FALLBACK:
            drive_file_id = PILOT_FALLBACK[aid]["drive_file_id"]
            drive_web_link = PILOT_FALLBACK[aid]["drive_web_link"]
        if not drive_file_id:
            raise AssertionError(f"Missing drive_file_id for {aid}")

        private_manifest.append(
            {
                "asset_id": aid,
                "category_tr": entry["category_tr"],
                "subcategory": sub,
                "drive_file_id": drive_file_id,
                "drive_web_link": drive_web_link,
                "source_bytes": src_bytes,
                "zip_bytes": zip_bytes,
                "zip_sha256": sha256,
                "has_glb": has_glb,
                "glb_source_url": glb_url,
                "thumb_source_url": thumb_url,
                "source_url": usd_url,
                "source_revision": entry.get("source_revision"),
                "category_review": entry.get("category_review"),
            }
        )

    HERO_SPOTLIGHT_IDS = [
        "powerTool_welding_station_a01",
        "drivetrain_transfer_case_a01",
        "ultrasound_b01",
        "airSystem_compressor_a01",
        "engineAssembly_v8_engine_a01",
    ]

    CURATED_TOP_IDS = [
        "powerTool_welding_station_a01",
        "engineAssembly_v8_engine_a01",
        "ultrasound_b01",
        "airSystem_compressor_a01",
        "drivetrain_transfer_case_a01",
        "Xray_machine_buckyTable_a01",
        "vehicleSupport_scissor_lift_c01",
        "furniture_counter_coffeeStation_a01",
        "storage_toolbox_foldout_hardCase_a01",
        "testingTool_brake_dynamometer_a01",
        "ppe_respirator_halfMask_a01",
        "lighting_taskLight_rigidInspection_a01",
        "bed_hospital_standard_a02",
        "stethoscope_electronic_a01",
        "handTool_wrench_pipe_a01",
        "storageSystem_rack_heavyDuty_d01",
    ]

    item_by_id = {it["id"]: it for it in public_items}
    for hid in HERO_SPOTLIGHT_IDS:
        assert hid in item_by_id and item_by_id[hid]["hasGlb"], f"Invalid hero ID: {hid}"
    for cid_top in CURATED_TOP_IDS:
        assert cid_top in item_by_id and item_by_id[cid_top]["hasGlb"], f"Invalid curated ID: {cid_top}"

    curated_set = set(CURATED_TOP_IDS)
    ordered_public: list[dict] = [item_by_id[i] for i in CURATED_TOP_IDS]

    # Round-robin interleave remaining GLB-ready items across (catId, sub) groups
    # prioritizing larger/more detailed assets first so early pages look diverse.
    glb_buckets: dict[tuple[str, str], list[dict]] = defaultdict(list)
    usd_items: list[dict] = []
    for it in public_items:
        if it["id"] in curated_set:
            continue
        if it["hasGlb"]:
            glb_buckets[(it["catId"], it["sub"])].append(it)
        else:
            usd_items.append(it)

    for bucket in glb_buckets.values():
        bucket.sort(key=lambda x: (-x["zipBytes"], x["id"].lower()))

    # Interleave categories evenly, cycling through each category's subcategory queues
    cat_sub_queues: dict[str, list[list[dict]]] = defaultdict(list)
    for (c_id, _sub), bucket in sorted(glb_buckets.items(), key=lambda kv: (kv[0][0], -len(kv[1]), kv[0][1].lower())):
        cat_sub_queues[c_id].append(bucket)

    cat_keys = sorted(cat_sub_queues.keys())
    cat_sub_idx = {c: 0 for c in cat_keys}
    remaining_glb = sum(len(b) for b in glb_buckets.values())
    while remaining_glb > 0:
        progressed = False
        for c in cat_keys:
            queues = [q for q in cat_sub_queues[c] if q]
            if not queues:
                continue
            idx = cat_sub_idx[c] % len(queues)
            ordered_public.append(queues[idx].pop(0))
            cat_sub_idx[c] = idx + 1
            remaining_glb -= 1
            progressed = True
        if not progressed:
            break

    usd_items.sort(key=lambda x: (x["catId"], x["id"].lower()))
    ordered_public.extend(usd_items)
    public_items = ordered_public

    categories = []
    for cid in sorted(cat_meta.keys()):
        cm = cat_meta[cid]
        subs = [
            {"name": s, "count": c}
            for s, c in sorted(cat_sub_counts[cid].items(), key=lambda kv: (-kv[1], kv[0].lower()))
        ]
        categories.append({**cm, "subcategories": subs})

    existing_glb_bytes: dict[str, int] = {}
    existing_cat_path = PUBLIC_DATA_DIR / "catalog.v1.json"
    if existing_cat_path.is_file():
        try:
            for row in json.loads(existing_cat_path.read_text(encoding="utf-8")):
                if isinstance(row, dict) and isinstance(row.get("glbBytes"), int) and row["glbBytes"] > 0:
                    existing_glb_bytes[row["id"]] = row["glbBytes"]
        except Exception:
            pass

    total_glb_bytes = 0
    for it in public_items:
        if it["hasGlb"] and it["id"] in existing_glb_bytes:
            it["glbBytes"] = existing_glb_bytes[it["id"]]
            total_glb_bytes += it["glbBytes"]

    totals = {
        "assets": len(public_items),
        "glbReady": glb_ready,
        "pendingUsd": pending_usd,
        "reviewFlagged": review_flagged,
        "sourceBytes": total_src_bytes,
        "zipBytes": total_zip_bytes,
    }
    if total_glb_bytes > 0:
        totals["glbBytes"] = total_glb_bytes

    meta = {
        "version": "v2",
        "generatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "sourceRevision": source_revision,
        "glbRevision": glb_revision,
        "heroIds": HERO_SPOTLIGHT_IDS,
        "endpoints": {
            "glbBase": glb_base,
            "thumbBase": thumb_base,
            "usdBase": usd_base,
        },
        "totals": totals,
        "categories": categories,
    }

    # Assertions
    assert len(public_items) == 3285, f"Expected 3285, got {len(public_items)}"
    assert len({x["id"] for x in public_items}) == 3285, "Duplicate asset IDs in ordered list!"
    assert glb_ready == 2428, f"Expected 2428 GLB-ready, got {glb_ready}"
    assert pending_usd == 857, f"Expected 857 pending, got {pending_usd}"
    assert len(private_manifest) == 3285, f"Expected 3285 private manifest rows, got {len(private_manifest)}"
    assert len(categories) == 12, f"Expected 12 categories, got {len(categories)}"

    catalog_json = json.dumps(public_items, ensure_ascii=False, separators=(",", ":"))
    meta_json = json.dumps(meta, ensure_ascii=False, indent=2)
    private_json = json.dumps(private_manifest, ensure_ascii=False, indent=2)

    assert "drive.google.com" not in catalog_json, "SECURITY: drive.google.com leaked into catalog.v1.json!"
    assert "drive_file_id" not in catalog_json, "SECURITY: drive_file_id leaked into catalog.v1.json!"
    assert "drive.google.com" not in meta_json, "SECURITY: drive.google.com leaked into meta.json!"
    assert "drive_file_id" not in meta_json, "SECURITY: drive_file_id leaked into meta.json!"

    (PUBLIC_DATA_DIR / "catalog.v1.json").write_text(catalog_json, encoding="utf-8")
    (PUBLIC_DATA_DIR / "meta.json").write_text(meta_json, encoding="utf-8")
    (PRIVATE_DATA_DIR / "drive-manifest.json").write_text(private_json, encoding="utf-8")
    os.chmod(PRIVATE_DATA_DIR / "drive-manifest.json", 0o600)

    print(
        f"OK: catalog={len(public_items)} glbReady={glb_ready} pendingUsd={pending_usd} "
        f"hero={len(HERO_SPOTLIGHT_IDS)} curated={len(CURATED_TOP_IDS)} review={review_flagged} "
        f"srcGB={total_src_bytes/1e9:.2f} zipGB={total_zip_bytes/1e9:.2f} "
        f"catalogSizeKB={len(catalog_json.encode())/1024:.1f} privateManifest={len(private_manifest)}"
    )


if __name__ == "__main__":
    main()
