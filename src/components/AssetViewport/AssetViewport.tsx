import { useEffect, useRef } from 'react';
import {
  ArrowRight,
  Bookmark,
  Download,
  ExternalLink,
  FileBox,
  Heart,
  LayoutGrid,
  List,
  Play,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import { AUTHOR_LINKS } from '../../config/author';
import { formatBytes, formatCompactTris, formatNumber, TRANSLATIONS } from '../../i18n/translations';
import type {
  CatalogAsset,
  CatalogMeta,
  CategoryMeta,
  Density,
  Lang,
  LicenseFilter,
  SortMode,
  SourceFilter,
  ViewMode,
} from '../../types/catalog';
import {
  formatLicenseShort,
  getAssetLicense,
  getAssetPrimaryBytes,
  getGlbUrl,
  getSourceShortLabel,
  getThumbUrl,
  getUsdUrl,
  isPublicDomainLicense,
} from '../../utils/media';
import { handleSpaLinkClick } from '../../utils/navigation';
import { loadViewer3D } from '../../utils/prefetchViewer';
import { Pagination } from '../Pagination/Pagination';
import { AssetTile } from './AssetTile';
import './AssetViewport.css';

interface AssetViewportProps {
  meta: CatalogMeta | null;
  assets: CatalogAsset[];
  categoryMap: Map<string, CategoryMeta>;
  activeCategory: CategoryMeta | null;
  sub: string;
  searchQuery: string;
  source: SourceFilter;
  onSourceChange: (source: SourceFilter) => void;
  license: LicenseFilter;
  onLicenseChange: (license: LicenseFilter) => void;
  animatedOnly: boolean;
  onAnimatedOnlyChange: (next: boolean) => void;
  sort: SortMode;
  onSortChange: (sort: SortMode) => void;
  lang: Lang;
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
  density: Density;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  rangeLabel: string;
  hasActiveFilters: boolean;
  activeFilterCount: number;
  onOpenFilters: () => void;
  onResetFilters: () => void;
  selectedAssetId: string | null;
  collectionSet: Set<string>;
  onSelect: (assetId: string) => void;
  onOpenFullscreen: (assetId: string) => void;
  onToggleSave: (assetId: string) => void;
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
}

export function AssetViewport({
  meta,
  assets,
  categoryMap,
  activeCategory,
  sub,
  searchQuery,
  source,
  onSourceChange,
  license,
  onLicenseChange,
  animatedOnly,
  onAnimatedOnlyChange,
  sort,
  onSortChange,
  lang,
  viewMode,
  onViewModeChange,
  density,
  loading,
  error,
  onRetry,
  rangeLabel,
  hasActiveFilters,
  activeFilterCount,
  onOpenFilters,
  onResetFilters,
  selectedAssetId,
  collectionSet,
  onSelect,
  onOpenFullscreen,
  onToggleSave,
  page,
  totalPages,
  onPageChange,
}: AssetViewportProps) {
  const t = TRANSLATIONS[lang];
  const mainRef = useRef<HTMLElement>(null);

  // Ensure keyboard-selected tile/row stays smoothly visible
  useEffect(() => {
    if (!selectedAssetId || !mainRef.current) return;
    const target = mainRef.current.querySelector(
      `[data-asset-id="${CSS.escape(selectedAssetId)}"]`
    );
    if (target instanceof HTMLElement) {
      target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }, [selectedAssetId]);

  const showIntro =
    !loading && !error && !hasActiveFilters && !searchQuery.trim() && page === 1;

  const catBreadcrumb = activeCategory
    ? lang === 'tr'
      ? activeCategory.nameTr
      : activeCategory.nameEn
    : source !== 'all'
      ? getSourceShortLabel(source)
      : t.allCategories;

  const totalAssets = meta?.totals.assets ?? 37734;
  const cc0Count = meta?.totals.cc0Count ?? 9516;
  const animatedCount = meta?.totals.animatedCount ?? 952;
  const sourceCount = meta?.sources?.length ?? 10;

  return (
    <main
      ref={mainRef}
      id="catalog-main"
      className="asset-viewport"
      aria-label={t.catalogAria}
    >
      {showIntro && (
        <section className="gallery-intro">
          <div className="gallery-intro-inner">
            <div className="gallery-intro-copy">
              <h1 className="gallery-intro-title">{t.heroTitle}</h1>
              <p className="gallery-intro-sub">{t.heroSubtitle(totalAssets)}</p>
            </div>
            <div className="gallery-intro-metrics">
              <span>{formatNumber(cc0Count, lang)} CC0 / PD</span>
              <span aria-hidden="true" className="intro-dot">·</span>
              <span>
                {formatNumber(animatedCount, lang)} {t.animatedChip}
              </span>
              <span aria-hidden="true" className="intro-dot">·</span>
              <span>{t.heroArchivesCount(sourceCount)}</span>
              <span aria-hidden="true" className="intro-dot">·</span>
              <a
                href="/developers"
                className="gallery-intro-api"
                onClick={(e) => handleSpaLinkClick(e, '/developers')}
              >
                <span>{t.heroApiLink}</span>
                <ArrowRight size={12} aria-hidden="true" />
              </a>
            </div>
          </div>
        </section>
      )}

      <div className="gallery-toolbar-wrap">
        <div className="gallery-toolbar">
          {!showIntro && (
            <h1 className="sr-only">
              {sub ? `${catBreadcrumb} / ${sub}` : catBreadcrumb}
            </h1>
          )}

          <div className="toolbar-filters" role="region" aria-label={t.filtersLabel}>
            <button
              type="button"
              className={`filter-trigger-btn ${activeFilterCount > 0 ? 'has-filters' : ''}`}
              onClick={onOpenFilters}
            >
              <SlidersHorizontal size={14} aria-hidden="true" />
              <span>{t.filtersButton}</span>
              {activeFilterCount > 0 && (
                <span className="filter-count-badge">{activeFilterCount}</span>
              )}
            </button>

            <span className="toolbar-divider" aria-hidden="true" />

            <button
              type="button"
              className={`filter-chip ${source === 'all' ? 'is-active' : ''}`}
              aria-pressed={source === 'all'}
              onClick={() => onSourceChange('all')}
            >
              {t.statusAll}
            </button>

            <button
              type="button"
              className={`filter-chip ${license === 'cc0' ? 'is-active' : ''}`}
              aria-pressed={license === 'cc0'}
              onClick={() => onLicenseChange(license === 'cc0' ? 'all' : 'cc0')}
            >
              CC0
            </button>

            <button
              type="button"
              className={`filter-chip ${animatedOnly ? 'is-active' : ''}`}
              aria-pressed={animatedOnly}
              onClick={() => onAnimatedOnlyChange(!animatedOnly)}
            >
              <Play size={10} fill="currentColor" aria-hidden="true" />
              <span>{t.animatedChip}</span>
            </button>

            <span className="toolbar-divider" aria-hidden="true" />

            <div className="toolbar-sources-scroll">
              {(meta?.sources ?? []).map((src) => {
                const active = source === src.id;
                return (
                  <button
                    key={src.id}
                    type="button"
                    className={`filter-chip ${active ? 'is-active' : ''}`}
                    aria-pressed={active}
                    onClick={() => onSourceChange(active ? 'all' : src.id)}
                  >
                    {src.shortName ?? getSourceShortLabel(src.id)}
                  </button>
                );
              })}
            </div>

            {activeCategory && (
              <span className="active-cat-pill">
                {lang === 'tr' ? activeCategory.nameTr : activeCategory.nameEn}
                {sub ? ` / ${sub}` : ''}
              </span>
            )}

            {hasActiveFilters && (
              <button
                type="button"
                className="toolbar-reset-btn"
                onClick={onResetFilters}
              >
                <RotateCcw size={11} aria-hidden="true" />
                <span>{t.resetFilters}</span>
              </button>
            )}
          </div>

          <div className="toolbar-meta">
            <span className="toolbar-range">{rangeLabel}</span>

            <select
              className="toolbar-sort"
              aria-label={t.sortLabel}
              value={sort}
              onChange={(e) => onSortChange(e.target.value as SortMode)}
            >
              <option value="featured">{t.sortFeatured}</option>
              <option value="name_asc">{t.sortNameAsc}</option>
              <option value="size_asc">{t.sortSizeAsc}</option>
              <option value="size_desc">{t.sortSizeDesc}</option>
            </select>

            <div className="toolbar-view-seg" role="group" aria-label={t.viewGrid}>
              <button
                type="button"
                className={`toolbar-view-btn ${viewMode === 'grid' ? 'is-active' : ''}`}
                aria-pressed={viewMode === 'grid'}
                aria-label={t.viewGrid}
                title={t.viewGrid}
                onClick={() => onViewModeChange('grid')}
              >
                <LayoutGrid size={14} />
              </button>
              <button
                type="button"
                className={`toolbar-view-btn ${viewMode === 'list' ? 'is-active' : ''}`}
                aria-pressed={viewMode === 'list'}
                aria-label={t.viewList}
                title={t.viewList}
                onClick={() => onViewModeChange('list')}
              >
                <List size={14} />
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="gallery-body">
        {error ? (
          <div className="gallery-inner">
            <div className="error-banner" role="alert">
              <strong>{t.loadErrorTitle}</strong>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.78125rem' }}>
                {error}
              </span>
              <button type="button" className="btn-primary" onClick={onRetry}>
                {t.retry}
              </button>
            </div>
          </div>
        ) : loading ? (
          <div className="asset-grid-container" data-density={density}>
            <div className="asset-grid" aria-hidden="true">
              {Array.from({ length: 16 }).map((_, idx) => (
                <div key={idx} className="tile-skeleton" />
              ))}
            </div>
          </div>
        ) : assets.length === 0 ? (
          <div className="gallery-inner">
            <div className="viewport-empty">
              <h2>{t.emptyTitle}</h2>
              <p>{t.emptyDesc}</p>
              <button type="button" className="btn-secondary" onClick={onResetFilters}>
                {t.resetFilters}
              </button>
            </div>
          </div>
        ) : viewMode === 'grid' ? (
          <div className="asset-grid-container" data-density={density}>
            <div className="asset-grid">
              {assets.map((asset) => (
                <AssetTile
                  key={asset.id}
                  asset={asset}
                  lang={lang}
                  isSelected={asset.id === selectedAssetId}
                  isSaved={collectionSet.has(asset.id)}
                  onSelect={onSelect}
                  onOpenFullscreen={onOpenFullscreen}
                  onToggleSave={onToggleSave}
                />
              ))}
            </div>
          </div>
        ) : (
          <div className="gallery-inner gallery-table-shell">
            <div className="asset-table-wrap">
              <table className="asset-table">
                <thead>
                  <tr>
                    <th scope="col">{t.colAsset}</th>
                    <th scope="col" className="col-cat">{t.colCategory}</th>
                    <th scope="col">{t.colFormat}</th>
                    <th scope="col" className="col-num">{t.colSize}</th>
                    <th scope="col" className="col-actions">{t.colActions}</th>
                  </tr>
                </thead>
                <tbody>
                  {assets.map((asset) => {
                    const cat = categoryMap.get(asset.catId);
                    const catName = cat ? (lang === 'tr' ? cat.nameTr : cat.nameEn) : asset.catId;
                    const thumbUrl = getThumbUrl(asset);
                    const glbUrl = getGlbUrl(asset);
                    const isSelected = asset.id === selectedAssetId;
                    const isSaved = collectionSet.has(asset.id);

                    return (
                      <tr
                        key={asset.id}
                        data-asset-id={asset.id}
                        className={isSelected ? 'is-selected' : ''}
                        onMouseEnter={() => {
                          if (asset.hasGlb) void loadViewer3D();
                        }}
                        onClick={() => onSelect(asset.id)}
                        onDoubleClick={() => onOpenFullscreen(asset.id)}
                      >
                        <td>
                          <div className="table-asset-cell">
                            <div className="table-thumb">
                              {thumbUrl ? (
                                <img src={thumbUrl} alt="" loading="lazy" width={30} height={30} />
                              ) : (
                                <FileBox size={14} aria-hidden="true" />
                              )}
                            </div>
                            <div className="table-asset-text">
                              <button
                                type="button"
                                className="table-asset-title"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onSelect(asset.id);
                                }}
                                onDoubleClick={(e) => {
                                  e.stopPropagation();
                                  onOpenFullscreen(asset.id);
                                }}
                              >
                                {asset.title}
                              </button>
                              <span className="table-asset-id">{asset.id}</span>
                            </div>
                          </div>
                        </td>
                        <td className="col-cat">
                          <span className="table-cat-text">{catName}</span>
                        </td>
                        <td>
                          <span
                            className={`status-badge ${isPublicDomainLicense(getAssetLicense(asset)) ? 'is-glb' : 'is-usd'}`}
                          >
                            {formatLicenseShort(getAssetLicense(asset))}
                          </span>
                        </td>
                        <td
                          className="col-num table-size"
                          title={
                            asset.zipBytes
                              ? `GLB ${formatBytes(getAssetPrimaryBytes(asset), lang)} · USD ZIP ${formatBytes(asset.zipBytes, lang)}`
                              : getAssetPrimaryBytes(asset) > 0
                                ? `GLB ${formatBytes(getAssetPrimaryBytes(asset), lang)}`
                                : asset.tris
                                  ? `${formatNumber(asset.tris, lang)} ${t.trianglesShort}`
                                  : ''
                          }
                        >
                          {getAssetPrimaryBytes(asset) > 0
                            ? formatBytes(getAssetPrimaryBytes(asset), lang)
                            : asset.tris
                              ? `${formatCompactTris(asset.tris)} ${t.trianglesShort}`
                              : '—'}
                        </td>
                        <td className="col-actions">
                          <div
                            className="table-actions"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              className={`icon-btn ${isSaved ? 'is-active' : ''}`}
                              aria-pressed={isSaved}
                              aria-label={`${isSaved ? t.removeFromCollection : t.saveToCollection}: ${asset.title}`}
                              onClick={() => onToggleSave(asset.id)}
                            >
                              <Bookmark
                                size={13}
                                fill={isSaved ? 'currentColor' : 'none'}
                                aria-hidden="true"
                              />
                            </button>
                            {glbUrl ? (
                              <a
                                href={glbUrl}
                                download={`${asset.id}.glb`}
                                className="icon-btn"
                                aria-label={`${t.downloadGlb}: ${asset.title}`}
                                title={t.downloadGlb}
                              >
                                <Download size={13} aria-hidden="true" />
                              </a>
                            ) : (
                              getUsdUrl(asset) && (
                                <a
                                  href={getUsdUrl(asset)!}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="icon-btn"
                                  aria-label={`${t.downloadUsd}: ${asset.title}`}
                                  title={t.downloadUsd}
                                >
                                  <ExternalLink size={13} aria-hidden="true" />
                                </a>
                              )
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {!loading && !error && assets.length > 0 && (
          <div className="gallery-inner">
            <Pagination
              page={page}
              totalPages={totalPages}
              lang={lang}
              onPageChange={onPageChange}
              onScrollTop={() => {
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
          </div>
        )}
      </div>

      <footer className="studio-footer">
        <div className="studio-footer-inner">
          <div className="studio-footer-group">
            <span className="studio-footer-brand">ATELIER 3D</span>
            <span aria-hidden="true">·</span>
            <span>{t.heroArchivesCount(sourceCount)}</span>
            <span aria-hidden="true">·</span>
            <span>CC0 + PD + CC BY</span>
            <span aria-hidden="true">·</span>
            <a href="https://polyhaven.com" target="_blank" rel="noopener noreferrer">
              Poly Haven
            </a>
            <span aria-hidden="true">·</span>
            <a href="https://huggingface.co/codepawl" target="_blank" rel="noopener noreferrer">
              codepawl/glb
            </a>
          </div>
          <div className="studio-footer-group">
            <a href={AUTHOR_LINKS.website} target="_blank" rel="noopener noreferrer">
              {AUTHOR_LINKS.websiteLabel}
            </a>
            <span aria-hidden="true">·</span>
            <a href={AUTHOR_LINKS.githubRepo} target="_blank" rel="noopener noreferrer">
              GitHub
            </a>
            <span aria-hidden="true">·</span>
            <a href="/developers" onClick={(e) => handleSpaLinkClick(e, '/developers')}>
              API / MCP
            </a>
            <span aria-hidden="true">·</span>
            <a href={AUTHOR_LINKS.sponsors} target="_blank" rel="noopener noreferrer">
              <Heart size={11} aria-hidden="true" />
              <span>Sponsors</span>
            </a>
          </div>
        </div>
      </footer>
    </main>
  );
}
