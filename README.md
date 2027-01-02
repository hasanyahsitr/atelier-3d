# ATELIER 3D

**37,734 open-source 3D models** across 10 archives in an airy, distraction-free monochrome web studio — edge-paginated search (`< 150 KB` initial load), live WebGL previews, built-in **animation playback (952 animated models)**, copy-ready **Three.js / R3F / `<model-viewer>`** snippets, client-side **batch ZIP downloads**, **REST API**, and a **remote MCP server** for AI agents.

- **Live Studio:** https://atelier.hasanyahsi.com
- **Interactive API & MCP Portal:** https://atelier.hasanyahsi.com/developers (alias: `/mcp`)
- **API & MCP Guide (`/llms.txt`):** https://atelier.hasanyahsi.com/llms.txt
- **Remote MCP Endpoint:** `https://atelier.hasanyahsi.com/api/mcp`
- **Code License:** MIT (`hasanyahsitr/atelier-3d`)

---

## Archives Indexed (37,734 / 37,734 live WebGL GLBs)

| Source | License | Models | Animated | Hosting |
| :--- | :--- | ---: | ---: | :--- |
| **NVIDIA SimReady** | `CC BY 4.0` | `3,285` | — | Cloudflare R2 (`3.82 GB`) + OpenUSD links |
| **Kenney 3D** | `CC0-1.0` | `4,451` | `158` | Cloudflare R2 (`38 MB`) + Engine GLB |
| **Smithsonian Open Access 3D** | `CC0-1.0` | `3,451` | — | Cloudflare R2 (`4.97 GB`) + Collision GLB |
| **Quaternius 3D** | `CC0-1.0` | `797` | `140` | Cloudflare R2 (`33 MB`) + Engine GLB |
| **Poly Haven** | `CC0-1.0` | `522` | — | Federated Edge GLB Packer (`/api/polyhaven/:id.glb`, `0 B` R2) |
| **NASA 3D Resources** | `Public Domain` | `256` | — | Federated HF CORS CDN (`0 B` R2) + Engine/Collision GLB |
| **Google Scanned Objects (GSO)** | `CC BY 4.0` | `1,033` | — | Federated HF CORS CDN (`0 B` R2) + Engine GLB |
| **Amazon Berkeley Objects (ABO)** | `CC BY 4.0` | `7,953` | — | Federated HF CORS CDN (`0 B` R2) + Engine GLB |
| **Google Poly Archive** | `CC BY 3.0` | `9,971` | — | Federated HF CORS CDN (`0 B` R2) + Engine/Collision GLB |
| **Objaverse Clean** | `CC BY 4.0` / `CC0` (`39`) | `6,015` | `654` | Federated HF CORS CDN (`0 B` R2) + Engine/Collision GLB |
| **Total** | **`9,516` CC0/PD + `28,218` CC BY** | **`37,734`** | **`952`** | **Hybrid R2 (`~8.86 GB`, `$0/mo`) + Zero-Cost Federated CDNs** |

---

## Key Features
- **Edge-Paginated Search Index:** Pre-folded flat TSV + haystack index (`search.index.tsv` / `search.hay.txt`) runs inside Cloudflare Pages Functions with SIMD `indexOf` jumps — initial `/` load transfers `< 150 KB` instead of 16 MB of client-side JSON shards.
- **Live Three.js WebGL Inspector:** Demand-driven render loop (0% idle GPU), wireframe, bounding box, precision metric grid, studio backdrop cycle, PNG snapshot, `Cmd/Ctrl+K` quick search, deep-linkable URLs (`?asset=<id>`).
- **Live Animation Player:** Play/pause, clip selector, and speed control (`0.5×` / `1×` / `1.5×`) powered by `THREE.AnimationMixer` across 952 animated models.
- **Developer Snippets & Batch ZIP:** One-click copy for `Three.js (GLTFLoader + MeshoptDecoder)`, `React Three Fiber (useGLTF)`, `<model-viewer>`, and CDN URLs — plus zero-dependency client-side PKZIP export (`models/*.glb` + `manifest.json` + `ATTRIBUTION.txt`).
- **Sources, License & Animated Filters:** One-click archive chips, `CC0` filter, `Animated` filter (`?animated=1`), bilingual TR/EN UI, light & dark studio themes.
- **Mobile-first Touch Ergonomics:** Native document scrolling on mobile with sticky command bar and spacious full-screen 3D studio modal.

---

## Public REST API (CORS `*`, no API key)
- `GET /api/stats` — Version, totals, 10 sources, categories, and endpoint map.
- `GET /api/search?q=phoenix&source=objaverse&license=cc-by&animated=1&sort=featured&limit=10&offset=0` — Fast edge-indexed search across all 37,734 models. Supports `q`, `source`, `license`, `category`, `sub`, `status` (`all|glb|usd`), `sort` (`featured|name_asc|size_asc|size_desc`), `animated` (`1|true`), `limit` (1–100), `offset`.
- `GET /api/assets/:id` — Single-model TSV lookup with direct CDN URLs, attribution notice, and copy-ready Three.js / R3F / HTML snippets.
- `GET /api/assets?ids=id1,id2,...` — Batch lookup for up to 100 IDs.
- `GET /api/random?source=...&license=...&animated=1` — Random live 3D GLB model with snippets.
- `GET /api/polyhaven/:id.glb` — Edge-cached single-file GLB packed on-the-fly from the official Poly Haven API.

---

## MCP Server (Cursor, Claude, Antigravity)

### Remote Streamable HTTP (Recommended — zero install)
```json
{
  "mcpServers": {
    "atelier-3d": {
      "url": "https://atelier.hasanyahsi.com/api/mcp"
    }
  }
}
```

### Local Stdio Bridge (zero dependencies, Node.js 20+)
```json
{
  "mcpServers": {
    "atelier-3d": {
      "command": "node",
      "args": ["/path/to/atelier-3d/mcp/atelier-3d-mcp.mjs"]
    }
  }
}
```

**Tools exposed:**
- `search_3d_assets` (`query?`, `source?`, `license?`, `animated?`, `sort?`, `limit?`)
- `get_3d_asset` (`id`)
- `list_3d_sources`
- `random_3d_asset` (`source?`, `license?`, `animated?`)

---

## Development
```bash
npm install
npm run dev
npm run build
```

## Asset Attribution & Trademarks
- **NVIDIA SimReady**, **Google Scanned Objects (GSO)**, **Amazon Berkeley Objects (ABO)**, and **Objaverse Clean** (except 39 CC0 items) — `CC BY 4.0`.
- **Google Poly Archive** — `CC BY 3.0`.
- **Kenney 3D**, **Smithsonian Open Access 3D**, **Quaternius 3D**, and **Poly Haven** — `CC0 1.0` Public Domain.
- **NASA 3D Resources** — US Public Domain (NASA media usage guidelines).
- WebGL GLB packs provided via `codepawl/*` Hugging Face datasets and the official Poly Haven API.
- Not endorsed by the Smithsonian Institution, NASA, or Amazon; trademarks remain owned by their respective institutions.

Built open-source by [Hasan Yahşi](https://hasanyahsi.com) · [GitHub Sponsors](https://github.com/sponsors/hasanyahsitr)
