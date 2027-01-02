import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  AssetSource,
  CatalogAsset,
  CatalogMeta,
  Density,
  Lang,
  LicenseFilter,
  SortMode,
  SourceFilter,
  StatusFilter,
  Theme,
  ViewMode,
} from '../types/catalog';
import {
  getAssetLicense,
  getAssetPrimaryBytes,
  getAssetSource,
  setCatalogEndpoints,
  setCatalogSources,
} from '../utils/media';
import { runViewTransition } from '../utils/topLayer';

const STORAGE_COLLECTION_KEY = 'simready_collection_v1';
const STORAGE_LANG_KEY = 'atelier_lang_v4';
const STORAGE_THEME_KEY = 'atelier_theme_v4';
const STORAGE_DENSITY_KEY = 'atelier_density_v4';
const STORAGE_VIEW_KEY = 'atelier_view_v4';
const CATALOG_VERSION = 'v7-multi';
export const PAGE_SIZE = 60;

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
  const source: SourceFilter =
    sourceRaw === 'simready' ||
    sourceRaw === 'kenney' ||
    sourceRaw === 'smithsonian' ||
    sourceRaw === 'quaternius'
      ? sourceRaw
      : 'all';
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

function interleaveAssets(lists: CatalogAsset[][], heroIds: string[]): CatalogAsset[] {
  const byId = new Map<string, CatalogAsset>();
  for (const list of lists) {
    for (const item of list) byId.set(item.id, item);
  }
  const used = new Set<string>();
  const out: CatalogAsset[] = [];
  for (const hid of heroIds) {
    const hero = byId.get(hid);
    if (hero && !used.has(hid)) {
      out.push(hero);
      used.add(hid);
    }
  }
  const queues = lists.map((list) => list.filter((a) => !used.has(a.id)));
  const maxLen = Math.max(0, ...queues.map((q) => q.length));
  for (let i = 0; i < maxLen; i += 1) {
    for (const q of queues) {
      if (i < q.length) out.push(q[i]);
    }
  }
  return out;
}

