#!/usr/bin/env python3
"""Render transparent 512x512 studio WebP thumbnails from Meshopt GLBs via Three.js + headless Chrome.

Usage:
  python3 render_thumbs.py --glb-dir <out/glb> --thumb-dir <out/thumbs> [--only id1,id2] [--force]
"""

from __future__ import annotations

import argparse
import base64
import functools
import http.server
import io
import mimetypes
import socketserver
import threading
import time
from pathlib import Path
from urllib.parse import unquote, urlparse

from PIL import Image
from playwright.sync_api import sync_playwright

REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_THREE_DIR = REPO_ROOT / "node_modules" / "three"

THUMB_HTML = r"""<!doctype html>
<html>
<head>
<meta charset="utf-8">
<title>ATELIER 3D Thumbnail Renderer</title>
<script type="importmap">
{
  "imports": {
    "three": "/three/build/three.module.js",
    "three/addons/": "/three/examples/jsm/"
  }
}
</script>
<style>
  html, body { margin: 0; padding: 0; background: transparent; overflow: hidden; }
  canvas { display: block; width: 512px; height: 512px; }
</style>
</head>
<body>
<canvas id="view" width="512" height="512"></canvas>
<script type="module">
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const SIZE = 512;
const FOV = 30;
const YAW_DEG = 35;
const ELEV_DEG = 22;
const FILL_FRACTION = 0.85;

const canvas = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  alpha: true,
  premultipliedAlpha: false,
  preserveDrawingBuffer: true,
});
renderer.setPixelRatio(1);
renderer.setSize(SIZE, SIZE, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.setClearColor(0x000000, 0);

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
scene.environment = envTarget.texture;

const keyLight = new THREE.DirectionalLight(0xfff6eb, 1.55);
keyLight.position.set(3.5, 5.5, 4.5);
scene.add(keyLight);

const rimLight = new THREE.DirectionalLight(0xeef2f7, 0.55);
rimLight.position.set(-4, 3, -4);
scene.add(rimLight);

const camera = new THREE.PerspectiveCamera(FOV, 1, 0.01, 1000);
const dracoLoader = new DRACOLoader();
const loader = new GLTFLoader();
loader.setDRACOLoader(dracoLoader);
loader.setMeshoptDecoder(MeshoptDecoder);

function disposeTree(root) {
  const materials = new Set();
  const textures = new Set();
  root.traverse((obj) => {
    if (!obj.isMesh) return;
    if (obj.geometry) obj.geometry.dispose();
    if (obj.material) {
      const list = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of list) materials.add(m);
    }
  });
  for (const m of materials) {
    for (const v of Object.values(m)) {
      if (v && v.isTexture) textures.add(v);
    }
    m.dispose();
  }
  for (const t of textures) t.dispose();
}

function boxCorners(box) {
  const pts = [];
  for (const x of [box.min.x, box.max.x]) {
    for (const y of [box.min.y, box.max.y]) {
      for (const z of [box.min.z, box.max.z]) {
        pts.push(new THREE.Vector3(x, y, z));
      }
    }
  }
  return pts;
}

function placeCamera(target, distance, radius) {
  const yaw = THREE.MathUtils.degToRad(YAW_DEG);
  const elev = THREE.MathUtils.degToRad(ELEV_DEG);
  camera.position.set(
    target.x + Math.sin(yaw) * Math.cos(elev) * distance,
    target.y + Math.sin(elev) * distance,
    target.z + Math.cos(yaw) * Math.cos(elev) * distance,
  );
  camera.near = Math.max(distance - radius * 2.5, distance / 1000, 0.001);
  camera.far = Math.max(distance + radius * 2.5, camera.near + 10);
  camera.updateProjectionMatrix();
  camera.lookAt(target);
  camera.updateMatrixWorld();
}

function frameModel(root) {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  const radius = Math.max(sphere.radius, 0.001);
  const target = box.getCenter(new THREE.Vector3());
  const corners = boxCorners(box);
  let distance = radius / Math.sin(THREE.MathUtils.degToRad(FOV / 2));

  for (let i = 0; i < 3; i += 1) {
    placeCamera(target, distance, radius);
    const projected = new THREE.Box2();
    for (const c of corners) {
      const p = c.clone().project(camera);
      projected.expandByPoint(new THREE.Vector2(p.x, p.y));
    }
    const halfExtent = Math.max(
      projected.max.x - projected.min.x,
      projected.max.y - projected.min.y,
    ) / 2;
    const centre = projected.getCenter(new THREE.Vector2());
    const halfH = Math.tan(THREE.MathUtils.degToRad(FOV / 2)) * distance;
    const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
    const up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
    target.addScaledVector(right, centre.x * halfH).addScaledVector(up, centre.y * halfH);
    if (halfExtent > 0.001) {
      distance *= halfExtent / FILL_FRACTION;
    }
  }
  placeCamera(target, distance, radius);
  return {
    min: box.min.toArray(),
    max: box.max.toArray(),
    radius,
  };
}

window.renderThumbnail = async (assetId) => {
  await MeshoptDecoder.ready;
  const gltf = await loader.loadAsync(`/glb/${encodeURIComponent(assetId)}.glb`);
  const root = gltf.scene;

  let meshCount = 0;
  let glassTweaked = 0;
  root.traverse((obj) => {
    if (!obj.isMesh) return;
    meshCount += 1;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const m of mats) {
      // Ensure glass / very low-opacity materials keep subtle specular visibility on transparent studio renders
      if (m && m.transparent && typeof m.opacity === 'number' && m.opacity < 0.25) {
        m.opacity = Math.max(m.opacity, 0.28);
        m.needsUpdate = true;
        glassTweaked += 1;
      }
    }
  });

  scene.add(root);
  try {
    const info = frameModel(root);
    renderer.clear();
    renderer.render(scene, camera);
    const dataUrl = canvas.toDataURL('image/png');
    return { dataUrl, meshCount, glassTweaked, bounds: info };
  } finally {
    scene.remove(root);
    disposeTree(root);
  }
};

window.__ready = true;
</script>
</body>
</html>
"""


