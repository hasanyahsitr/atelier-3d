import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AssetSource,
  CatalogAsset,
  CatalogMeta,
  Density,
  Lang,
  LicenseFilter,
  LicenseId,
  SortMode,
  SourceFilter,
  StatusFilter,
  Theme,
  ViewMode,
} from '../types/catalog';
import { setCatalogEndpoints, setCatalogSources } from '../utils/media';
import { runViewTransition } from '../utils/topLayer';

const STORAGE_COLLECTION_KEY = 'simready_collection_v1';
const STORAGE_LANG_KEY = 'atelier_lang_v4';
const STORAGE_THEME_KEY = 'atelier_theme_v4';
const STORAGE_DENSITY_KEY = 'atelier_density_v4';
const STORAGE_VIEW_KEY = 'atelier_view_v4';
const CATALOG_VERSION = 'v9-federated';
const PROD_ORIGIN = 'https://atelier.hasanyahsi.com';
export const PAGE_SIZE = 60;

interface ApiAssetPayload {
  id: string;
  title: string;
  source: AssetSource;
  license: LicenseId;
  catId: string;
  sub: string;
  hasGlb?: boolean;
  author?: string | null;
  tris?: number | null;
  dims?: [number, number, number] | null;
  glbBytes?: number;
  engineBytes?: number | null;
  zipBytes?: number | null;
  srcBytes?: number | null;
  sha256?: string | null;
  animated?: boolean;
  rigged?: boolean;
  review?: boolean;
  clips?: string[];
  glbUrl?: string | null;
  thumbUrl?: string | null;
  engineGlbUrl?: string | null;
  collisionGlbUrl?: string | null;
  sourceUrl?: string | null;
}

interface ApiSearchPayload {
  total: number;
  limit: number;
  offset: number;
  items: ApiAssetPayload[];
}

function rewriteApiOrigin(url: string | null | undefined): string | undefined {
  if (!url) return undefined;
  if (
    typeof window !== 'undefined' &&
    window.location.origin !== PROD_ORIGIN &&
    url.startsWith(`${PROD_ORIGIN}/api/`)
  ) {
    return url.slice(PROD_ORIGIN.length);
  }
  return url;
}

function apiItemToCatalogAsset(item: ApiAssetPayload): CatalogAsset {
  return {
    id: item.id,
    title: item.title,
    catId: item.catId,
    sub: item.sub,
    source: item.source,
    license: item.license,
    glbPath: rewriteApiOrigin(item.glbUrl),
    thumbPath: rewriteApiOrigin(item.thumbUrl),
    enginePath: item.engineGlbUrl ?? undefined,
    collisionPath: item.collisionGlbUrl ?? undefined,
    dims: item.dims ?? undefined,
    glbBytes: item.glbBytes || undefined,
    engineBytes: item.engineBytes ?? undefined,
    zipBytes: item.zipBytes ?? undefined,
    srcBytes: item.srcBytes ?? undefined,
    sha256: item.sha256 ?? undefined,
    sourceUrl: item.sourceUrl ?? undefined,
    author: item.author ?? undefined,
    tris: item.tris ?? undefined,
    animated: Boolean(item.animated),
    rigged: Boolean(item.rigged),
    review: Boolean(item.review),
    clips: item.clips && item.clips.length > 0 ? item.clips : undefined,
    hasGlb: item.hasGlb !== undefined ? item.hasGlb : Boolean(item.glbUrl),
  };
}

function readUrlLang(): Lang | null {
  const sp = new URLSearchParams(window.location.search);
  const raw = sp.get('lang');
  if (raw === 'tr' || raw === 'en') return raw;
  return null;
}

function readInitialLang(): Lang {
  const urlLang = readUrlLang();
  if (urlLang) return urlLang;
  try {
    const saved = window.localStorage.getItem(STORAGE_LANG_KEY);
    if (saved === 'en' || saved === 'tr') return saved;
  } catch {
    // ignore storage errors
  }
  if (typeof navigator !== 'undefined' && navigator.language) {
    return navigator.language.toLowerCase().startsWith('tr') ? 'tr' : 'en';
  }
  return 'tr';
}

