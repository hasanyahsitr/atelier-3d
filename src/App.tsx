import { useCallback, useEffect, useRef, useState } from 'react';
import { AssetViewport } from './components/AssetViewport/AssetViewport';
import { CollectionDrawer } from './components/CollectionDrawer/CollectionDrawer';
import { CommandBar } from './components/CommandBar/CommandBar';
import { CommandPalette } from './components/CommandPalette/CommandPalette';
import { FilterRail } from './components/FilterRail/FilterRail';
import { FullscreenInspector } from './components/FullscreenInspector/FullscreenInspector';
import { InfoDialog } from './components/InfoDialog/InfoDialog';
import { InspectorPane } from './components/InspectorPane/InspectorPane';
import { PAGE_SIZE, useCatalog } from './hooks/useCatalog';
import { TRANSLATIONS } from './i18n/translations';

function useMediaMatch(query: string): boolean {
  const [matches, setMatches] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia(query).matches : true
  );

  useEffect(() => {
    const mq = window.matchMedia(query);
    const update = (e: MediaQueryListEvent) => setMatches(e.matches);
    setMatches(mq.matches);
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, [query]);

  return matches;
}

export function App() {
  const catalog = useCatalog();
  const t = TRANSLATIONS[catalog.lang];
  const searchInputRef = useRef<HTMLInputElement>(null);

  const isDesktopRail = useMediaMatch('(min-width: 1024px)');
  const isDesktopInspector = useMediaMatch('(min-width: 1100px)');

  const [railOpen, setRailOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 1024px)').matches : true
  );
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [fullscreenOpen, setFullscreenOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [collectionOpen, setCollectionOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);

  useEffect(() => {
    setRailOpen(isDesktopRail);
  }, [isDesktopRail]);

  // Dynamic browser tab title for selected asset or studio default
  useEffect(() => {
    if (catalog.activeAsset) {
      document.title = `${catalog.activeAsset.title} — ATELIER 3D`;
    } else {
      document.title = t.docTitleDefault;
    }
  }, [catalog.activeAsset, t.docTitleDefault]);

  // Open mobile/tablet inspection sheet on explicit ?asset=<id> deep link
  const deepLinkOpenedRef = useRef(false);
  useEffect(() => {
    if (
      !deepLinkOpenedRef.current &&
      !catalog.loading &&
      catalog.activeAsset &&
      !isDesktopInspector
    ) {
      deepLinkOpenedRef.current = true;
      setFullscreenOpen(true);
    }
  }, [catalog.loading, catalog.activeAsset, isDesktopInspector]);

  const activeCategory = catalog.catId
    ? catalog.categoryMap.get(catalog.catId) ?? null
    : null;

  const startIndex =
    catalog.filteredCount === 0 ? 0 : (catalog.page - 1) * PAGE_SIZE + 1;
  const endIndex = Math.min(catalog.page * PAGE_SIZE, catalog.filteredCount);
  const rangeLabel = catalog.loading
    ? '…'
    : t.showingRange(startIndex, endIndex, catalog.filteredCount);

  const handleSelectAsset = useCallback(
    (assetId: string) => {
      catalog.setActiveAssetId(assetId);
      if (isDesktopInspector) {
        setInspectorOpen(true);
      } else {
        setFullscreenOpen(true);
      }
    },
    [catalog, isDesktopInspector]
  );

  const handleOpenFullscreen = useCallback(
    (assetId: string) => {
      catalog.setActiveAssetId(assetId);
      setFullscreenOpen(true);
    },
    [catalog]
  );

  const handlePickRandom = useCallback(() => {
    const picked = catalog.pickRandomGlbAsset();
    if (!picked) return;
    if (isDesktopInspector) {
      setInspectorOpen(true);
    } else {
      setFullscreenOpen(true);
    }
  }, [catalog, isDesktopInspector]);

  // Global workbench shortcuts: Cmd/Ctrl+K, /, R, Arrow keys
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
        return;
      }

      if (commandOpen || collectionOpen || fullscreenOpen || infoOpen) return;
      if (!isDesktopRail && railOpen) return;

      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        target?.isContentEditable
      ) {
        return;
      }

      if (e.key === '/') {
        e.preventDefault();
        searchInputRef.current?.focus();
        return;
      }

      if (e.key.toLowerCase() === 'r' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        handlePickRandom();
        return;
      }

      if (!isDesktopInspector) return;

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        catalog.selectRelativeAsset(1);
        setInspectorOpen(true);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        catalog.selectRelativeAsset(-1);
        setInspectorOpen(true);
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        let step = 1;
        if (catalog.viewMode === 'grid') {
          const gridEl = document.querySelector('.asset-grid');
          if (gridEl) {
            const cols = getComputedStyle(gridEl)
              .gridTemplateColumns.split(' ')
              .filter(Boolean).length;
            if (cols > 0) step = cols;
          }
        }
        catalog.selectRelativeAsset(e.key === 'ArrowDown' ? step : -step);
        setInspectorOpen(true);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    catalog,
    commandOpen,
    collectionOpen,
    fullscreenOpen,
    infoOpen,
    isDesktopInspector,
    isDesktopRail,
    railOpen,
    handlePickRandom,
  ]);

  const fullscreenAsset = catalog.activeAsset ?? catalog.selectedAsset;

  return (
    <div className="workbench-shell">
      <a href="#catalog-main" className="skip-link">
        {t.skipToContent}
      </a>

      <CommandBar
        lang={catalog.lang}
        onLangChange={catalog.setLang}
        theme={catalog.theme}
        onToggleTheme={catalog.toggleTheme}
        totalCount={catalog.meta?.totals.assets ?? 11984}
        searchQuery={catalog.queryInput}
        onSearchChange={catalog.setSearch}
        source={catalog.source}
        license={catalog.license}
        onQuickFilter={(next) => {
          if (next === 'all') {
            catalog.setSource('all');
            catalog.setLicense('all');
          } else if (next === 'cc0') {
            catalog.setSource('all');
            catalog.setLicense('cc0');
          } else {
            catalog.setLicense('all');
            catalog.setSource('simready');
          }
        }}
        viewMode={catalog.viewMode}
        onViewModeChange={catalog.setViewMode}
        collectionCount={catalog.collectionAssets.length}
        onOpenCollection={() => setCollectionOpen(true)}
        onOpenCommandPalette={() => setCommandOpen(true)}
        onOpenInfo={() => setInfoOpen(true)}
        onPickRandom={handlePickRandom}
        railOpen={railOpen}
        onToggleRail={() => setRailOpen((v) => !v)}
        inspectorOpen={inspectorOpen}
        onToggleInspector={() => setInspectorOpen((v) => !v)}
        isDesktopRail={isDesktopRail}
        isDesktopInspector={isDesktopInspector}
        onResetAll={catalog.resetFilters}
        searchInputRef={searchInputRef}
      />

      <div
        className="workbench-body"
        data-rail={isDesktopRail && railOpen ? 'open' : 'closed'}
        data-inspector={isDesktopInspector && inspectorOpen ? 'open' : 'closed'}
      >
        <FilterRail
          meta={catalog.meta}
          lang={catalog.lang}
          isDesktop={isDesktopRail}
          isOpen={railOpen}
          onCloseMobile={() => setRailOpen(false)}
          source={catalog.source}
          onSourceChange={catalog.setSource}
          license={catalog.license}
          onLicenseChange={catalog.setLicense}
          animatedOnly={catalog.animatedOnly}
          onAnimatedOnlyChange={catalog.setAnimatedOnly}
          catId={catalog.catId}
          onCatChange={catalog.setCatId}
          sub={catalog.sub}
          onSubChange={catalog.setSub}
          status={catalog.status}
          onStatusChange={catalog.setStatus}
          sort={catalog.sort}
          onSortChange={catalog.setSort}
          density={catalog.density}
          onDensityChange={catalog.setDensity}
        />

        <AssetViewport
          assets={catalog.pageAssets}
          categoryMap={catalog.categoryMap}
          activeCategory={activeCategory}
          sub={catalog.sub}
          lang={catalog.lang}
          viewMode={catalog.viewMode}
          density={catalog.density}
          loading={catalog.loading}
          error={catalog.error}
          onRetry={catalog.reload}
          rangeLabel={rangeLabel}
          hasActiveFilters={catalog.hasActiveFilters}
          onResetFilters={catalog.resetFilters}
          selectedAssetId={catalog.selectedAsset?.id ?? null}
          collectionSet={catalog.collectionSet}
          onSelect={handleSelectAsset}
          onOpenFullscreen={handleOpenFullscreen}
          onToggleSave={catalog.toggleCollection}
          page={catalog.page}
          totalPages={catalog.totalPages}
          onPageChange={catalog.setPage}
        />

        {isDesktopInspector && inspectorOpen && (
          <InspectorPane
            asset={catalog.selectedAsset}
            category={
              catalog.selectedAsset
                ? catalog.categoryMap.get(catalog.selectedAsset.catId)
                : undefined
            }
            lang={catalog.lang}
            theme={catalog.theme}
            isSaved={
              catalog.selectedAsset
                ? catalog.collectionSet.has(catalog.selectedAsset.id)
                : false
            }
            fullscreenOpen={fullscreenOpen}
            onToggleSave={catalog.toggleCollection}
            onExpandFullscreen={() => setFullscreenOpen(true)}
            onClosePane={() => setInspectorOpen(false)}
          />
        )}
      </div>

      {fullscreenOpen && fullscreenAsset && (
        <FullscreenInspector
          asset={fullscreenAsset}
          category={catalog.categoryMap.get(fullscreenAsset.catId)}
          lang={catalog.lang}
          theme={catalog.theme}
          isSaved={catalog.collectionSet.has(fullscreenAsset.id)}
          hasPrev={catalog.hasPrevAsset}
          hasNext={catalog.hasNextAsset}
          onPrevAsset={() => catalog.selectRelativeAsset(-1)}
          onNextAsset={() => catalog.selectRelativeAsset(1)}
          onToggleSave={catalog.toggleCollection}
          onClose={() => setFullscreenOpen(false)}
        />
      )}

      <InfoDialog
        isOpen={infoOpen}
        lang={catalog.lang}
        onClose={() => setInfoOpen(false)}
      />

      <CommandPalette
        isOpen={commandOpen}
        meta={catalog.meta}
        lang={catalog.lang}
        quickSearch={catalog.quickSearch}
        onClose={() => setCommandOpen(false)}
        onSelectAsset={handleSelectAsset}
        onSelectCategory={catalog.setCatId}
      />

      <CollectionDrawer
        isOpen={collectionOpen}
        items={catalog.collectionAssets}
        lang={catalog.lang}
        onClose={() => setCollectionOpen(false)}
        onSelectAsset={handleSelectAsset}
        onRemove={catalog.toggleCollection}
        onClearAll={catalog.clearCollection}
      />
    </div>
  );
}
