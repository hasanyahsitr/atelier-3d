import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import {
  Bookmark,
  Check,
  ChevronDown,
  Copy,
  Download,
  ExternalLink,
  FileBox,
  Link2,
  Maximize2,
  Play,
  X,
} from 'lucide-react';
import {
  buildAssetAttribution,
  formatBytes,
  formatCompactTris,
  formatDims,
  formatNumber,
  getSourceDisplayLabel,
  TRANSLATIONS,
} from '../../i18n/translations';
import type {
  CatalogAsset,
  CategoryMeta,
  Lang,
  Theme,
  ViewerMetrics,
} from '../../types/catalog';
import {
  getAssetLicense,
  getAssetSource,
  getCollisionGlbUrl,
  getEngineGlbUrl,
  getGlbUrl,
  getThumbUrl,
  getUsdUrl,
  getZipUrl,
} from '../../utils/media';
import { loadViewer3D } from '../../utils/prefetchViewer';
import { ViewerErrorBoundary } from '../Viewer3D/ViewerErrorBoundary';
import './InspectorPane.css';

const LazyViewer3D = lazy(() =>
  loadViewer3D().then((mod) => ({ default: mod.Viewer3D }))
);

interface InspectorPaneProps {
  asset: CatalogAsset | null;
  category: CategoryMeta | undefined;
  lang: Lang;
  theme: Theme;
  isSaved: boolean;
  fullscreenOpen: boolean;
  onToggleSave: (assetId: string) => void;
  onExpandFullscreen: () => void;
  onClosePane: () => void;
}

