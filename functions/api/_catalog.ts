export type AssetSource = string;
export type LicenseId =
  | 'CC-BY-4.0'
  | 'CC0-1.0'
  | 'CC-BY-3.0'
  | 'CC-BY-SA-4.0'
  | 'CC-BY-SA-3.0'
  | 'MIT'
  | 'Public-Domain';

export type SortMode = 'featured' | 'name_asc' | 'size_asc' | 'size_desc';
export type StatusFilter = 'all' | 'glb' | 'usd';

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
  review?: boolean;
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
  hasGlb: boolean;
  author: string | null;
  tris: number | null;
  dims?: [number, number, number] | null;
  glbBytes: number;
  engineBytes: number | null;
  zipBytes?: number | null;
  srcBytes?: number | null;
  sha256?: string | null;
  animated: boolean;
  rigged: boolean;
  review?: boolean;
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

const CODE_TO_LIC: Record<string, LicenseId> = {
  '0': 'CC0-1.0',
  '1': 'Public-Domain',
  '2': 'MIT',
  '3': 'CC-BY-4.0',
  '4': 'CC-BY-3.0',
  '5': 'CC-BY-SA-4.0',
  '6': 'CC-BY-SA-3.0',
};

const TR_CHAR_MAP: Record<string, string> = {
  İ: 'i',
  I: 'i',
  ı: 'i',
  Ş: 's',
  ş: 's',
  Ğ: 'g',
  ğ: 'g',
  Ü: 'u',
  ü: 'u',
  Ö: 'o',
  ö: 'o',
  Ç: 'c',
  ç: 'c',
};

const TR_FOLD_RE = /[İIıŞşĞğÜüÖöÇç]/g;

export function foldSearch(s: string): string {
  return s.replace(TR_FOLD_RE, (ch) => TR_CHAR_MAP[ch] ?? ch).toLowerCase().trim();
}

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

interface SearchIndex {
  hay: string;
  tsv: string;
}

let cachedMeta: Promise<CatalogMeta> | null = null;
let cachedIndex: Promise<SearchIndex> | null = null;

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

export function getSearchIndex(env: PagesEnv, origin: string): Promise<SearchIndex> {
  if (!cachedIndex) {
    cachedIndex = (async () => {
      const [hayRes, tsvRes] = await Promise.all([
        env.ASSETS.fetch(new Request(new URL('/data/search.hay.txt', origin).toString())),
        env.ASSETS.fetch(new Request(new URL('/data/search.index.tsv', origin).toString())),
      ]);
      if (!hayRes.ok) throw new Error(`Failed loading search.hay.txt (${hayRes.status})`);
      if (!tsvRes.ok) throw new Error(`Failed loading search.index.tsv (${tsvRes.status})`);
      const [hay, tsv] = await Promise.all([hayRes.text(), tsvRes.text()]);
      return { hay, tsv };
    })().catch((err) => {
      cachedIndex = null;
      throw err;
    });
  }
  return cachedIndex;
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
  if (id.startsWith('abo__')) return 'abo';
  if (id.startsWith('gpoly__')) return 'gpoly';
  if (id.startsWith('objv__')) return 'objaverse';
  return 'simready';
}

function getSourcePrefix(src: AssetSource, meta: CatalogMeta): string {
  const sMeta = meta.sources.find((s) => s.id === src);
  if (sMeta?.idPrefix !== undefined) return sMeta.idPrefix;
  const fallback: Record<string, string> = {
    kenney: 'kenney__',
    smithsonian: 'si__',
    quaternius: 'quat__',
    polyhaven: 'ph__',
    nasa: 'nasa__',
    gso: 'gso__',
    abo: 'abo__',
    gpoly: 'gpoly__',
    objaverse: 'objv__',
  };
  return fallback[src] ?? '';
}

