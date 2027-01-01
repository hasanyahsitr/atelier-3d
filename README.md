# ATELIER 3D

**An airy, monochrome web studio to inspect 3,285 physically accurate 3D assets (GLB & OpenUSD) live in WebGL.**

[![Live Demo](https://img.shields.io/badge/Live-atelier.hasanyahsi.com-141518?style=flat-square)](https://atelier.hasanyahsi.com)
[![License: MIT](https://img.shields.io/badge/Code-MIT-6c707a?style=flat-square)](./LICENSE)
[![Sponsor](https://img.shields.io/badge/Sponsor-hasanyahsitr-141518?style=flat-square&logo=githubsponsors)](https://github.com/sponsors/hasanyahsitr)

![ATELIER 3D preview](./public/og-image.png)

## Features

- **Airy Monochrome Light Studio** — Bright `#FFFFFF` / `#F5F4F0` architectural daylight default (with calm slate dark mode toggle), zero neon clutter, generous specimen spacing.
- **Docked Live 3D Inspector (Three.js + Meshopt + Draco)** — Inspect **all 3,285 GLB-ready assets (100% live WebGL)** directly in the browser with demand-driven `0%` idle GPU rendering, wireframe, bounding box, precision CAD grid, studio backdrop cycle, real-world `Box3` dimensions, triangle/mesh/material counts, and **one-click PNG snapshot export**.
- **Instant Sub-2ms Search & Navigation** — Pre-indexed search across all **3,285 models** and **12 industrial disciplines**, `⌘K` / `Ctrl K` command palette, `↑↓←→` 2D keyboard navigation, `R` random 3D discovery, and grid ↔ technical table view.
- **Transparent Download Clarity** — Distinguishes lightweight `.glb` file sizes (e.g. `2.5 MB`) from full raw OpenUSD `.zip` archive volumes (e.g. `1.2 GB`), plus copyable `<model-viewer>` embed snippets and SHA-256 digests.
- **Responsive Mobile Sheet** — Native `<dialog closedby="any">` top-layer inspector with `Previous / Next` model stepping on mobile and tablet viewports.
- **Modern Web Standards** — Built with CSS `@layer`, `@container style()`, `@starting-style` + `transition-behavior: allow-discrete`, View Transitions, and `overscroll-behavior: contain` (`modern-web-guidance legacy-scan`: `0` findings).
- **Bilingual (TR / EN)** — Automatically adapts to browser language with `?lang=tr` / `?lang=en` support.

## Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `⌘K` / `Ctrl K` | Open quick search & command palette |
| `↑` `↓` `←` `→` | Step through models (desktop) |
| `R` | Jump to a random GLB-ready model |
| `/` | Focus search input |
| Double-click tile | Open fullscreen 3D inspector |

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 6, Vanilla CSS (zero runtime CSS-in-JS or utility bloat)
- **3D Engine:** Three.js (`GLTFLoader`, `MeshoptDecoder`, `DRACOLoader`, `RoomEnvironment`, `OrbitControls`)
- **Hosting:** Cloudflare Pages + Pages Functions (`_headers`, 301 redirect middleware)
- **Icons:** Lucide React

## Local Development

```bash
npm install
npm run dev
```

Production build (copies Draco WASM decoders, typechecks, and bundles):

```bash
npm run build
npm run preview
```

Optional environment variables for self-hosting GLB/WebP/ZIP assets (e.g. Cloudflare R2): see [`.env.example`](./.env.example).

## Rebuilding Catalog Data

The prebuilt public catalog lives in `public/data/catalog.v1.json` and `public/data/meta.json` (contains zero private cloud links or IDs). To regenerate it from your own source catalog and transfer log:

```bash
export SIMREADY_KATALOG_PATH=/path/to/SimReady_Katalog.json
export SIMREADY_TRANSFER_LOG_PATH=/path/to/transfer-log.jsonl
# Optional JSON map: {"asset_id": {"drive_file_id": "...", "drive_web_link": "..."}}
# export SIMREADY_PILOT_OVERRIDES_JSON='{}'
npm run build:catalog
```

## Phase 3: USD → GLB Batch Conversion (Complete — 3,285 / 3,285)

All **857 remaining USD-only assets** (15-model pilot + 842-model Colab batch) have been converted to Meshopt + WebP `.glb` files and `512×512` transparent studio `.webp` thumbnails and published to Cloudflare R2 (`3.82 GB` total GLB across all **3,285 models**). The reusable notebook remains available in [`scripts/phase3/ATELIER_3D_Phase3_Colab.ipynb`](./scripts/phase3/ATELIER_3D_Phase3_Colab.ipynb):

[![Open In Colab](https://colab.research.google.com/assets/colab-badge.svg)](https://colab.research.google.com/github/hasanyahsitr/atelier-3d/blob/main/scripts/phase3/ATELIER_3D_Phase3_Colab.ipynb)

1. Choose **Runtime → Change runtime type → High-RAM CPU** (the pipeline is CPU + download bound).
2. Add your `CF_WORKERS_TOKEN` under Colab **Secrets** and enable **Notebook access**.
3. Run **Runtime → Run all** — already-uploaded models on R2 are skipped automatically if a session disconnects.

To sync local catalog metadata from R2 after running the notebook:

```bash
python3 scripts/phase3/publish_to_r2.py --sync-from-r2 --version v5-full3d
```


## Dataset Attribution & License

- **Web Application Source Code:** [MIT License](./LICENSE) — © 2027 [Hasan Yahşi](https://hasanyahsi.com)
- **3D Assets:** [NVIDIA SimReady Assets](https://huggingface.co/datasets/nvidia/simready-assets) — licensed under **CC BY 4.0**.
- **Web-Optimized GLB Layer:** [codepawl/simready-glb](https://huggingface.co/datasets/codepawl/simready-glb).

## Author & Support

Built by **Hasan Yahşi**

- Website: [hasanyahsi.com](https://hasanyahsi.com)
- GitHub: [@hasanyahsitr](https://github.com/hasanyahsitr)
- Support development: [GitHub Sponsors](https://github.com/sponsors/hasanyahsitr)