export function InspectorPane({
  asset,
  category,
  lang,
  theme,
  isSaved,
  fullscreenOpen,
  onToggleSave,
  onExpandFullscreen,
  onClosePane,
}: InspectorPaneProps) {
  const t = TRANSLATIONS[lang];
  const [live3dEnabled, setLive3dEnabled] = useState(true);
  const [debouncedGlbUrl, setDebouncedGlbUrl] = useState<string | null>(null);
  const [metrics, setMetrics] = useState<ViewerMetrics | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const glbUrl = asset ? getGlbUrl(asset) : null;
  const thumbUrl = asset ? getThumbUrl(asset) : null;
  const zipUrl = asset ? getZipUrl(asset) : null;
  const usdUrl = asset ? getUsdUrl(asset) : null;
  const engineGlbUrl = asset ? getEngineGlbUrl(asset) : null;
  const collisionGlbUrl = asset ? getCollisionGlbUrl(asset) : null;

  useEffect(() => {
    setMetrics(null);
  }, [asset?.id]);

  useEffect(() => {
    if (!glbUrl || !live3dEnabled || fullscreenOpen) {
      setDebouncedGlbUrl(null);
      return;
    }
    const id = window.setTimeout(() => {
      setDebouncedGlbUrl(glbUrl);
    }, 180);
    return () => window.clearTimeout(id);
  }, [glbUrl, live3dEnabled, fullscreenOpen]);

  const handleCopy = useCallback(async (field: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      window.setTimeout(() => setCopiedField((prev) => (prev === field ? null : prev)), 1600);
    } catch {
      // ignore clipboard errors
    }
  }, []);

  if (!asset) {
    return (
      <aside className="inspector-pane is-empty" aria-label={t.openCatalogFallback}>
        <p>{t.openCatalogFallback}</p>
      </aside>
    );
  }

  const src = getAssetSource(asset);
  const lic = getAssetLicense(asset);
  const isCc0 = lic === 'CC0-1.0';
  const catLabel = category
    ? lang === 'tr'
      ? category.nameTr
      : category.nameEn
    : asset.catId;
  const attribution = buildAssetAttribution(asset);

  const metricsSummary = metrics
    ? `${formatDims(metrics.dimensions, lang)} · ${formatCompactTris(metrics.triangles)} ${t.trianglesShort} · GLB`
    : null;

  const shareUrl = `https://atelier.hasanyahsi.com/?asset=${encodeURIComponent(asset.id)}`;
  const embedSnippet = glbUrl
    ? `<model-viewer src="${glbUrl}" camera-controls auto-rotate ar></model-viewer>`
    : '';

  const effectiveGlbBytes = asset.glbBytes ?? metrics?.glbBytes;
  const glbDownloadLabel =
    effectiveGlbBytes && effectiveGlbBytes > 0
      ? `${t.downloadGlb} (${formatBytes(effectiveGlbBytes, lang)})`
      : t.downloadGlb;

  const showLiveViewer = Boolean(debouncedGlbUrl && live3dEnabled && !fullscreenOpen);

  return (
    <aside className="inspector-pane" aria-label={asset.title}>
      <div className="inspector-stage">
        {glbUrl ? (
          <>
            {showLiveViewer ? (
              <ViewerErrorBoundary
                title={t.viewerErrorTitle}
                hint={t.viewerErrorHint}
                retryLabel={t.retry}
              >
                <Suspense
                  fallback={
                    <div className="stage-2d-fallback">
                      {thumbUrl && <img src={thumbUrl} alt={asset.title} />}
                      <span className="stage-loading-pill">{t.loadingModelNoSize}</span>
                    </div>
                  }
                >
                  <LazyViewer3D
                    glbUrl={debouncedGlbUrl!}
                    assetId={asset.id}
                    lang={lang}
                    variant="workbench"
                    initialBackdrop={theme}
                    onExpandFullscreen={onExpandFullscreen}
                    metricsSummary={metricsSummary}
                    onLoaded={setMetrics}
                  />
                </Suspense>
              </ViewerErrorBoundary>
            ) : (
              <div className="stage-2d-fallback">
                {thumbUrl && <img src={thumbUrl} alt={asset.title} />}
                {!live3dEnabled && (
                  <button
                    type="button"
                    className="stage-play-btn"
                    onClick={() => setLive3dEnabled(true)}
                  >
                    <Play size={13} fill="currentColor" aria-hidden="true" />
                    <span>{t.live3dMode}</span>
                  </button>
                )}
              </div>
            )}

            <div className="stage-mode-toggle" role="group" aria-label="Preview mode">
              <button
                type="button"
                className={`stage-mode-btn ${live3dEnabled ? 'is-active' : ''}`}
                aria-pressed={live3dEnabled}
                onClick={() => setLive3dEnabled(true)}
              >
                {t.live3dMode}
              </button>
              <button
                type="button"
                className={`stage-mode-btn ${!live3dEnabled ? 'is-active' : ''}`}
                aria-pressed={!live3dEnabled}
                onClick={() => setLive3dEnabled(false)}
              >
                {t.preview2dMode}
              </button>
            </div>

            {!showLiveViewer && (
              <button
                type="button"
                className="stage-expand-btn"
                aria-label={t.expandFullscreen}
                title={t.expandFullscreen}
                onClick={onExpandFullscreen}
              >
                <Maximize2 size={14} aria-hidden="true" />
              </button>
            )}
          </>
        ) : (
          <div className="usd-pending-pane">
            <FileBox size={36} strokeWidth={1.3} aria-hidden="true" />
            <h3>{t.usdPendingTitle}</h3>
            <p>{t.usdPendingDesc}</p>
          </div>
        )}
      </div>

      <div className="inspector-body">
        <div className="inspector-head">
          <div className="inspector-title-block">
            <h2 className="inspector-title">{asset.title}</h2>
            <div className="inspector-id-row">
              <span className="inspector-id">{asset.id}</span>
              <button
                type="button"
                className="inspector-inline-icon"
                aria-label={`${t.copy}: ${asset.id}`}
                title={copiedField === 'id' ? t.copied : t.copy}
                onClick={() => handleCopy('id', asset.id)}
              >
                {copiedField === 'id' ? <Check size={11} /> : <Copy size={11} />}
              </button>
            </div>
          </div>

          <div className="inspector-head-actions">
            <button
              type="button"
              className={`icon-btn ${isSaved ? 'is-active' : ''}`}
              aria-pressed={isSaved}
              aria-label={isSaved ? t.removeFromCollection : t.saveToCollection}
              title={isSaved ? t.saved : t.save}
              onClick={() => onToggleSave(asset.id)}
            >
              <Bookmark size={14} fill={isSaved ? 'currentColor' : 'none'} />
            </button>
            <button
              type="button"
              className="icon-btn"
              aria-label={t.shareLink}
              title={copiedField === 'link' ? t.copied : t.shareLink}
              onClick={() => handleCopy('link', shareUrl)}
            >
              {copiedField === 'link' ? <Check size={14} /> : <Link2 size={14} />}
            </button>
            <button
              type="button"
              className="icon-btn"
              aria-label={t.closePanel}
              title={t.closePanel}
              onClick={onClosePane}
            >
              <X size={15} />
            </button>
          </div>
        </div>

        <dl className="inspector-spec-grid">
          <div className="spec-cell">
            <dt>{t.specDimensions}</dt>
            <dd>{metrics ? formatDims(metrics.dimensions, lang) : '—'}</dd>
          </div>
          <div className="spec-cell">
            <dt>{t.specGeometry}</dt>
            <dd>
              {metrics
                ? `${formatNumber(metrics.triangles, lang)} ${t.trianglesShort}`
                : asset.tris
                  ? `${formatNumber(asset.tris, lang)} ${t.trianglesShort}`
                  : asset.sub}
            </dd>
          </div>
          <div className="spec-cell">
            <dt>{t.specFormat}</dt>
            <dd>
              {src === 'simready'
                ? asset.hasGlb
                  ? 'GLB, OpenUSD'
                  : 'OpenUSD'
                : asset.enginePath
                  ? 'Web GLB, Engine GLB'
                  : 'GLB'}
            </dd>
          </div>
          <div className="spec-cell">
            <dt>{src === 'simready' ? t.specPhysics : t.specLicenseSource}</dt>
            <dd>
              {src === 'simready'
                ? `${t.simReadyRigidBody} · ${formatBytes(asset.zipBytes ?? 0, lang)}`
                : `${isCc0 ? 'CC0 1.0' : 'CC BY 4.0'} · ${getSourceDisplayLabel(src)}`}
            </dd>
          </div>
        </dl>

        <div className="inspector-actions">
          {glbUrl && (
            <a
              href={glbUrl}
              download={`${asset.id}.glb`}
              className="btn-primary"
              rel="noopener noreferrer"
            >
              <Download size={14} aria-hidden="true" />
              <span>{glbDownloadLabel}</span>
            </a>
          )}

          {engineGlbUrl && (
            <a
              href={engineGlbUrl}
              download={`${asset.id}-engine.glb`}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-secondary"
            >
              <Download size={14} aria-hidden="true" />
              <span>
                {t.downloadEngineGlb}
                {asset.engineBytes ? ` (${formatBytes(asset.engineBytes, lang)})` : ''}
              </span>
            </a>
          )}

          {zipUrl ? (
            <a
              href={zipUrl}
              download={`${asset.id}.zip`}
              className={glbUrl ? 'btn-secondary' : 'btn-primary'}
              rel="noopener noreferrer"
            >
              <Download size={14} aria-hidden="true" />
              <span>{t.openUsdZip}</span>
            </a>
          ) : (
            usdUrl && (
              <a
                href={usdUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={glbUrl ? 'btn-secondary' : 'btn-primary'}
              >
                <ExternalLink size={13} aria-hidden="true" />
                <span>
                  {t.downloadUsd} · {formatBytes(asset.zipBytes ?? 0, lang)}
                </span>
              </a>
            )
          )}
        </div>

        <details className="inspector-details">
          <summary>
            <span>{t.detailsDrawerTitle}</span>
            <ChevronDown size={14} className="details-chevron" aria-hidden="true" />
          </summary>

          <div className="inspector-details-body">
            {glbUrl && (
              <div className="detail-block">
                <div className="detail-block-head">
                  <span className="detail-label">{t.devSnippetLabel}</span>
                  <div className="detail-btn-row">
                    <button
                      type="button"
                      className="detail-copy-btn"
                      onClick={() => handleCopy('glburl', glbUrl)}
                    >
                      {copiedField === 'glburl' ? <Check size={10} /> : <Copy size={10} />}
                      <span>{copiedField === 'glburl' ? t.copied : t.copyGlbUrl}</span>
                    </button>
                    <button
                      type="button"
                      className="detail-copy-btn"
                      onClick={() => handleCopy('embed', embedSnippet)}
                    >
                      {copiedField === 'embed' ? <Check size={10} /> : <Copy size={10} />}
                      <span>{copiedField === 'embed' ? t.copied : t.copyEmbedCode}</span>
                    </button>
                  </div>
                </div>
                <code className="detail-code">{embedSnippet}</code>
              </div>
            )}

            <div className="detail-row">
              <span className="detail-label">{t.sourceLabel}</span>
              <span className="detail-value">
                {getSourceDisplayLabel(src)} ({isCc0 ? 'CC0 1.0' : 'CC BY 4.0'})
              </span>
            </div>
            {asset.author && (
              <div className="detail-row">
                <span className="detail-label">{t.authorLabel}</span>
                <span className="detail-value">{asset.author}</span>
              </div>
            )}
            <div className="detail-row">
              <span className="detail-label">{t.category}</span>
              <span className="detail-value">{catLabel}</span>
            </div>
            <div className="detail-row">
              <span className="detail-label">{t.subcategory}</span>
              <span className="detail-value">{asset.sub}</span>
            </div>
            {(asset.animated || asset.rigged) && (
              <div className="detail-row">
                <span className="detail-label">Rig</span>
                <span className="detail-value">
                  {[asset.animated ? t.animatedLabel : '', asset.rigged ? t.riggedLabel : '']
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </div>
            )}
            {(asset.srcBytes ?? 0) > 0 && (
              <div className="detail-row">
                <span className="detail-label">{t.rawUsdSize} / {t.zipSize}</span>
                <span className="detail-value">
                  {formatBytes(asset.srcBytes ?? 0, lang)} / {formatBytes(asset.zipBytes ?? 0, lang)}
                </span>
              </div>
            )}
            {metrics && (
              <div className="detail-row">
                <span className="detail-label">{t.meshesShort} / {t.materialsShort}</span>
                <span className="detail-value">
                  {formatNumber(metrics.meshes, lang)} / {formatNumber(metrics.materials, lang)}
                </span>
              </div>
            )}

            {collisionGlbUrl && (
              <a
                href={collisionGlbUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-secondary"
              >
                <Download size={13} aria-hidden="true" />
                <span>{t.downloadCollisionGlb}</span>
              </a>
            )}

            {asset.sourceUrl && (
              <a
                href={asset.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-secondary"
              >
                <ExternalLink size={13} aria-hidden="true" />
                <span>{t.openSourcePage}</span>
              </a>
            )}

            {asset.sha256 && (
              <div className="detail-block">
                <div className="detail-block-head">
                  <span className="detail-label">{t.sha256}</span>
                  <button
                    type="button"
                    className="detail-copy-btn"
                    onClick={() => handleCopy('sha', asset.sha256!)}
                  >
                    {copiedField === 'sha' ? <Check size={10} /> : <Copy size={10} />}
                    <span>{copiedField === 'sha' ? t.copied : t.copy}</span>
                  </button>
                </div>
                <code className="detail-code">{asset.sha256}</code>
              </div>
            )}

            <div className="detail-block">
              <div className="detail-block-head">
                <span className="detail-label">
                  {isCc0 ? t.attributionTitleCc0 : t.attributionTitle}
                </span>
                <button
                  type="button"
                  className="detail-copy-btn"
                  onClick={() => handleCopy('attr', attribution)}
                >
                  {copiedField === 'attr' ? <Check size={10} /> : <Copy size={10} />}
                  <span>{copiedField === 'attr' ? t.copied : t.copy}</span>
                </button>
              </div>
              <p className="detail-attr">{attribution}</p>
            </div>
          </div>
        </details>
      </div>
    </aside>
  );
}