class QuietThreadingServer(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True
    allow_reuse_address = True


def make_handler(glb_dir: Path, three_dir: Path):
    glb_root = glb_dir.resolve()
    three_root = three_dir.resolve()

    class Handler(http.server.BaseHTTPRequestHandler):
        def log_message(self, format: str, *args) -> None:  # noqa: A002
            return

        def do_GET(self) -> None:
            path = unquote(urlparse(self.path).path)
            if path == "/thumb.html":
                body = THUMB_HTML.encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "text/html; charset=utf-8")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
                return

            target: Path | None = None
            if path.startswith("/glb/"):
                rel = path[len("/glb/") :]
                candidate = (glb_root / rel).resolve()
                if str(candidate).startswith(str(glb_root)) and candidate.is_file():
                    target = candidate
            elif path.startswith("/three/"):
                rel = path[len("/three/") :]
                candidate = (three_root / rel).resolve()
                if str(candidate).startswith(str(three_root)) and candidate.is_file():
                    target = candidate

            if target is None:
                self.send_response(404)
                self.end_headers()
                self.wfile.write(b"Not found")
                return

            ctype = mimetypes.guess_type(target.name)[0] or "application/octet-stream"
            if target.suffix == ".js":
                ctype = "text/javascript; charset=utf-8"
            elif target.suffix == ".glb":
                ctype = "model/gltf-binary"
            data = target.read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

    return Handler


