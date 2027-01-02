export type AssetSource = 'simready' | 'kenney' | 'smithsonian' | 'quaternius';
export type LicenseId = 'CC-BY-4.0' | 'CC0-1.0';

export interface PagesEnv {
  ASSETS: {
    fetch(request: Request): Promise<Response>;
  };
}

export interface PagesContext {
  request: Request;
  env: PagesEnv;
  params?: Record<string, string | string[] | undefined>;
}

export interface RawAsset {
  id: string;
  title: string;
  catId: string;
  sub: string;
  source?: AssetSource;
  license?: LicenseId;
  srcBytes?: number;
  zipBytes?: number;
  glbBytes?: number;
  engineBytes?: number;
  enginePath?: string;
  collisionPath?: string;
  sourceUrl?: string;
  author?: string;
  tris?: number;
  animated?: boolean;
  rigged?: boolean;
  clips?: string[];
  sha256?: string;
  hasGlb: boolean;
}

export interface SourceMeta {
  id: AssetSource;
  nameTr: string;
  nameEn: string;
  license: LicenseId;
  count: number;
  glbBytes: number;
  catalogFile: string;
  repoUrl: string;
  glbRepoUrl?: string;
  engineBaseUrl?: string;
}

export interface CategoryMeta {
  id: string;
  source?: AssetSource;
  nameTr: string;
  nameEn: string;
  count: number;
  glbCount: number;
}

export interface CatalogMeta {
  version: string;
  generatedAt: string;
  endpoints: {
    glbBase: string;
    thumbBase: string;
    usdBase: string;
  };
  sources: SourceMeta[];
  totals: {
    assets: number;
    glbReady: number;
    pendingUsd: number;
    cc0Count?: number;
    ccByCount?: number;
    animatedCount?: number;
    glbBytes?: number;
    zipBytes?: number;
    sourceBytes?: number;
  };
  categories: CategoryMeta[];
}

export interface EnrichedAsset {
  id: string;
  title: string;
  source: AssetSource;
  license: LicenseId;
  catId: string;
  sub: string;
  author: string | null;
  tris: number | null;
  glbBytes: number;
  engineBytes: number | null;
  animated: boolean;
  rigged: boolean;
  clips: string[];
  glbUrl: string | null;
  thumbUrl: string | null;
  engineGlbUrl: string | null;
  collisionGlbUrl: string | null;
  usdUrl: string | null;
  sourceUrl: string | null;
  viewerUrl: string;
  attribution: string;
  snippets?: {
    threeJs: string;
    r3f: string;
    html: string;
  };
}

export const SITE_ORIGIN = 'https://atelier.hasanyahsi.com';
export const ASSET_ORIGIN = 'https://atelier-assets.hasanyahsi.com';
export const ALL_SOURCES: AssetSource[] = ['simready', 'quaternius', 'smithsonian', 'kenney'];

export const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Accept, Mcp-Session-Id',
};

export function corsPreflight(): Response {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export function jsonResponse(data: unknown, status = 200, cacheSeconds = 300): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': cacheSeconds > 0 ? `public, max-age=${cacheSeconds}` : 'no-store',
      ...CORS_HEADERS,
    },
  });
}

let cachedMeta: Promise<CatalogMeta> | null = null;
const cachedShards = new Map<AssetSource, Promise<RawAsset[]>>();

export function getMeta(env: PagesEnv, origin: string): Promise<CatalogMeta> {
  if (!cachedMeta) {
    cachedMeta = (async () => {
      const res = await env.ASSETS.fetch(new Request(new URL('/data/meta.json', origin).toString()));
      if (!res.ok) throw new Error(`Failed loading meta.json (${res.status})`);
      return (await res.json()) as CatalogMeta;
    })().catch((err) => {
      cachedMeta = null;
      throw err;
    });
  }
  return cachedMeta;
}

export function sourceFromAssetId(id: string): AssetSource {
  if (id.startsWith('kenney__')) return 'kenney';
  if (id.startsWith('si__')) return 'smithsonian';
  if (id.startsWith('quat__')) return 'quaternius';
  return 'simready';
}

export function getShard(
  env: PagesEnv,
  origin: string,
  meta: CatalogMeta,
  source: AssetSource
): Promise<RawAsset[]> {
  let promise = cachedShards.get(source);
  if (!promise) {
    const def = meta.sources.find((s) => s.id === source);
    if (!def) return Promise.resolve([]);
    promise = (async () => {
      const res = await env.ASSETS.fetch(new Request(new URL(def.catalogFile, origin).toString()));
      if (!res.ok) throw new Error(`Failed loading ${def.catalogFile} (${res.status})`);
      const rows = (await res.json()) as RawAsset[];
      return rows.map((r) => ({
        ...r,
        source: r.source ?? def.id,
        license: r.license ?? def.license,
      }));
    })().catch((err) => {
      cachedShards.delete(source);
      throw err;
    });
    cachedShards.set(source, promise);
  }
  return promise;
}