export function parseTsvLine(line: string, meta: CatalogMeta): RawAsset {
  const cols = line.split('\t');
  const id = cols[0] ?? '';
  const srcIdx = Number(cols[1]);
  const srcMeta =
    Number.isFinite(srcIdx) && srcIdx >= 0 && srcIdx < meta.sources.length
      ? meta.sources[srcIdx]
      : undefined;
  const src: AssetSource = srcMeta?.id ?? sourceFromAssetId(id, meta);
  const lic: LicenseId = CODE_TO_LIC[cols[2] ?? ''] ?? srcMeta?.license ?? 'CC-BY-4.0';
  const catId = cols[3] ?? '';
  const sub = cols[4] ?? '';
  const title = cols[5] || id;
  const glbBytes = cols[6] ? Number(cols[6]) : undefined;
  const tris = cols[7] ? Number(cols[7]) : undefined;
  const flags = cols[8] ?? '';
  const author = cols[9] || undefined;
  const clips = cols[10] ? cols[10].split('|').filter(Boolean) : undefined;

  const prefix = getSourcePrefix(src, meta);
  const stem = prefix && id.startsWith(prefix) ? id.slice(prefix.length) : id;

  const rawGlb = cols[11] ?? '';
  const rawThumb = cols[12] ?? '';
  const rawEngine = cols[13] ?? '';
  const rawCollision = cols[14] ?? '';

  const glbPath = rawGlb === '=' ? `objects/${stem}/${stem}.glb` : rawGlb || undefined;
  const thumbPath = rawThumb === '=' ? `thumbs/${stem}.webp` : rawThumb || undefined;
  const enginePath = rawEngine === '=' ? `engine/${stem}/${stem}.glb` : rawEngine || undefined;
  const collisionPath =
    rawCollision === '=' ? `collision/${stem}/${stem}_collision.glb` : rawCollision || undefined;

  const engineBytes = cols[15] ? Number(cols[15]) : undefined;
  const zipBytes = cols[16] ? Number(cols[16]) : undefined;
  const srcBytes = cols[17] ? Number(cols[17]) : undefined;

  let dims: [number, number, number] | undefined;
  if (cols[18]) {
    const parts = cols[18].split(',').map(Number);
    if (parts.length === 3 && parts.every((n) => Number.isFinite(n))) {
      dims = [parts[0], parts[1], parts[2]];
    }
  }

  const sourceUrl = cols[19] || undefined;
  const sha256 = cols[20] || undefined;

  return {
    id,
    title,
    catId,
    sub,
    source: src,
    license: lic,
    glbPath,
    thumbPath,
    enginePath,
    collisionPath,
    glbBytes: Number.isFinite(glbBytes) ? glbBytes : undefined,
    engineBytes: Number.isFinite(engineBytes) ? engineBytes : undefined,
    zipBytes: Number.isFinite(zipBytes) ? zipBytes : undefined,
    srcBytes: Number.isFinite(srcBytes) ? srcBytes : undefined,
    tris: Number.isFinite(tris) ? tris : undefined,
    dims,
    author,
    clips,
    sourceUrl,
    sha256,
    hasGlb: flags.includes('g'),
    animated: flags.includes('a'),
    rigged: flags.includes('r'),
    review: flags.includes('v'),
  };
}

function readTsvLineAt(tsv: string, offset: number): string {
  const end = tsv.indexOf('\n', offset);
  return end === -1 ? tsv.slice(offset) : tsv.slice(offset, end);
}

export async function findAssetById(
  env: PagesEnv,
  origin: string,
  meta: CatalogMeta,
  assetId: string
): Promise<RawAsset | null> {
  const cleanId = assetId.trim();
  if (!cleanId || cleanId.includes('\t') || cleanId.includes('\n')) return null;
  const { tsv } = await getSearchIndex(env, origin);
  const idx = tsv.indexOf(`\n${cleanId}\t`);
  if (idx === -1) return null;
  return parseTsvLine(readTsvLineAt(tsv, idx + 1), meta);
}

export async function findAssetsByIds(
  env: PagesEnv,
  origin: string,
  meta: CatalogMeta,
  ids: string[]
): Promise<RawAsset[]> {
  const { tsv } = await getSearchIndex(env, origin);
  const out: RawAsset[] = [];
  const seen = new Set<string>();
  for (const rawId of ids) {
    const cleanId = rawId.trim();
    if (!cleanId || seen.has(cleanId) || cleanId.includes('\t') || cleanId.includes('\n')) {
      continue;
    }
    seen.add(cleanId);
    const idx = tsv.indexOf(`\n${cleanId}\t`);
    if (idx !== -1) {
      out.push(parseTsvLine(readTsvLineAt(tsv, idx + 1), meta));
    }
    if (out.length >= 100) break;
  }
  return out;
}