export function useCatalog() {
  const initial = useMemo(() => readUrlParams(), []);

  const [meta, setMeta] = useState<CatalogMeta | null>(null);
  const [assets, setAssets] = useState<CatalogAsset[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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
  const [deepLinkJumped, setDeepLinkJumped] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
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

      const sourceDefs =
        metaJson.sources && metaJson.sources.length > 0
          ? metaJson.sources
          : [{ id: 'simready' as AssetSource, catalogFile: '/data/catalog.v1.json', license: 'CC-BY-4.0' as const }];

      const shardLists = await Promise.all(
        sourceDefs.map(async (s) => {
          const res = await fetch(`${s.catalogFile}?v=${CATALOG_VERSION}`);
          if (!res.ok) {
            throw new Error(`HTTP ${res.status} (${s.catalogFile})`);
          }
          const rows = (await res.json()) as CatalogAsset[];
          return rows.map((row) => ({
            ...row,
            source: row.source ?? s.id,
            license: row.license ?? s.license,
          }));
        })
      );

      // Reorder shard order for balanced 4-source interleaving
      const bySrc = new Map<AssetSource, CatalogAsset[]>();
      sourceDefs.forEach((s, idx) => bySrc.set(s.id, shardLists[idx]));
      const orderedLists: CatalogAsset[][] = [];
      for (const sid of ['simready', 'quaternius', 'smithsonian', 'kenney'] as AssetSource[]) {
        const list = bySrc.get(sid);
        if (list && list.length > 0) orderedLists.push(list);
      }

      setMeta(metaJson);
      setAssets(interleaveAssets(orderedLists, metaJson.heroIds ?? []));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      setDebouncedQuery(queryInput);
    }, 120);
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
  }, [syncLangInUrl, lang, source, license, animatedOnly, debouncedQuery, catId, sub, status, sort, page, activeAssetId]);

  const categoryMap = useMemo(() => {
    const map = new Map<string, CatalogMeta['categories'][number]>();
    if (meta) {
      for (const c of meta.categories) map.set(c.id, c);
    }
    return map;
  }, [meta]);

  const assetById = useMemo(() => {
    const map = new Map<string, CatalogAsset>();
    for (const a of assets) map.set(a.id, a);
    return map;
  }, [assets]);

  const searchIndex = useMemo(() => {
    const locale = lang === 'tr' ? 'tr' : 'en';
    return assets.map((item) => {
      const cat = categoryMap.get(item.catId);
      const src = getAssetSource(item);
      const lic = getAssetLicense(item);
      const licWords = lic === 'CC0-1.0' ? 'cc0 public domain kamu mali' : 'cc-by cc by 4.0 nvidia';
      const animWords = item.animated
        ? `animated rigged animasyon ${item.clips ? item.clips.join(' ') : ''}`
        : item.rigged
          ? 'rigged'
          : '';
      return {
        item,
        src,
        lic,
        hay: `${item.id} ${item.title} ${item.sub} ${item.author ?? ''} ${src} ${licWords} ${animWords} ${cat?.nameTr ?? ''} ${cat?.nameEn ?? ''}`.toLocaleLowerCase(
          locale
        ),
      };
    });
  }, [assets, categoryMap, lang]);

  const quickSearch = useCallback(
    (rawQuery: string, limit = 16): CatalogAsset[] => {
      const q = rawQuery.trim().toLocaleLowerCase(lang === 'tr' ? 'tr' : 'en');
      if (!q) {
        const featured: CatalogAsset[] = [];
        for (let i = 0; i < assets.length && featured.length < limit; i += 1) {
          if (assets[i].hasGlb) featured.push(assets[i]);
        }
        return featured;
      }
      const qTokens = q.split(/\s+/).filter(Boolean);
      const out: CatalogAsset[] = [];
      for (let i = 0; i < searchIndex.length && out.length < limit; i += 1) {
        const { item, hay } = searchIndex[i];
        let matched = true;
        for (let j = 0; j < qTokens.length; j += 1) {
          if (!hay.includes(qTokens[j])) {
            matched = false;
            break;
          }
        }
        if (matched) out.push(item);
      }
      return out;
    },
    [assets, searchIndex, lang]
  );

  const filteredAssets = useMemo(() => {
    const q = debouncedQuery.trim().toLocaleLowerCase(lang === 'tr' ? 'tr' : 'en');
    const qTokens = q ? q.split(/\s+/).filter(Boolean) : [];

    const out: CatalogAsset[] = [];
    for (let i = 0; i < searchIndex.length; i += 1) {
      const { item, src, lic, hay } = searchIndex[i];
      if (source !== 'all' && src !== source) continue;
      if (license === 'cc0' && lic !== 'CC0-1.0') continue;
      if (license === 'cc-by' && lic !== 'CC-BY-4.0') continue;
      if (animatedOnly && !item.animated) continue;
      if (catId && item.catId !== catId) continue;
      if (sub && item.sub !== sub) continue;
      if (status === 'glb' && !item.hasGlb) continue;
      if (status === 'usd' && item.hasGlb) continue;
      if (qTokens.length > 0) {
        let matched = true;
        for (let j = 0; j < qTokens.length; j += 1) {
          if (!hay.includes(qTokens[j])) {
            matched = false;
            break;
          }
        }
        if (!matched) continue;
      }
      out.push(item);
    }

    if (sort === 'name_asc') {
      out.sort((a, b) => a.title.localeCompare(b.title));
    } else if (sort === 'size_asc') {
      out.sort((a, b) => getAssetPrimaryBytes(a) - getAssetPrimaryBytes(b));
    } else if (sort === 'size_desc') {
      out.sort((a, b) => getAssetPrimaryBytes(b) - getAssetPrimaryBytes(a));
    }

    return out;
  }, [searchIndex, source, license, animatedOnly, debouncedQuery, catId, sub, status, sort, lang]);

  // Jump straight to the page containing a deep-linked ?asset=<id> once loaded
  useEffect(() => {
    if (deepLinkJumped || loading || !initial.assetId || filteredAssets.length === 0) return;
    const idx = filteredAssets.findIndex((a) => a.id === initial.assetId);
    if (idx !== -1) {
      const targetPage = Math.floor(idx / PAGE_SIZE) + 1;
      setPageState(targetPage);
    }
    setDeepLinkJumped(true);
  }, [deepLinkJumped, loading, initial.assetId, filteredAssets]);

  const totalPages = Math.max(1, Math.ceil(filteredAssets.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);

  useEffect(() => {
    if (page !== safePage) setPageState(safePage);
  }, [page, safePage]);

  const pageAssets = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredAssets.slice(start, start + PAGE_SIZE);
  }, [filteredAssets, safePage]);

  const activeAsset = activeAssetId ? assetById.get(activeAssetId) ?? null : null;

  const selectedAsset = useMemo(() => {
    if (activeAsset) return activeAsset;
    return pageAssets[0] ?? null;
  }, [activeAsset, pageAssets]);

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

  const pickRandomGlbAsset = useCallback((): CatalogAsset | null => {
    const filteredGlb = filteredAssets.filter((a) => a.hasGlb && a.id !== activeAssetId);
    const pool =
      filteredGlb.length > 0
        ? filteredGlb
        : assets.filter((a) => a.hasGlb && a.id !== activeAssetId);
    if (pool.length === 0) return null;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    const idxInFiltered = filteredAssets.findIndex((a) => a.id === pick.id);
    if (idxInFiltered !== -1) {
      setPageState(Math.floor(idxInFiltered / PAGE_SIZE) + 1);
    }
    setActiveAssetId(pick.id);
    return pick;
  }, [filteredAssets, assets, activeAssetId]);

  const collectionSet = useMemo(() => new Set(collectionIds), [collectionIds]);

  const collectionAssets = useMemo(
    () => collectionIds.map((id) => assetById.get(id)).filter((x): x is CatalogAsset => Boolean(x)),
    [collectionIds, assetById]
  );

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

  return {
    meta,
    allAssets: assets,
    categoryMap,
    loading,
    error,
    reload: loadData,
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
    filteredCount: filteredAssets.length,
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
    collectionAssets,
    toggleCollection,
    clearCollection,
  };
}