function readInitialTheme(): Theme {
  try {
    const saved = window.localStorage.getItem(STORAGE_THEME_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // ignore
  }
  return 'light';
}

function readInitialDensity(): Density {
  try {
    const saved = window.localStorage.getItem(STORAGE_DENSITY_KEY);
    if (saved === 'comfortable' || saved === 'compact') return saved;
  } catch {
    // ignore
  }
  return 'comfortable';
}

function readInitialViewMode(): ViewMode {
  try {
    const saved = window.localStorage.getItem(STORAGE_VIEW_KEY);
    if (saved === 'grid' || saved === 'list') return saved;
  } catch {
    // ignore
  }
  return 'grid';
}

function readInitialCollection(): string[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_COLLECTION_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function readUrlParams() {
  const sp = new URLSearchParams(window.location.search);
  const statusRaw = sp.get('status');
  const status: StatusFilter =
    statusRaw === 'glb' || statusRaw === 'usd' ? statusRaw : 'all';
  const sourceRaw = sp.get('source');
  const source: SourceFilter = sourceRaw ? sourceRaw.trim().toLowerCase() : 'all';
  const licRaw = sp.get('license');
  const license: LicenseFilter =
    licRaw === 'cc0' || licRaw === 'cc-by' ? licRaw : 'all';
  const animatedOnly = sp.get('animated') === '1';
  const sortRaw = sp.get('sort');
  const sort: SortMode =
    sortRaw === 'name_asc' || sortRaw === 'size_asc' || sortRaw === 'size_desc'
      ? sortRaw
      : 'featured';
  const pageRaw = Number(sp.get('page') || '1');
  const page = Number.isFinite(pageRaw) && pageRaw >= 1 ? Math.floor(pageRaw) : 1;
  return {
    query: sp.get('q') || '',
    catId: sp.get('cat') || '',
    sub: sp.get('sub') || '',
    source,
    license,
    animatedOnly,
    status,
    sort,
    page,
    assetId: sp.get('asset') || null,
    explicitLang: readUrlLang() !== null,
  };
}

export function useCatalog() {
  const initial = useMemo(() => readUrlParams(), []);

  const [meta, setMeta] = useState<CatalogMeta | null>(null);
  const [pageAssets, setPageAssets] = useState<CatalogAsset[]>([]);
  const [filteredCount, setFilteredCount] = useState<number>(0);
  const [initialLoading, setInitialLoading] = useState(true);
  const [isFetching, setIsFetching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const assetCacheRef = useRef<Map<string, CatalogAsset>>(new Map());
  const [cacheVersion, setCacheVersion] = useState(0);

  const [lang, setLangState] = useState<Lang>(() => readInitialLang());
  const [syncLangInUrl, setSyncLangInUrl] = useState<boolean>(initial.explicitLang);
  const [theme, setThemeState] = useState<Theme>(() => readInitialTheme());
  const [density, setDensityState] = useState<Density>(() => readInitialDensity());
  const [viewMode, setViewModeState] = useState<ViewMode>(() => readInitialViewMode());
  const [queryInput, setQueryInput] = useState(initial.query);
  const [debouncedQuery, setDebouncedQuery] = useState(initial.query);
  const [source, setSourceState] = useState<SourceFilter>(initial.source);
  const [license, setLicenseState] = useState<LicenseFilter>(initial.license);
  const [animatedOnly, setAnimatedOnlyState] = useState<boolean>(initial.animatedOnly);
  const [catId, setCatIdState] = useState(initial.catId);
  const [sub, setSubState] = useState(initial.sub);
  const [status, setStatusState] = useState<StatusFilter>(initial.status);
  const [sort, setSortState] = useState<SortMode>(initial.sort);
  const [page, setPageState] = useState(initial.page);
  const [activeAssetId, setActiveAssetId] = useState<string | null>(initial.assetId);
  const [collectionIds, setCollectionIds] = useState<string[]>(() => readInitialCollection());

  const cacheAssets = useCallback((list: CatalogAsset[]) => {
    if (list.length === 0) return;
    let changed = false;
    for (const item of list) {
      if (!assetCacheRef.current.has(item.id)) {
        changed = true;
      }
      assetCacheRef.current.set(item.id, item);
    }
    if (changed) {
      setCacheVersion((v) => v + 1);
    }
  }, []);

  // 1. Load compact meta.json once (~100 KB; zero multi-MB catalog shard downloads)
  const loadMeta = useCallback(async () => {
    try {
      const metaRes = await fetch(`/data/meta.json?v=${CATALOG_VERSION}`);
      if (!metaRes.ok) {
        throw new Error(`HTTP ${metaRes.status} (meta.json)`);
      }
      const metaJson = (await metaRes.json()) as CatalogMeta;
      if (metaJson.endpoints) {
        setCatalogEndpoints(metaJson.endpoints);
      }
      if (metaJson.sources && metaJson.sources.length > 0) {
        setCatalogSources(metaJson.sources);
      }
      setMeta(metaJson);
      setFilteredCount((prev) => (prev > 0 ? prev : metaJson.totals.assets));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
      setInitialLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMeta();
  }, [loadMeta, reloadTick]);

  // 2. Server-paginated edge search query (returns <= 60 items, ~25 KB!)
  useEffect(() => {
    const ctrl = new AbortController();
    const sp = new URLSearchParams();
    sp.set('limit', String(PAGE_SIZE));
    sp.set('offset', String((page - 1) * PAGE_SIZE));
    sp.set('sort', sort);
    if (debouncedQuery.trim()) sp.set('q', debouncedQuery.trim());
    if (source !== 'all') sp.set('source', source);
    if (license !== 'all') sp.set('license', license);
    if (animatedOnly) sp.set('animated', '1');
    if (catId) sp.set('category', catId);
    if (sub) sp.set('sub', sub);
    if (status !== 'all') sp.set('status', status);

    setIsFetching(true);
    setError(null);

    fetch(`/api/search?${sp.toString()}`, { signal: ctrl.signal })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status} (/api/search)`);
        return res.json() as Promise<ApiSearchPayload>;
      })
      .then((data) => {
        const mapped = (data.items ?? []).map(apiItemToCatalogAsset);
        cacheAssets(mapped);
        setPageAssets(mapped);
        setFilteredCount(data.total ?? 0);
        setInitialLoading(false);
        setIsFetching(false);
      })
      .catch((err) => {
        if (ctrl.signal.aborted) return;
        setError(err instanceof Error ? err.message : 'Search failed');
        setInitialLoading(false);
        setIsFetching(false);
      });

    return () => ctrl.abort();
  }, [debouncedQuery, source, license, animatedOnly, catId, sub, status, sort, page, reloadTick, cacheAssets]);

  const reload = useCallback(() => {
    setInitialLoading(true);
    setError(null);
    setReloadTick((v) => v + 1);
  }, []);

  // 3. Hydrate activeAsset when opened via ?asset=<id> deep link not on the current page
  useEffect(() => {
    if (!activeAssetId || assetCacheRef.current.has(activeAssetId)) return;
    const ctrl = new AbortController();
    fetch(`/api/assets/${encodeURIComponent(activeAssetId)}`, { signal: ctrl.signal })
      .then((res) => (res.ok ? (res.json() as Promise<ApiAssetPayload>) : null))
      .then((data) => {
        if (data && data.id) {
          cacheAssets([apiItemToCatalogAsset(data)]);
        }
      })
      .catch(() => {
        // ignore aborted or missing deep-link id
      });
    return () => ctrl.abort();
  }, [activeAssetId, cacheAssets]);

  // 4. Hydrate saved Collection IDs via batch GET /api/assets?ids=...
  useEffect(() => {
    if (collectionIds.length === 0) return;
    const missing = collectionIds.filter((id) => !assetCacheRef.current.has(id)).slice(0, 100);
    if (missing.length === 0) return;
    const ctrl = new AbortController();
    fetch(`/api/assets?ids=${encodeURIComponent(missing.join(','))}`, { signal: ctrl.signal })
      .then((res) => (res.ok ? (res.json() as Promise<{ items: ApiAssetPayload[] }>) : null))
      .then((data) => {
        if (data && Array.isArray(data.items) && data.items.length > 0) {
          cacheAssets(data.items.map(apiItemToCatalogAsset));
        }
      })
      .catch(() => {
        // ignore collection hydration errors
      });
    return () => ctrl.abort();
  }, [collectionIds, cacheAssets]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      setDebouncedQuery(queryInput);
    }, 180);
    return () => window.clearTimeout(id);
  }, [queryInput]);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', theme === 'light' ? '#FFFFFF' : '#141518');
    }
  }, [theme]);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    setSyncLangInUrl(true);
    try {
      window.localStorage.setItem(STORAGE_LANG_KEY, next);
    } catch {
      // ignore
    }
  }, []);

  const toggleTheme = useCallback(() => {
    const apply = () => {
      setThemeState((prev) => {
        const next: Theme = prev === 'light' ? 'dark' : 'light';
        document.documentElement.dataset.theme = next;
        try {
          window.localStorage.setItem(STORAGE_THEME_KEY, next);
        } catch {
          // ignore
        }
        return next;
      });
    };
    runViewTransition(apply);
  }, []);

  const setDensity = useCallback((next: Density) => {
    setDensityState(next);
    try {
      window.localStorage.setItem(STORAGE_DENSITY_KEY, next);
    } catch {
      // ignore
    }
  }, []);

  const setViewMode = useCallback((next: ViewMode) => {
    setViewModeState(next);
    try {
      window.localStorage.setItem(STORAGE_VIEW_KEY, next);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_COLLECTION_KEY, JSON.stringify(collectionIds));
    } catch {
      // ignore
    }
  }, [collectionIds]);

  useEffect(() => {
    const sp = new URLSearchParams();
    if (syncLangInUrl) sp.set('lang', lang);
    if (source !== 'all') sp.set('source', source);
    if (license !== 'all') sp.set('license', license);
    if (animatedOnly) sp.set('animated', '1');
    if (debouncedQuery.trim()) sp.set('q', debouncedQuery.trim());
    if (catId) sp.set('cat', catId);
    if (sub) sp.set('sub', sub);
    if (status !== 'all') sp.set('status', status);
    if (sort !== 'featured') sp.set('sort', sort);
    if (page > 1) sp.set('page', String(page));
    if (activeAssetId) sp.set('asset', activeAssetId);
    const qs = sp.toString();
    const nextUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
    if (nextUrl !== `${window.location.pathname}${window.location.search}`) {
      window.history.replaceState(null, '', nextUrl);
    }
  }, [
    syncLangInUrl,
    lang,
    source,
    license,
    animatedOnly,
    debouncedQuery,
    catId,
    sub,
    status,
    sort,
    page,
    activeAssetId,
  ]);

  const categoryMap = useMemo(() => {
    const map = new Map<string, CatalogMeta['categories'][number]>();
    if (meta) {
      for (const c of meta.categories) map.set(c.id, c);
    }
    return map;
  }, [meta]);

  const hasActiveFilters = Boolean(
    debouncedQuery.trim() ||
      source !== 'all' ||
      license !== 'all' ||
      animatedOnly ||
      catId ||
      sub ||
      status !== 'all' ||
      sort !== 'featured'
  );

  const quickSearch = useCallback(
    async (rawQuery: string, limit = 16, signal?: AbortSignal): Promise<CatalogAsset[]> => {
      const q = rawQuery.trim();
      if (!q && !hasActiveFilters && page === 1 && pageAssets.length > 0) {
        return pageAssets.slice(0, limit);
      }
      const sp = new URLSearchParams();
      sp.set('limit', String(limit));
      sp.set('offset', '0');
      if (q) sp.set('q', q);
      const res = await fetch(`/api/search?${sp.toString()}`, { signal });
      if (!res.ok) return [];
      const data = (await res.json()) as ApiSearchPayload;
      const mapped = (data.items ?? []).map(apiItemToCatalogAsset);
      cacheAssets(mapped);
      return mapped;
    },
    [hasActiveFilters, page, pageAssets, cacheAssets]
  );

  const totalPages = Math.max(1, Math.ceil(filteredCount / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);

  useEffect(() => {
    if (!initialLoading && !isFetching && filteredCount > 0 && page > totalPages) {
      setPageState(totalPages);
    }
  }, [initialLoading, isFetching, filteredCount, page, totalPages]);

  const activeAsset = useMemo(() => {
    void cacheVersion;
    if (!activeAssetId) return null;
    return assetCacheRef.current.get(activeAssetId) ?? null;
  }, [activeAssetId, cacheVersion]);

  const selectedAsset = activeAsset ?? pageAssets[0] ?? null;

  const selectedPageIndex = useMemo(() => {
    if (!selectedAsset) return -1;
    return pageAssets.findIndex((a) => a.id === selectedAsset.id);
  }, [pageAssets, selectedAsset]);

  const hasPrevAsset = selectedPageIndex > 0;
  const hasNextAsset = selectedPageIndex !== -1 && selectedPageIndex < pageAssets.length - 1;

  const selectRelativeAsset = useCallback(
    (delta: number) => {
      if (pageAssets.length === 0) return;
      const currentId = activeAssetId ?? pageAssets[0]?.id;
      const idx = pageAssets.findIndex((a) => a.id === currentId);
      const safeIdx = idx === -1 ? 0 : idx;
      const nextIdx = Math.max(0, Math.min(pageAssets.length - 1, safeIdx + delta));
      const nextAsset = pageAssets[nextIdx];
      if (nextAsset) {
        setActiveAssetId(nextAsset.id);
      }
    },
    [pageAssets, activeAssetId]
  );

  const pickRandomGlbAsset = useCallback(async (): Promise<CatalogAsset | null> => {
    const sp = new URLSearchParams();
    if (debouncedQuery.trim()) sp.set('q', debouncedQuery.trim());
    if (source !== 'all') sp.set('source', source);
    if (license !== 'all') sp.set('license', license);
    if (animatedOnly) sp.set('animated', '1');
    if (catId) sp.set('category', catId);
    if (sub) sp.set('sub', sub);
    if (activeAssetId) sp.set('exclude', activeAssetId);

    try {
      const res = await fetch(`/api/random?${sp.toString()}`);
      if (!res.ok) return null;
      const data = (await res.json()) as ApiAssetPayload;
      if (!data?.id) return null;
      const mapped = apiItemToCatalogAsset(data);
      cacheAssets([mapped]);
      setActiveAssetId(mapped.id);
      return mapped;
    } catch {
      return null;
    }
  }, [debouncedQuery, source, license, animatedOnly, catId, sub, activeAssetId, cacheAssets]);

  const collectionSet = useMemo(() => new Set(collectionIds), [collectionIds]);

  const collectionAssets = useMemo(() => {
    void cacheVersion;
    return collectionIds
      .map((id) => assetCacheRef.current.get(id))
      .filter((x): x is CatalogAsset => Boolean(x));
  }, [collectionIds, cacheVersion]);

  const setSource = useCallback((next: SourceFilter) => {
    setSourceState(next);
    setCatIdState('');
    setSubState('');
    setPageState(1);
  }, []);

  const setLicense = useCallback((next: LicenseFilter) => {
    setLicenseState(next);
    setPageState(1);
  }, []);

  const setAnimatedOnly = useCallback((next: boolean) => {
    setAnimatedOnlyState(next);
    setPageState(1);
  }, []);

  const setCatId = useCallback((next: string) => {
    setCatIdState(next);
    setSubState('');
    setPageState(1);
  }, []);

  const setSub = useCallback((next: string) => {
    setSubState(next);
    setPageState(1);
  }, []);

  const setStatus = useCallback((next: StatusFilter) => {
    setStatusState(next);
    setPageState(1);
  }, []);

  const setSort = useCallback((next: SortMode) => {
    setSortState(next);
    setPageState(1);
  }, []);

  const setSearch = useCallback((next: string) => {
    setQueryInput(next);
    setPageState(1);
  }, []);

  const resetFilters = useCallback(() => {
    setQueryInput('');
    setDebouncedQuery('');
    setSourceState('all');
    setLicenseState('all');
    setAnimatedOnlyState(false);
    setCatIdState('');
    setSubState('');
    setStatusState('all');
    setSortState('featured');
    setPageState(1);
  }, []);

  const toggleCollection = useCallback((id: string) => {
    setCollectionIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [id, ...prev]
    );
  }, []);

  const clearCollection = useCallback(() => {
    setCollectionIds([]);
  }, []);

  return {
    meta,
    categoryMap,
    loading: initialLoading,
    isFetching,
    error,
    reload,
    lang,
    setLang,
    theme,
    toggleTheme,
    density,
    setDensity,
    viewMode,
    setViewMode,
    queryInput,
    debouncedQuery,
    setSearch,
    source,
    setSource,
    license,
    setLicense,
    animatedOnly,
    setAnimatedOnly,
    catId,
    setCatId,
    sub,
    setSub,
    status,
    setStatus,
    sort,
    setSort,
    page: safePage,
    setPage: setPageState,
    totalPages,
    filteredCount,
    pageAssets,
    hasActiveFilters,
    resetFilters,
    activeAssetId,
    activeAsset,
    selectedAsset,
    setActiveAssetId,
    selectRelativeAsset,
    hasPrevAsset,
    hasNextAsset,
    pickRandomGlbAsset,
    quickSearch,
    collectionSet,
    collectionIds,
    collectionAssets,
    toggleCollection,
    clearCollection,
  };
}
