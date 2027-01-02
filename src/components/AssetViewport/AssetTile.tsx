import { Bookmark, Box, FileBox, Play } from 'lucide-react';
import {
  formatBytes,
  formatCompactTris,
  getSourceDisplayLabel,
  TRANSLATIONS,
} from '../../i18n/translations';
import type { CatalogAsset, Lang } from '../../types/catalog';
import {
  formatLicenseShort,
  getAssetLicense,
  getAssetPrimaryBytes,
  getAssetSource,
  getSourceMobileShortLabel,
  getThumbUrl,
  hasOpaqueThumb,
} from '../../utils/media';
import { loadViewer3D } from '../../utils/prefetchViewer';

interface AssetTileProps {
  asset: CatalogAsset;
  lang: Lang;
  isSelected: boolean;
  isSaved: boolean;
  onSelect: (assetId: string) => void;
  onOpenFullscreen: (assetId: string) => void;
  onToggleSave: (assetId: string) => void;
}

export function AssetTile({
  asset,
  lang,
  isSelected,
  isSaved,
  onSelect,
  onOpenFullscreen,
  onToggleSave,
}: AssetTileProps) {
  const t = TRANSLATIONS[lang];
  const thumbUrl = getThumbUrl(asset);
  const src = getAssetSource(asset);
  const lic = getAssetLicense(asset);
  const bytes = getAssetPrimaryBytes(asset);
  const licShort = formatLicenseShort(lic);
  const sizeOrTris =
    bytes > 0
      ? formatBytes(bytes, lang)
      : asset.tris
        ? `${formatCompactTris(asset.tris)} ${t.trianglesShort}`
        : '';
  const metaLine = asset.hasGlb
    ? src === 'simready'
      ? sizeOrTris ? `${licShort} · ${sizeOrTris}` : licShort
      : sizeOrTris
        ? `${licShort} · ${getSourceDisplayLabel(src)} · ${sizeOrTris}`
        : `${licShort} · ${getSourceDisplayLabel(src)}`
    : sizeOrTris ? `USD · ${sizeOrTris}` : 'USD';
  const shortSource = getSourceMobileShortLabel(src);

  return (
    <article
      className={`asset-tile ${isSelected ? 'is-selected' : ''}`}
      data-asset-id={asset.id}
      data-source={src}
      data-opaque-thumb={hasOpaqueThumb(src) ? '1' : undefined}
      onMouseEnter={() => {
        if (asset.hasGlb) void loadViewer3D();
      }}
    >
      <div className="asset-tile-stage">
        {thumbUrl ? (
          <img
            src={thumbUrl}
            alt={asset.title}
            loading="lazy"
            decoding="async"
            width={320}
            height={240}
          />
        ) : (
          <div className="asset-tile-usd-fallback" aria-hidden="true">
            <FileBox size={32} strokeWidth={1.25} />
            <span>USD</span>
          </div>
        )}
      </div>

      {asset.animated && (
        <span className="tile-anim-badge" title={t.animatedLabel} aria-label={t.animatedLabel}>
          <Play size={8} fill="currentColor" aria-hidden="true" />
          <span>ANIM</span>
        </span>
      )}

      <button
        type="button"
        className={`tile-bookmark-btn ${isSaved ? 'is-saved' : ''}`}
        aria-pressed={isSaved}
        aria-label={`${isSaved ? t.removeFromCollection : t.saveToCollection}: ${asset.title}`}
        title={isSaved ? t.saved : t.save}
        onClick={(e) => {
          e.stopPropagation();
          onToggleSave(asset.id);
        }}
      >
        <Bookmark size={12} fill={isSaved ? 'currentColor' : 'none'} aria-hidden="true" />
      </button>

      <div className="asset-tile-caption">
        <button
          type="button"
          className="tile-primary-trigger"
          aria-pressed={isSelected}
          onClick={() => onSelect(asset.id)}
          onDoubleClick={() => onOpenFullscreen(asset.id)}
        >
          <span className="tile-title-text">{asset.title}</span>
        </button>
        <div className="asset-tile-meta">
          <span
            className={`status-dot ${asset.hasGlb ? 'is-glb' : 'is-usd'}`}
            aria-hidden="true"
          />
          {asset.hasGlb && src !== 'simready' ? (
            <span className="tile-meta-text">
              {licShort} ·{' '}
              <span className="tile-src-full">{getSourceDisplayLabel(src)}</span>
              <span className="tile-src-short" aria-hidden="true">
                {shortSource}
              </span>
              {sizeOrTris ? ` · ${sizeOrTris}` : ''}
            </span>
          ) : (
            <span className="tile-meta-text">{metaLine}</span>
          )}
          {!asset.hasGlb && <Box size={10} className="sr-only" aria-hidden="true" />}
        </div>
      </div>
    </article>
  );
}