def main() -> None:
    parser = argparse.ArgumentParser(description="Render 512x512 transparent WebP thumbnails")
    parser.add_argument("--glb-dir", required=True, type=Path)
    parser.add_argument("--thumb-dir", required=True, type=Path)
    parser.add_argument("--three-dir", default=DEFAULT_THREE_DIR, type=Path)
    parser.add_argument("--only", default="", help="Comma-separated asset IDs")
    parser.add_argument("--force", action="store_true")
    parser.add_argument("--quality", type=int, default=86)
    parser.add_argument("--chrome", default="/usr/bin/google-chrome")
    args = parser.parse_args()

    if not args.glb_dir.is_dir():
        raise FileNotFoundError(args.glb_dir)
    if not (args.three_dir / "build" / "three.module.js").is_file():
        raise FileNotFoundError(f"Three.js module not found under {args.three_dir}")

    args.thumb_dir.mkdir(parents=True, exist_ok=True)
    asset_ids = sorted(p.stem for p in args.glb_dir.glob("*.glb"))
    if args.only.strip():
        wanted = {x.strip() for x in args.only.split(",") if x.strip()}
        asset_ids = [aid for aid in asset_ids if aid in wanted]
    if not args.force:
        asset_ids = [aid for aid in asset_ids if not (args.thumb_dir / f"{aid}.webp").is_file()]

    if not asset_ids:
        print("No thumbnails to render.")
        return

    server = QuietThreadingServer(("127.0.0.1", 0), make_handler(args.glb_dir, args.three_dir))
    port = server.server_address[1]
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()

    failed: list[tuple[str, str]] = []
    started = time.time()
    try:
        with sync_playwright() as p:
            exe = args.chrome if args.chrome and Path(args.chrome).is_file() else None
            browser = p.chromium.launch(
                executable_path=exe,
                headless=True,
                args=[
                    "--use-gl=angle",
                    "--use-angle=swiftshader",
                    "--enable-unsafe-swiftshader",
                    "--ignore-gpu-blocklist",
                    "--no-sandbox",
                ],
            )
            page = browser.new_page(viewport={"width": 512, "height": 512})
            page_errors: list[str] = []
            page.on("pageerror", lambda err: page_errors.append(str(err)))
            page.on("console", lambda msg: page_errors.append(f"console.{msg.type}: {msg.text}") if msg.type == "error" else None)

            page.goto(f"http://127.0.0.1:{port}/thumb.html", wait_until="load")
            page.wait_for_function("() => window.__ready === true", timeout=60000)

            for idx, aid in enumerate(asset_ids, 1):
                t0 = time.time()
                page_errors.clear()
                try:
                    res = page.evaluate("async (id) => await window.renderThumbnail(id)", aid)
                    data_url = res["dataUrl"]
                    header, b64 = data_url.split(",", 1)
                    if "image/png" not in header:
                        raise RuntimeError(f"Unexpected data URL header: {header}")
                    png_bytes = base64.b64decode(b64)
                    im = Image.open(io.BytesIO(png_bytes)).convert("RGBA")
                    if im.size != (512, 512):
                        raise RuntimeError(f"Unexpected image size: {im.size}")
                    for corner in ((0, 0), (511, 0), (0, 511), (511, 511)):
                        if im.getpixel(corner)[3] != 0:
                            raise RuntimeError(f"Corner {corner} is not transparent: {im.getpixel(corner)}")
                    alpha_band = im.getchannel("A")
                    alpha_pixels = (
                        alpha_band.get_flattened_data()
                        if hasattr(alpha_band, "get_flattened_data")
                        else alpha_band.getdata()
                    )
                    nonzero = sum(1 for v in alpha_pixels if v > 10)
                    coverage = nonzero / (512 * 512)
                    if coverage < 0.005:
                        raise RuntimeError(f"Blank/low coverage thumbnail: {coverage*100:.2f}%")

                    out_path = args.thumb_dir / f"{aid}.webp"
                    tmp_path = args.thumb_dir / f"{aid}.webp.tmp"
                    im.save(tmp_path, format="WEBP", quality=args.quality, method=6)
                    tmp_path.replace(out_path)
                    out_kb = out_path.stat().st_size / 1024.0
                    print(
                        f"[{idx:3d}/{len(asset_ids)}] {aid:44s} "
                        f"cov={coverage*100:5.1f}% glass={res.get('glassTweaked',0)} "
                        f"webp={out_kb:5.1f}KB {time.time()-t0:4.1f}s",
                        flush=True,
                    )
                except Exception as exc:
                    err_msg = f"{exc}" + (f" | {'; '.join(page_errors)}" if page_errors else "")
                    failed.append((aid, err_msg))
                    print(f"[{idx:3d}/{len(asset_ids)}] FAIL {aid}: {err_msg}", flush=True)

            browser.close()
    finally:
        server.shutdown()
        server.server_close()

    elapsed = time.time() - started
    print(f"Thumbnails done: ok={len(asset_ids)-len(failed)}/{len(asset_ids)} failed={len(failed)} elapsed={elapsed:.1f}s")
    if failed:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
