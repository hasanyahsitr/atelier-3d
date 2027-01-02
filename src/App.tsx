import { useCallback, useEffect, useRef, useState } from 'react';
import { AssetViewport } from './components/AssetViewport/AssetViewport';
import { CollectionDrawer } from './components/CollectionDrawer/CollectionDrawer';
import { CommandBar } from './components/CommandBar/CommandBar';
import { CommandPalette } from './components/CommandPalette/CommandPalette';
import { FilterRail } from './components/FilterRail/FilterRail';
import { FullscreenInspector } from './components/FullscreenInspector/FullscreenInspector';
import { InfoDialog } from './components/InfoDialog/InfoDialog';
import { PAGE_SIZE, useCatalog } from './hooks/useCatalog';
import { TRANSLATIONS } from './i18n/translations';

export function App() {
  const catalog = useCatalog();
  const t = TRANSLATIONS[catalog.lang];
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [railOpen, setRailOpen] = useState(false);
  const [fullscreenOpen, setFullscreenOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [collectionOpen, setCollectionOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);

  // Dynamic browser tab title for selected asset or studio default
  useEffect(() => {
    if (catalog.activeAsset) {
      document.title = `${catalog.activeAsset.title} — ATELIER 3D`;
    } else {
      document.title = t.docTitleDefault;
    }
  }, [catalog.activeAsset, t.docTitleDefault]);

  // Open the Studio Modal automatically on explicit ?asset=<id> deep link
  const initialAssetParamRef = useRef(
    typeof window !== 'undefined' && Boolean(new URLSearchParams(window.location.search).get('asset'))
  );
  const deepLinkOpenedRef = useRef(false);
  useEffect(() => {
    if (
      initialAssetParamRef.current &&
      !deepLinkOpenedRef.current &&
      !catalog.loading &&
      catalog.activeAsset
    ) {
      deepLinkOpenedRef.current = true;
      setFullscreenOpen(true);
    }
  }, [catalog.loading, catalog.activeAsset]);

  const activeCategory = catalog.catId
    ? catalog.categoryMap.get(catalog.catId) ?? null
    : null;

  const activeFilterCount =
    (catalog.source !== 'all' ? 1 : 0) +
    (catalog.license !== 'all' ? 1 : 0) +
    (catalog.animatedOnly ? 1 : 0) +
    (catalog.catId ? 1 : 0) +
    (catalog.sub ? 1 : 0) +
    (catalog.status !== 'all' ? 1 : 0);

  const startIndex =
    catalog.filteredCount === 0 ? 0 : (catalog.page - 1) * PAGE_SIZE + 1;
  const endIndex = Math.min(catalog.page * PAGE_SIZE, catalog.filteredCount);
  const rangeLabel = catalog.loading
    ? '…'
    : t.showingRange(startIndex, endIndex, catalog.filteredCount);

  const handleSelectAsset = useCallback(
    (assetId: string) => {
      catalog.setActiveAssetId(assetId);
      setFullscreenOpen(true);
    },
    [catalog]
  );

  const handleCloseModal = useCallback(() => {
    setFullscreenOpen(false);
    catalog.setActiveAssetId(null);
  }, [catalog]);

  const handlePickRandom = useCallback(async () => {
    const picked = await catalog.pickRandomGlbAsset();
    if (!picked) return;
    setFullscreenOpen(true);
  }, [catalog]);

  // Global workbench shortcuts: Cmd/Ctrl+K, /, R
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
        return;
      }

      if (commandOpen || collectionOpen || fullscreenOpen || infoOpen || railOpen) return;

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
        void handlePickRandom();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [commandOpen, collectionOpen, fullscreenOpen, infoOpen, railOpen, handlePickRandom]);

  const fullscreenAsset = catalog.activeAsset ?? null;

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
        totalCount={catalog.meta?.totals.assets ?? 37734}
        searchQuery={catalog.queryInput}
        onSearchChange={catalog.setSearch}
        collectionCount={catalog.collectionAssets.length}
        onOpenCollection={() => setCollectionOpen(true)}
        onOpenCommandPalette={() => setCommandOpen(true)}
        onOpenInfo={() => setInfoOpen(true)}
        onPickRandom={handlePickRandom}
        onResetAll={catalog.resetFilters}
        searchInputRef={searchInputRef}
      />

      <div className="workbench-body">
        <AssetViewport
          meta={catalog.meta}
          assets={catalog.pageAssets}
          categoryMap={catalog.categoryMap}
          activeCategory={activeCategory}
          sub={catalog.sub}
          searchQuery={catalog.queryInput}
          source={catalog.source}
          onSourceChange={catalog.setSource}
          license={catalog.license}
          onLicenseChange={catalog.setLicense}
          animatedOnly={catalog.animatedOnly}
          onAnimatedOnlyChange={catalog.setAnimatedOnly}
          sort={catalog.sort}
          onSortChange={catalog.setSort}
          lang={catalog.lang}
          viewMode={catalog.viewMode}
          onViewModeChange={catalog.setViewMode}
          density={catalog.density}
          loading={catalog.loading}
          error={catalog.error}
          onRetry={catalog.reload}
          rangeLabel={rangeLabel}
          hasActiveFilters={catalog.hasActiveFilters}
          activeFilterCount={activeFilterCount}
          onOpenFilters={() => setRailOpen(true)}
          onResetFilters={catalog.resetFilters}
          selectedAssetId={catalog.activeAsset?.id ?? null}
          collectionSet={catalog.collectionSet}
          onSelect={handleSelectAsset}
          onOpenFullscreen={handleSelectAsset}
          onToggleSave={catalog.toggleCollection}
          page={catalog.page}
          totalPages={catalog.totalPages}
          onPageChange={catalog.setPage}
        />
      </div>

      <FilterRail
        meta={catalog.meta}
        lang={catalog.lang}
        isOpen={railOpen}
        onClose={() => setRailOpen(false)}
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
          onClose={handleCloseModal}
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