function buildAttribution(asset: RawAsset, src: AssetSource, lic: LicenseId): string {
  if (src === 'kenney') {
    const url = asset.sourceUrl || 'https://kenney.nl/assets?q=3d';
    return `"${asset.title}" from ${asset.sub} by Kenney (${url}), ${lic} (Public Domain). Web GLB via codepawl/kenney-glb.`;
  }
  if (src === 'quaternius') {
    const url = asset.sourceUrl || 'https://quaternius.com';
    return `"${asset.title}" from ${asset.sub} by Quaternius (${url}), ${lic} (Public Domain). Web GLB via codepawl/quaternius-glb.`;
  }
  if (src === 'smithsonian') {
    const author = asset.author || 'Smithsonian Institution';
    return `"${asset.title}" — ${author}, Smithsonian Open Access (https://3d.si.edu), ${lic}. Not endorsed by the Smithsonian Institution; Smithsonian name and logo remain trademarked. Web GLB via codepawl/smithsonian-3d-glb.`;
  }
  return `"${asset.id}" from NVIDIA SimReady Assets (https://huggingface.co/datasets/nvidia/simready-assets), licensed under CC BY 4.0. Web GLB via codepawl/simready-glb.`;
}

export function enrichAsset(
  asset: RawAsset,
  meta: CatalogMeta,
  includeSnippets = false
): EnrichedAsset {
  const src: AssetSource = asset.source ?? sourceFromAssetId(asset.id);
  const lic: LicenseId = asset.license ?? (src === 'simready' ? 'CC-BY-4.0' : 'CC0-1.0');
  const srcMeta = meta.sources.find((s) => s.id === src);

  let glbUrl: string | null = null;
  let thumbUrl: string | null = null;
  if (asset.hasGlb) {
    if (src === 'kenney') {
      const stem = encodeURIComponent(asset.id.replace(/^kenney__/, ''));
      glbUrl = `${ASSET_ORIGIN}/kenney/glb/${stem}.glb`;
      thumbUrl = `${ASSET_ORIGIN}/kenney/thumbs/${stem}.webp`;
    } else if (src === 'smithsonian') {
      const stem = encodeURIComponent(asset.id.replace(/^si__/, ''));
      glbUrl = `${ASSET_ORIGIN}/smithsonian/glb/${stem}.glb`;
      thumbUrl = `${ASSET_ORIGIN}/smithsonian/thumbs/${stem}.webp`;
    } else if (src === 'quaternius') {
      const stem = encodeURIComponent(asset.id.replace(/^quat__/, ''));
      glbUrl = `${ASSET_ORIGIN}/quaternius/glb/${stem}.glb`;
      thumbUrl = `${ASSET_ORIGIN}/quaternius/thumbs/${stem}.webp`;
    } else {
      const stem = encodeURIComponent(asset.id);
      glbUrl = `${meta.endpoints.glbBase}${stem}.glb`;
      thumbUrl = `${meta.endpoints.thumbBase}${stem}.webp`;
    }
  }

  const engineBase = srcMeta?.engineBaseUrl?.replace(/\/+$/, '') || '';
  const engineGlbUrl =
    asset.enginePath && engineBase ? `${engineBase}/${asset.enginePath.replace(/^\/+/, '')}` : null;
  const collisionGlbUrl =
    asset.collisionPath && engineBase
      ? `${engineBase}/${asset.collisionPath.replace(/^\/+/, '')}`
      : null;
  const usdUrl =
    src === 'simready' ? `${meta.endpoints.usdBase}${encodeURIComponent(asset.id)}` : null;

  const out: EnrichedAsset = {
    id: asset.id,
    title: asset.title,
    source: src,
    license: lic,
    catId: asset.catId,
    sub: asset.sub,
    author: asset.author ?? (src === 'simready' ? 'NVIDIA' : null),
    tris: asset.tris ?? null,
    glbBytes: asset.glbBytes ?? asset.zipBytes ?? 0,
    engineBytes: asset.engineBytes ?? null,
    animated: Boolean(asset.animated),
    rigged: Boolean(asset.rigged),
    clips: asset.clips ?? [],
    glbUrl,
    thumbUrl,
    engineGlbUrl,
    collisionGlbUrl,
    usdUrl,
    sourceUrl: asset.sourceUrl ?? srcMeta?.repoUrl ?? null,
    viewerUrl: `${SITE_ORIGIN}/?asset=${encodeURIComponent(asset.id)}`,
    attribution: buildAttribution(asset, src, lic),
  };

  if (includeSnippets && glbUrl) {
    const safeTitle = asset.title.replace(/"/g, '&quot;');
    out.snippets = {
      threeJs:
        `import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';\n` +
        `import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';\n\n` +
        `const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);\n` +
        `const gltf = await loader.loadAsync('${glbUrl}');\n` +
        `scene.add(gltf.scene);`,
      r3f:
        `import { useGLTF } from '@react-three/drei';\n\n` +
        `export function Model(props) {\n` +
        `  const { scene } = useGLTF('${glbUrl}');\n` +
        `  return <primitive object={scene} {...props} />;\n` +
        `}`,
      html: `<model-viewer src="${glbUrl}" alt="${safeTitle}" camera-controls auto-rotate ar></model-viewer>`,
    };
  }

  return out;
}

export interface SearchParams {
  q?: string;
  source?: string;
  license?: string;
  category?: string;
  animated?: boolean;
  limit?: number;
  offset?: number;
}

export function normalizeSource(raw?: string | null): AssetSource | null {
  if (!raw) return null;
  const v = raw.trim().toLowerCase();
  if (v === 'simready' || v === 'kenney' || v === 'smithsonian' || v === 'quaternius') {
    return v;
  }
  return null;
}

export function normalizeLicense(raw?: string | null): 'cc0' | 'cc-by' | null {
  if (!raw) return null;
  const v = raw.trim().toLowerCase();
  if (v === 'cc0' || v === 'cc0-1.0') return 'cc0';
  if (v === 'cc-by' || v === 'cc-by-4.0') return 'cc-by';
  return null;
}

export async function searchCatalog(
  env: PagesEnv,
  origin: string,
  params: SearchParams
): Promise<{
  total: number;
  limit: number;
  offset: number;
  query: string;
  filters: {
    source: AssetSource | 'all';
    license: 'cc0' | 'cc-by' | 'all';
    category: string | null;
    animated: boolean;
  };
  items: EnrichedAsset[];
}> {
  const meta = await getMeta(env, origin);
  const srcFilter = normalizeSource(params.source);
  const licFilter = normalizeLicense(params.license);
  const category = params.category?.trim() || null;
  const animatedOnly = Boolean(params.animated);
  const query = (params.q || '').trim();
  const limit = Math.max(1, Math.min(100, Math.floor(params.limit ?? 20)));
  const offset = Math.max(0, Math.floor(params.offset ?? 0));

  const targetSources: AssetSource[] = srcFilter ? [srcFilter] : ALL_SOURCES;
  const shardArrays = await Promise.all(
    targetSources.map((s) => getShard(env, origin, meta, s))
  );

  // Interleave across sources so mixed searches show diverse results first
  const combined: RawAsset[] = [];
  const maxLen = Math.max(0, ...shardArrays.map((arr) => arr.length));
  for (let i = 0; i < maxLen; i += 1) {
    for (const arr of shardArrays) {
      if (i < arr.length) combined.push(arr[i]);
    }
  }

  const catMap = new Map<string, CategoryMeta>();
  for (const c of meta.categories) catMap.set(c.id, c);

  const tokens = query ? query.toLowerCase().split(/\s+/).filter(Boolean) : [];
  const matched: RawAsset[] = [];

  for (const item of combined) {
    const src = item.source ?? sourceFromAssetId(item.id);
    const lic = item.license ?? (src === 'simready' ? 'CC-BY-4.0' : 'CC0-1.0');
    if (licFilter === 'cc0' && lic !== 'CC0-1.0') continue;
    if (licFilter === 'cc-by' && lic !== 'CC-BY-4.0') continue;
    if (category && item.catId !== category) continue;
    if (animatedOnly && !item.animated) continue;

    if (tokens.length > 0) {
      const cat = catMap.get(item.catId);
      const hay = [
        item.id,
        item.title,
        item.sub,
        item.author ?? '',
        src,
        lic === 'CC0-1.0' ? 'cc0 public domain' : 'cc-by cc by 4.0 nvidia',
        item.animated ? 'animated rigged' : item.rigged ? 'rigged' : '',
        item.clips ? item.clips.join(' ') : '',
        cat?.nameEn ?? '',
        cat?.nameTr ?? '',
      ]
        .join(' ')
        .toLowerCase();
      let ok = true;
      for (const tok of tokens) {
        if (!hay.includes(tok)) {
          ok = false;
          break;
        }
      }
      if (!ok) continue;
    }
    matched.push(item);
  }

  const slice = matched.slice(offset, offset + limit);
  return {
    total: matched.length,
    limit,
    offset,
    query,
    filters: {
      source: srcFilter ?? 'all',
      license: licFilter ?? 'all',
      category,
      animated: animatedOnly,
    },
    items: slice.map((a) => enrichAsset(a, meta, false)),
  };
}
