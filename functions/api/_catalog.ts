export type AssetSource = string;
export type LicenseId =
  | 'CC-BY-4.0'
  | 'CC0-1.0'
  | 'CC-BY-3.0'
  | 'CC-BY-SA-4.0'
  | 'CC-BY-SA-3.0'
  | 'MIT'
  | 'Public-Domain';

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
  glbPath?: string;
  thumbPath?: string;
  dims?: [number, number, number];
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
  shortName?: string;
  mobileShortName?: string;
  idPrefix?: string;
  license: LicenseId;
  count: number;
  glbBytes: number;
  catalogFile: string;
  repoUrl: string;
  glbRepoUrl?: string;
  glbBaseUrl?: string;
  thumbBaseUrl?: string;
  engineBaseUrl?: string;
  opaqueThumb?: boolean;
  federated?: boolean;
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

export function isPublicDomainLicense(lic: LicenseId): boolean {
  return lic === 'CC0-1.0' || lic === 'Public-Domain' || lic === 'MIT';
}

export function isCcByLicense(lic: LicenseId): boolean {
  return lic.startsWith('CC-BY');
}

export function getAllSources(meta: CatalogMeta): AssetSource[] {
  return meta.sources.map((s) => s.id);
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

export function sourceFromAssetId(id: string, meta?: CatalogMeta): AssetSource {
  if (meta) {
    for (const s of meta.sources) {
      if (s.idPrefix && id.startsWith(s.idPrefix)) return s.id;
    }
  }
  if (id.startsWith('kenney__')) return 'kenney';
  if (id.startsWith('si__')) return 'smithsonian';
  if (id.startsWith('quat__')) return 'quaternius';
  if (id.startsWith('ph__')) return 'polyhaven';
  if (id.startsWith('nasa__')) return 'nasa';
  if (id.startsWith('gso__')) return 'gso';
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

function buildAttribution(asset: RawAsset, src: AssetSource, lic: LicenseId, srcMeta?: SourceMeta): string {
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
  if (src === 'polyhaven') {
    const author = asset.author ? ` by ${asset.author}` : '';
    const url = asset.sourceUrl || 'https://polyhaven.com/models';
    return `"${asset.title}"${author} from Poly Haven (${url}), CC0 1.0 (Public Domain). Served via the free Poly Haven API (https://polyhaven.com/our-api).`;
  }
  if (src === 'nasa') {
    const url = asset.sourceUrl || 'https://science.nasa.gov/3d-resources/';
    return `"${asset.title}" — NASA 3D Resources (${url}), Public Domain (NASA media usage guidelines). Web GLB via codepawl/nasa-3d-glb.`;
  }
  if (src === 'gso') {
    const url = asset.sourceUrl || 'https://huggingface.co/datasets/codepawl/scanned-objects-glb';
    return `"${asset.title}" from Google Scanned Objects (${url}), CC BY 4.0 (Copyright 2020 Google LLC). Web GLB via codepawl/scanned-objects-glb.`;
  }
  if (src === 'simready') {
    return `"${asset.id}" from NVIDIA SimReady Assets (https://huggingface.co/datasets/nvidia/simready-assets), licensed under CC BY 4.0. Web GLB via codepawl/simready-glb.`;
  }
  return `"${asset.title}" from ${srcMeta?.nameEn || src} (${asset.sourceUrl || srcMeta?.repoUrl || SITE_ORIGIN}), ${lic}.`;
}

function resolveAbsoluteUrl(baseUrl: string | undefined, path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  if (path.startsWith('/')) return `${SITE_ORIGIN}${path}`;
  const cleanBase = (baseUrl || '').replace(/\/+$/, '');
  const joined = cleanBase ? `${cleanBase}/${path.replace(/^\/+/, '')}` : `/${path.replace(/^\/+/, '')}`;
  return joined.startsWith('/') ? `${SITE_ORIGIN}${joined}` : joined;
}

export function enrichAsset(
  asset: RawAsset,
  meta: CatalogMeta,
  includeSnippets = false
): EnrichedAsset {
  const src: AssetSource = asset.source ?? sourceFromAssetId(asset.id, meta);
  const srcMeta = meta.sources.find((s) => s.id === src);
  const lic: LicenseId = asset.license ?? srcMeta?.license ?? (src === 'simready' ? 'CC-BY-4.0' : 'CC0-1.0');

  let glbUrl: string | null = null;
  let thumbUrl: string | null = null;
  if (asset.hasGlb) {
    if (asset.glbPath) {
      glbUrl = resolveAbsoluteUrl(srcMeta?.glbBaseUrl, asset.glbPath);
    } else if (src === 'kenney') {
      const stem = encodeURIComponent(asset.id.replace(/^kenney__/, ''));
      glbUrl = `${ASSET_ORIGIN}/kenney/glb/${stem}.glb`;
    } else if (src === 'smithsonian') {
      const stem = encodeURIComponent(asset.id.replace(/^si__/, ''));
      glbUrl = `${ASSET_ORIGIN}/smithsonian/glb/${stem}.glb`;
    } else if (src === 'quaternius') {
      const stem = encodeURIComponent(asset.id.replace(/^quat__/, ''));
      glbUrl = `${ASSET_ORIGIN}/quaternius/glb/${stem}.glb`;
    } else {
      const stem = encodeURIComponent(asset.id);
      glbUrl = `${meta.endpoints.glbBase}${stem}.glb`;
    }

    if (asset.thumbPath) {
      thumbUrl = resolveAbsoluteUrl(srcMeta?.thumbBaseUrl, asset.thumbPath);
    } else if (src === 'kenney') {
      const stem = encodeURIComponent(asset.id.replace(/^kenney__/, ''));
      thumbUrl = `${ASSET_ORIGIN}/kenney/thumbs/${stem}.webp`;
    } else if (src === 'smithsonian') {
      const stem = encodeURIComponent(asset.id.replace(/^si__/, ''));
      thumbUrl = `${ASSET_ORIGIN}/smithsonian/thumbs/${stem}.webp`;
    } else if (src === 'quaternius') {
      const stem = encodeURIComponent(asset.id.replace(/^quat__/, ''));
      thumbUrl = `${ASSET_ORIGIN}/quaternius/thumbs/${stem}.webp`;
    } else {
      const stem = encodeURIComponent(asset.id);
      thumbUrl = `${meta.endpoints.thumbBase}${stem}.webp`;
    }
  }

  const engineBase = (srcMeta?.engineBaseUrl || srcMeta?.glbBaseUrl || '').replace(/\/+$/, '');
  const engineGlbUrl =
    asset.enginePath && (engineBase || /^https?:\/\//i.test(asset.enginePath))
      ? resolveAbsoluteUrl(engineBase, asset.enginePath)
      : null;
  const collisionGlbUrl =
    asset.collisionPath && (engineBase || /^https?:\/\//i.test(asset.collisionPath))
      ? resolveAbsoluteUrl(engineBase, asset.collisionPath)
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
    attribution: buildAttribution(asset, src, lic, srcMeta),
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

export function normalizeSource(raw?: string | null, meta?: CatalogMeta): AssetSource | null {
  if (!raw) return null;
  const v = raw.trim().toLowerCase();
  const aliases: Record<string, string> = {
    'poly-haven': 'polyhaven',
    'poly_haven': 'polyhaven',
    'google-scanned-objects': 'gso',
    'scanned-objects': 'gso',
    'nasa-3d': 'nasa',
    'nasa3d': 'nasa',
  };
  const resolved = aliases[v] ?? v;
  if (meta) {
    return meta.sources.some((s) => s.id === resolved) ? resolved : null;
  }
  return resolved;
}

export function normalizeLicense(raw?: string | null): 'cc0' | 'cc-by' | null {
  if (!raw) return null;
  const v = raw.trim().toLowerCase();
  if (v === 'cc0' || v === 'cc0-1.0' || v === 'public-domain' || v === 'pd') return 'cc0';
  if (v === 'cc-by' || v === 'cc-by-4.0' || v === 'cc-by-3.0') return 'cc-by';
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
  const srcFilter = normalizeSource(params.source, meta);
  const licFilter = normalizeLicense(params.license);
  const category = params.category?.trim() || null;
  const animatedOnly = Boolean(params.animated);
  const query = (params.q || '').trim();
  const limit = Math.max(1, Math.min(100, Math.floor(params.limit ?? 20)));
  const offset = Math.max(0, Math.floor(params.offset ?? 0));

  const targetSources: AssetSource[] = srcFilter ? [srcFilter] : getAllSources(meta);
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
    const src = item.source ?? sourceFromAssetId(item.id, meta);
    const srcMeta = meta.sources.find((s) => s.id === src);
    const lic = item.license ?? srcMeta?.license ?? (src === 'simready' ? 'CC-BY-4.0' : 'CC0-1.0');
    if (licFilter === 'cc0' && !isPublicDomainLicense(lic)) continue;
    if (licFilter === 'cc-by' && !isCcByLicense(lic)) continue;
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
        srcMeta?.shortName ?? '',
        isPublicDomainLicense(lic) ? 'cc0 public domain pd' : 'cc-by cc by 4.0 attribution',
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
