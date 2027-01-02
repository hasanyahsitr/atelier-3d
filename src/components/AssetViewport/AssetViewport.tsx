import { useEffect, useRef } from 'react';
import { Bookmark, Download, ExternalLink, FileBox, Heart, RotateCcw } from 'lucide-react';
import { AUTHOR_LINKS } from '../../config/author';
import { formatBytes, TRANSLATIONS } from '../../i18n/translations';
import type {
  CatalogAsset,
  CategoryMeta,
  Density,
  Lang,
  ViewMode,
} from '../../types/catalog';
import {
  getAssetLicense,
  getAssetPrimaryBytes,
  getGlbUrl,
  getThumbUrl,
  getUsdUrl,
} from '../../utils/media';
import { loadViewer3D } from '../../utils/prefetchViewer';
import { handleSpaLinkClick } from '../../utils/navigation';
import { Pagination } from '../Pagination/Pagination';
import { AssetTile } from './AssetTile';
import './AssetViewport.css';

interface AssetViewportProps {
  assets: CatalogAsset[];
  categoryMap: Map<string, CategoryMeta>;
  activeCategory: CategoryMeta | null;
  sub: string;
  lang: Lang;
  viewMode: ViewMode;
  density: Density;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  rangeLabel: string;
  hasActiveFilters: boolean;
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
  assets,
  categoryMap,
  activeCategory,
  sub,
  lang,
  viewMode,
  density,
  loading,
  error,
  onRetry,
  rangeLabel,
  hasActiveFilters,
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
  const scrollRef = useRef<HTMLDivElement>(null);

  // Ensure keyboard-selected tile/row stays smoothly visible inside viewport
  useEffect(() => {
    if (!selectedAssetId || !scrollRef.current) return;
    const target = scrollRef.current.querySelector(
      `[data-asset-id="${CSS.escape(selectedAssetId)}"]`
    );
    if (target instanceof HTMLElement) {
      target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }, [selectedAssetId]);

  const catBreadcrumb = activeCategory
    ? lang === 'tr'
      ? activeCategory.nameTr
      : activeCategory.nameEn
    : t.allCategories;

  return (
    <main
      id="catalog-main"
      className="asset-viewport"
      aria-label={t.catalogAria}
    >
      <div className="viewport-status-bar">
        <div className="viewport-breadcrumb">
          <h1 className="viewport-title">{catBreadcrumb}</h1>
          {sub && (
            <>
              <span className="viewport-sep" aria-hidden="true">/</span>
              <span className="viewport-sub">{sub}</span>
            </>
          )}
          <span className="viewport-range">{rangeLabel}</span>
          {hasActiveFilters && (
            <button
              type="button"
              className="viewport-reset-btn"
              onClick={onResetFilters}
            >
              <RotateCcw size={11} aria-hidden="true" />
              <span>{t.resetFilters}</span>
            </button>
          )}
        </div>
        <span className="viewport-kbd-hint" aria-hidden="true">
          {t.keyboardHint}
        </span>
      </div>

      <div ref={scrollRef} className="viewport-scroll">
        {error ? (
          <div className="error-banner" role="alert">
            <strong>{t.loadErrorTitle}</strong>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.78125rem' }}>
              {error}
            </span>
            <button type="button" className="btn-primary" onClick={onRetry}>
              {t.retry}
            </button>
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
          <div className="viewport-empty">
            <h2>{t.emptyTitle}</h2>
            <p>{t.emptyDesc}</p>
            <button type="button" className="btn-secondary" onClick={onResetFilters}>
              {t.resetFilters}
            </button>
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
                          className={`status-badge ${getAssetLicense(asset) === 'CC0-1.0' ? 'is-glb' : 'is-usd'}`}
                        >
                          {getAssetLicense(asset) === 'CC0-1.0' ? 'CC0' : 'CC BY'}
                        </span>
                      </td>
                      <td
                        className="col-num table-size"
                        title={
                          asset.zipBytes
                            ? `GLB ${formatBytes(getAssetPrimaryBytes(asset), lang)} · USD ZIP ${formatBytes(asset.zipBytes, lang)}`
                            : `GLB ${formatBytes(getAssetPrimaryBytes(asset), lang)}`
                        }
                      >
                        {formatBytes(getAssetPrimaryBytes(asset), lang)}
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
        )}

        {!loading && !error && assets.length > 0 && (
          <Pagination
            page={page}
            totalPages={totalPages}
            lang={lang}
            onPageChange={onPageChange}
            onScrollTop={() => {
              const scroller = scrollRef.current;
              if (scroller && scroller.scrollHeight > scroller.clientHeight) {
                scroller.scrollTo({ top: 0, behavior: 'smooth' });
              } else {
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }
            }}
          />
        )}

        <footer className="viewport-mobile-footer">
          <a href={AUTHOR_LINKS.website} target="_blank" rel="noopener noreferrer">
            {AUTHOR_LINKS.name}
          </a>
          <span aria-hidden="true">·</span>
          <a href={AUTHOR_LINKS.githubProfile} target="_blank" rel="noopener noreferrer">
            GitHub
          </a>
          <span aria-hidden="true">·</span>
          <a href={AUTHOR_LINKS.githubRepo} target="_blank" rel="noopener noreferrer">
            Repo
          </a>
          <span aria-hidden="true">·</span>
          <a href={AUTHOR_LINKS.sponsors} target="_blank" rel="noopener noreferrer">
            <Heart size={11} aria-hidden="true" />
            <span>Sponsors</span>
          </a>
          <span aria-hidden="true">·</span>
          <a href="/developers" onClick={(e) => handleSpaLinkClick(e, '/developers')}>
            API / MCP
          </a>
          <span aria-hidden="true">·</span>
          <span>CC BY + CC0</span>
        </footer>
      </div>
    </main>
  );
}