function buildAttribution(
  asset: RawAsset,
  src: AssetSource,
  lic: LicenseId,
  srcMeta?: SourceMeta
): string {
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
  if (src === 'abo') {
    const brand = asset.author ? ` (${asset.author})` : '';
    return `"${asset.title}"${brand} from Amazon Berkeley Objects (https://amazon-berkeley-objects.s3.amazonaws.com/index.html), CC BY 4.0. Web GLB via codepawl/abo-glb.`;
  }
  if (src === 'gpoly') {
    const author = asset.author ? ` by ${asset.author}` : '';
    const url = asset.sourceUrl || 'https://polygone.art/';
    return `"${asset.title}"${author} from Google Poly Archive (${url}), CC BY 3.0. Web GLB via codepawl/google-poly-glb.`;
  }
  if (src === 'objaverse') {
    const author = asset.author ? ` by ${asset.author}` : '';
    const url = asset.sourceUrl || 'https://objaverse.allenai.org/';
    return `"${asset.title}"${author} via Objaverse Clean (${url}), ${lic}. Web GLB via codepawl/objaverse-clean-glb.`;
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
  const joined = cleanBase
    ? `${cleanBase}/${path.replace(/^\/+/, '')}`
    : `/${path.replace(/^\/+/, '')}`;
  return joined.startsWith('/') ? `${SITE_ORIGIN}${joined}` : joined;
}

export function enrichAsset(
  asset: RawAsset,
  meta: CatalogMeta,
  includeSnippets = false
): EnrichedAsset {
  const src: AssetSource = asset.source ?? sourceFromAssetId(asset.id, meta);
  const srcMeta = meta.sources.find((s) => s.id === src);
  const lic: LicenseId =
    asset.license ?? srcMeta?.license ?? (src === 'simready' ? 'CC-BY-4.0' : 'CC0-1.0');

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
    hasGlb: asset.hasGlb,
    author: asset.author ?? (src === 'simready' ? 'NVIDIA' : null),
    tris: asset.tris ?? null,
    dims: asset.dims ?? null,
    glbBytes: asset.glbBytes ?? asset.zipBytes ?? 0,
    engineBytes: asset.engineBytes ?? null,
    zipBytes: asset.zipBytes ?? null,
    srcBytes: asset.srcBytes ?? null,
    sha256: asset.sha256 ?? null,
    animated: Boolean(asset.animated),
    rigged: Boolean(asset.rigged),
    review: Boolean(asset.review),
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
  sub?: string;
  status?: StatusFilter;
  animated?: boolean;
  sort?: SortMode;
  limit?: number;
  offset?: number;
}

export function normalizeSource(raw?: string | null, meta?: CatalogMeta): AssetSource | null {
  if (!raw) return null;
  const v = raw.trim().toLowerCase();
  if (v === 'all') return null;
  const aliases: Record<string, string> = {
    'poly-haven': 'polyhaven',
    poly_haven: 'polyhaven',
    'google-scanned-objects': 'gso',
    'scanned-objects': 'gso',
    'nasa-3d': 'nasa',
    nasa3d: 'nasa',
    'amazon-abo': 'abo',
    amazon: 'abo',
    'google-poly': 'gpoly',
    poly: 'gpoly',
    'objaverse-clean': 'objaverse',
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

export function normalizeSort(raw?: string | null): SortMode {
  if (raw === 'name_asc' || raw === 'size_asc' || raw === 'size_desc') return raw;
  return 'featured';
}

export function normalizeStatus(raw?: string | null): StatusFilter {
  if (raw === 'glb' || raw === 'usd') return raw;
  return 'all';
}

interface TokenRule {
  token: string;
  srcSet: Set<string>;
  catSet: Set<string>;
  matchCc0: boolean;
  matchCcBy: boolean;
  matchAnim: boolean;
}

function buildTokenRules(tokens: string[], meta: CatalogMeta): TokenRule[] {
  const cc0Words = new Set(['cc0', 'public', 'domain', 'kamu', 'mali', 'pd']);
  const ccByWords = new Set(['cc-by', 'ccby', 'by', 'attribution']);
  const animWords = new Set(['animated', 'animasyon', 'animasyonlu', 'rigged']);

  return tokens.map((tok) => {
    const srcSet = new Set<string>();
    meta.sources.forEach((s, idx) => {
      const hay = foldSearch(`${s.id} ${s.shortName ?? ''} ${s.nameEn} ${s.nameTr}`);
      if (hay.includes(tok)) srcSet.add(`s${idx}`);
    });
    const catSet = new Set<string>();
    for (const c of meta.categories) {
      const hay = foldSearch(`${c.id} ${c.nameEn} ${c.nameTr}`);
      if (hay.includes(tok)) catSet.add(foldSearch(c.id));
    }
    return {
      token: tok,
      srcSet,
      catSet,
      matchCc0: cc0Words.has(tok),
      matchCcBy: ccByWords.has(tok) || (tok === 'cc' && true),
      matchAnim: animWords.has(tok),
    };
  });
}

function matchHayLine(
  line: string,
  srcTag: string,
  licTag: string,
  catTag: string,
  flagTag: string,
  subFold: string,
  tsv: string,
  tsvOffset: number,
  wantSrc: string | null,
  wantLic: string | null,
  wantCat: string | null,
  wantStatus: StatusFilter,
  wantAnim: boolean,
  tokenRules: TokenRule[]
): boolean {
  if (wantSrc && srcTag !== wantSrc) return false;
  if (wantLic && licTag !== wantLic) return false;
  if (wantCat && catTag !== wantCat) return false;
  if (wantAnim && flagTag !== 'g1a1') return false;
  if (wantStatus === 'glb' && flagTag[1] !== '1') return false;
  if (wantStatus === 'usd' && flagTag[1] !== '0') return false;

  if (subFold) {
    // Subcategory sits in TSV col 4
    const tsvLine = readTsvLineAt(tsv, tsvOffset);
    const p1 = tsvLine.indexOf('\t');
    const p2 = tsvLine.indexOf('\t', p1 + 1);
    const p3 = tsvLine.indexOf('\t', p2 + 1);
    const p4 = tsvLine.indexOf('\t', p3 + 1);
    const p5 = tsvLine.indexOf('\t', p4 + 1);
    const rawSub = p5 === -1 ? tsvLine.slice(p4 + 1) : tsvLine.slice(p4 + 1, p5);
    if (foldSearch(rawSub) !== subFold) return false;
  }

  for (let i = 0; i < tokenRules.length; i++) {
    const rule = tokenRules[i];
    if (line.includes(rule.token)) continue;
    if (rule.srcSet.has(srcTag)) continue;
    if (rule.catSet.has(catTag)) continue;
    if (rule.matchCc0 && licTag === 'l0') continue;
    if (rule.matchCcBy && licTag === 'l1') continue;
    if (rule.matchAnim && flagTag === 'g1a1') continue;
    return false;
  }
  return true;
}

function scanMatchingOffsets(
  hay: string,
  tsv: string,
  meta: CatalogMeta,
  params: SearchParams,
  collect: (tsvOffset: number, line: string, bytes: number) => void
): {
  total: number;
  srcFilter: AssetSource | null;
  licFilter: 'cc0' | 'cc-by' | null;
  category: string | null;
  sub: string | null;
  status: StatusFilter;
  animatedOnly: boolean;
  sort: SortMode;
  query: string;
} {
  const srcFilter = normalizeSource(params.source, meta);
  const licFilter = normalizeLicense(params.license);
  const category = params.category?.trim() || null;
  const sub = params.sub?.trim() || null;
  const status = normalizeStatus(params.status);
  const animatedOnly = Boolean(params.animated);
  const sort = normalizeSort(params.sort);
  const query = (params.q || '').trim();

  const srcIdx = srcFilter ? meta.sources.findIndex((s) => s.id === srcFilter) : -1;
  const wantSrc = srcIdx >= 0 ? `s${srcIdx}` : null;
  const wantLic = licFilter === 'cc0' ? 'l0' : licFilter === 'cc-by' ? 'l1' : null;
  const wantCat = category ? foldSearch(category) : null;
  const subFold = sub ? foldSearch(sub) : '';

  const tokens = query ? foldSearch(query).split(/\s+/).filter(Boolean) : [];
  const tokenRules = buildTokenRules(tokens, meta);

  // Pick fastest SIMD jump needle
  let anchor: string | null = null;
  let longestPure = '';
  for (const r of tokenRules) {
    const isPure =
      r.srcSet.size === 0 &&
      r.catSet.size === 0 &&
      !r.matchCc0 &&
      !r.matchCcBy &&
      !r.matchAnim;
    if (isPure && r.token.length > longestPure.length) {
      longestPure = r.token;
    }
  }
  if (longestPure) {
    anchor = longestPure;
  } else if (animatedOnly) {
    anchor = '\tg1a1\t';
  } else if (wantCat) {
    anchor = `\t${wantCat}\t`;
  } else if (wantSrc) {
    anchor = `\t${wantSrc}\t`;
  } else if (wantLic) {
    anchor = `\t${wantLic}\t`;
  } else if (status === 'usd') {
    anchor = '\tg0a0\t';
  }

  let total = 0;
  let pos = 1; // skip leading '\n'
  const hayLen = hay.length;

  while (pos < hayLen) {
    let lineStart: number;
    let lineEnd: number;
    if (anchor) {
      const hit = hay.indexOf(anchor, pos);
      if (hit === -1) break;
      lineStart = hay.lastIndexOf('\n', hit) + 1;
      lineEnd = hay.indexOf('\n', hit);
      if (lineEnd === -1) lineEnd = hayLen;
      pos = lineEnd + 1;
    } else {
      lineStart = pos;
      lineEnd = hay.indexOf('\n', pos);
      if (lineEnd === -1) lineEnd = hayLen;
      if (lineEnd <= lineStart) {
        pos = lineEnd + 1;
        continue;
      }
      pos = lineEnd + 1;
    }

    const line = hay.slice(lineStart, lineEnd);
    const p1 = line.indexOf('\t');
    const p2 = line.indexOf('\t', p1 + 1);
    const p3 = line.indexOf('\t', p2 + 1);
    const p4 = line.indexOf('\t', p3 + 1);
    const p5 = line.indexOf('\t', p4 + 1);
    const p6 = line.indexOf('\t', p5 + 1);
    if (p6 === -1) continue;

    const tsvOffset = Number(line.slice(0, p1));
    const srcTag = line.slice(p1 + 1, p2);
    const licTag = line.slice(p2 + 1, p3);
    const catTag = line.slice(p3 + 1, p4);
    const flagTag = line.slice(p4 + 1, p5);

    if (
      !matchHayLine(
        line,
        srcTag,
        licTag,
        catTag,
        flagTag,
        subFold,
        tsv,
        tsvOffset,
        wantSrc,
        wantLic,
        wantCat,
        status,
        animatedOnly,
        tokenRules
      )
    ) {
      continue;
    }

    const bytes = Number(line.slice(p5 + 1, p6)) || 0;
    collect(tsvOffset, line, bytes);
    total += 1;
  }

  return {
    total,
    srcFilter,
    licFilter,
    category,
    sub,
    status,
    animatedOnly,
    sort,
    query,
  };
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
    sub: string | null;
    status: StatusFilter;
    animated: boolean;
    sort: SortMode;
  };
  items: EnrichedAsset[];
}> {
  const [meta, index] = await Promise.all([
    getMeta(env, origin),
    getSearchIndex(env, origin),
  ]);
  const { hay, tsv } = index;

  const limit = Math.max(1, Math.min(100, Math.floor(params.limit ?? 20)));
  const offset = Math.max(0, Math.floor(params.offset ?? 0));

  const srcFilter = normalizeSource(params.source, meta);
  const licFilter = normalizeLicense(params.license);
  const category = params.category?.trim() || null;
  const sub = params.sub?.trim() || null;
  const status = normalizeStatus(params.status);
  const animatedOnly = Boolean(params.animated);
  const sort = normalizeSort(params.sort);
  const query = (params.q || '').trim();

  // Ultra-fast O(offset+limit) path for unfiltered Featured browse
  if (
    sort === 'featured' &&
    !srcFilter &&
    !licFilter &&
    !category &&
    !sub &&
    status === 'all' &&
    !animatedOnly &&
    !query
  ) {
    const pickedOffsets: number[] = [];
    let pos = 1;
    let seen = 0;
    const endTarget = offset + limit;
    while (pos < hay.length && seen < endTarget) {
      const nl = hay.indexOf('\n', pos);
      const lineEnd = nl === -1 ? hay.length : nl;
      if (lineEnd > pos) {
        if (seen >= offset) {
          const tab = hay.indexOf('\t', pos);
          if (tab !== -1 && tab < lineEnd) {
            pickedOffsets.push(Number(hay.slice(pos, tab)));
          }
        }
        seen += 1;
      }
      if (nl === -1) break;
      pos = nl + 1;
    }
    const items = pickedOffsets.map((off) =>
      enrichAsset(parseTsvLine(readTsvLineAt(tsv, off), meta), meta, false)
    );
    return {
      total: meta.totals.assets,
      limit,
      offset,
      query,
      filters: {
        source: 'all',
        license: 'all',
        category: null,
        sub: null,
        status: 'all',
        animated: false,
        sort: 'featured',
      },
      items,
    };
  }

  let selectedOffsets: number[] = [];
  let total = 0;

  if (sort === 'featured') {
    const endTarget = offset + limit;
    let matchIdx = 0;
    const scanRes = scanMatchingOffsets(hay, tsv, meta, params, (tsvOff) => {
      if (matchIdx >= offset && matchIdx < endTarget) {
        selectedOffsets.push(tsvOff);
      }
      matchIdx += 1;
    });
    total = scanRes.total;
  } else {
    const sortable: Array<{ off: number; keyStr: string; bytes: number }> = [];
    const scanRes = scanMatchingOffsets(hay, tsv, meta, params, (tsvOff, line, bytes) => {
      let keyStr = '';
      if (sort === 'name_asc') {
        const p1 = line.indexOf('\t');
        const p2 = line.indexOf('\t', p1 + 1);
        const p3 = line.indexOf('\t', p2 + 1);
        const p4 = line.indexOf('\t', p3 + 1);
        const p5 = line.indexOf('\t', p4 + 1);
        const p6 = line.indexOf('\t', p5 + 1);
        const p7 = line.indexOf('\t', p6 + 1);
        keyStr = p7 === -1 ? line.slice(p6 + 1) : line.slice(p6 + 1, p7);
      }
      sortable.push({ off: tsvOff, keyStr, bytes });
    });
    total = scanRes.total;
    if (sort === 'name_asc') {
      sortable.sort((a, b) => (a.keyStr < b.keyStr ? -1 : a.keyStr > b.keyStr ? 1 : 0));
    } else if (sort === 'size_asc') {
      sortable.sort((a, b) => a.bytes - b.bytes);
    } else {
      sortable.sort((a, b) => b.bytes - a.bytes);
    }
    selectedOffsets = sortable.slice(offset, offset + limit).map((x) => x.off);
  }

  const items = selectedOffsets.map((off) =>
    enrichAsset(parseTsvLine(readTsvLineAt(tsv, off), meta), meta, false)
  );

  return {
    total,
    limit,
    offset,
    query,
    filters: {
      source: srcFilter ?? 'all',
      license: licFilter ?? 'all',
      category,
      sub,
      status,
      animated: animatedOnly,
      sort,
    },
    items,
  };
}

export async function pickRandomAsset(
  env: PagesEnv,
  origin: string,
  params: SearchParams & { excludeId?: string }
): Promise<EnrichedAsset | null> {
  const [meta, index] = await Promise.all([
    getMeta(env, origin),
    getSearchIndex(env, origin),
  ]);
  const { hay, tsv } = index;
  const excludeId = params.excludeId?.trim() || '';

  const candidates: number[] = [];
  scanMatchingOffsets(
    hay,
    tsv,
    meta,
    { ...params, status: 'glb', sort: 'featured' },
    (tsvOff) => {
      candidates.push(tsvOff);
    }
  );

  if (candidates.length === 0) return null;

  let pickOff = candidates[Math.floor(Math.random() * candidates.length)];
  if (excludeId && candidates.length > 1) {
    const first = readTsvLineAt(tsv, pickOff);
    if (first.startsWith(`${excludeId}\t`)) {
      pickOff = candidates[(candidates.indexOf(pickOff) + 1) % candidates.length];
    }
  }
  const raw = parseTsvLine(readTsvLineAt(tsv, pickOff), meta);
  return enrichAsset(raw, meta, true);
}
