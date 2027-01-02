# ATELIER 3D

**13,795 open-source 3D models** across 7 archives in an airy, distraction-free monochrome web studio — live WebGL previews, built-in **animation playback**, copy-ready **Three.js / R3F / `<model-viewer>`** snippets, client-side **batch ZIP downloads**, **REST API**, and a **remote MCP server** for AI agents.

- **Live Studio:** https://atelier.hasanyahsi.com
- **Interactive API & MCP Portal:** https://atelier.hasanyahsi.com/developers (alias: `/mcp`)
- **API & MCP Guide (`/llms.txt`):** https://atelier.hasanyahsi.com/llms.txt
- **Remote MCP Endpoint:** `https://atelier.hasanyahsi.com/api/mcp`
- **Code License:** MIT (`hasanyahsitr/atelier-3d`)

---

## Archives Indexed (13,795 / 13,795 live WebGL GLBs)

| Source | License | Models | Animated | Hosting |
| :--- | :--- | ---: | ---: | :--- |
| **NVIDIA SimReady** | `CC BY 4.0` | `3,285` | — | Cloudflare R2 (`3.82 GB`) + OpenUSD links |
| **Kenney 3D** | `CC0-1.0` | `4,451` | `158` | Cloudflare R2 (`38 MB`) + Engine GLB |
| **Smithsonian Open Access 3D** | `CC0-1.0` | `3,451` | — | Cloudflare R2 (`4.97 GB`) + Collision GLB |
| **Quaternius 3D** | `CC0-1.0` | `797` | `140` | Cloudflare R2 (`33 MB`) + Engine GLB |
| **Poly Haven** | `CC0-1.0` | `522` | — | Federated Edge GLB Packer (`/api/polyhaven/:id.glb`, `0 B` R2) |
| **NASA 3D Resources** | `Public Domain` | `256` | — | Federated HF CORS CDN (`0 B` R2) + Engine/Collision GLB |
| **Google Scanned Objects (GSO)** | `CC BY 4.0` | `1,033` | — | Federated HF CORS CDN (`0 B` R2) + Engine GLB |
| **Total** | **`9,477` CC0/PD + `4,318` CC BY** | **`13,795`** | **`298`** | **Hybrid R2 (`~8.93 GB`, `$0/mo`) + Zero-Cost Federated CDNs** |

---

## Key Features
- **Live Three.js WebGL Inspector:** Demand-driven render loop (0% idle GPU), wireframe, bounding box, precision metric grid, studio backdrop cycle, PNG snapshot, `Cmd/Ctrl+K` quick search, deep-linkable URLs (`?asset=<id>`).
- **Live Animation Player:** Play/pause, clip selector (e.g., 15 clips on Quaternius Alien), and speed control (`0.5×` / `1×` / `1.5×`) powered by `THREE.AnimationMixer`.
- **Developer Snippets & Batch ZIP:** One-click copy for `Three.js (GLTFLoader + MeshoptDecoder)`, `React Three Fiber (useGLTF)`, `<model-viewer>`, and CDN URLs — plus zero-dependency client-side PKZIP export (`models/*.glb` + `manifest.json` + `ATTRIBUTION.txt`).
- **Sources, License & Animated Filters:** One-click `All | CC0 | SimReady` pills, `Animated 3D` filter (`?animated=1`), bilingual TR/EN UI, light & dark studio themes.
- **Mobile-first Touch Ergonomics:** Native document scrolling on mobile with sticky command bar and bottom-sheet inspector.

---

## Public REST API (CORS `*`, no API key)
- `GET /api/stats` — Version, totals, 4 sources, categories, and endpoint map.
- `GET /api/search?q=alien&source=quaternius&license=cc0&animated=1&limit=10` — Multi-source search across titles, IDs, kits, categories, and animation clip names.
- `GET /api/assets/:id` — Single-shard lookup with direct CDN URLs, attribution notice, and copy-ready Three.js / R3F / HTML snippets.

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
- `search_3d_assets` (`query?`, `source?`, `license?`, `animated?`, `limit?`)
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
- **NVIDIA SimReady Assets** — `CC BY 4.0` (keep attribution notices).
- **Kenney 3D**, **Smithsonian Open Access 3D**, and **Quaternius 3D** — `CC0 1.0` Public Domain.
- WebGL GLB packs provided via `codepawl/simready-glb`, `kenney-glb`, `smithsonian-3d-glb`, and `quaternius-glb`.
- Not endorsed by the Smithsonian Institution; Smithsonian name and logos remain trademarked.

Built open-source by [Hasan Yahşi](https://hasanyahsi.com) · [GitHub Sponsors](https://github.com/sponsors/hasanyahsitr)
