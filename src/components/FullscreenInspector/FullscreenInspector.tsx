import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  Box,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  FileBox,
  Link2,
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
  formatLicenseLabel,
  getAssetLicense,
  getAssetSource,
  getCollisionGlbUrl,
  getEngineGlbUrl,
  getGlbUrl,
  getUsdUrl,
  getZipUrl,
  isPublicDomainLicense,
} from '../../utils/media';
import { loadViewer3D } from '../../utils/prefetchViewer';
import { attachLightDismissFallback, closeTopLayer } from '../../utils/topLayer';
import { DevSnippetBox } from '../DevSnippetBox/DevSnippetBox';
import { ViewerErrorBoundary } from '../Viewer3D/ViewerErrorBoundary';
import './FullscreenInspector.css';

const LazyViewer3D = lazy(() =>
  loadViewer3D().then((mod) => ({ default: mod.Viewer3D }))
);

interface FullscreenInspectorProps {
  asset: CatalogAsset;
  category: CategoryMeta | undefined;
  lang: Lang;
  theme: Theme;
  isSaved: boolean;
  hasPrev: boolean;
  hasNext: boolean;
  onPrevAsset: () => void;
  onNextAsset: () => void;
  onToggleSave: (assetId: string) => void;
  onClose: () => void;
}

export function FullscreenInspector({
  asset,
  category,
  lang,
  theme,
  isSaved,
  hasPrev,
  hasNext,
  onPrevAsset,
  onNextAsset,
  onToggleSave,
  onClose,
}: FullscreenInspectorProps) {
  const t = TRANSLATIONS[lang];
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const [metrics, setMetrics] = useState<ViewerMetrics | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const src = getAssetSource(asset);
  const lic = getAssetLicense(asset);
  const isCc0 = isPublicDomainLicense(lic);
  const licLabel = formatLicenseLabel(lic);
  const glbUrl = getGlbUrl(asset);
  const zipUrl = getZipUrl(asset);
  const usdUrl = getUsdUrl(asset);
  const engineGlbUrl = getEngineGlbUrl(asset);
  const collisionGlbUrl = getCollisionGlbUrl(asset);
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
  const effectiveGlbBytes = asset.glbBytes ?? metrics?.glbBytes;
  const glbDownloadLabel =
    effectiveGlbBytes && effectiveGlbBytes > 0
      ? `${t.downloadGlb} (${formatBytes(effectiveGlbBytes, lang)})`
      : t.downloadGlb;

  useEffect(() => {
    setMetrics(null);
  }, [asset.id]);

  const requestClose = useCallback(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      onCloseRef.current();
      return;
    }
    void closeTopLayer(dialog);
  }, []);

  const hasPrevRef = useRef(hasPrev);
  const hasNextRef = useRef(hasNext);
  const onPrevRef = useRef(onPrevAsset);
  const onNextRef = useRef(onNextAsset);
  hasPrevRef.current = hasPrev;
  hasNextRef.current = hasNext;
  onPrevRef.current = onPrevAsset;
  onNextRef.current = onNextAsset;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (!dialog.open) dialog.showModal();
    closeBtnRef.current?.focus();

    const handleCancel = (e: Event) => {
      e.preventDefault();
      void closeTopLayer(dialog);
    };
    const handleClose = () => onCloseRef.current();
    const handleKeyDown = (e: KeyboardEvent) => {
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
      if (e.key === 'ArrowLeft' && hasPrevRef.current) {
        e.preventDefault();
        onPrevRef.current();
      } else if (e.key === 'ArrowRight' && hasNextRef.current) {
        e.preventDefault();
        onNextRef.current();
      }
    };
    const detachFallback = attachLightDismissFallback(dialog, () => {
      void closeTopLayer(dialog);
    });

    dialog.addEventListener('cancel', handleCancel);
    dialog.addEventListener('close', handleClose);
    dialog.addEventListener('keydown', handleKeyDown);
    return () => {
      detachFallback();
      dialog.removeEventListener('cancel', handleCancel);
      dialog.removeEventListener('close', handleClose);
      dialog.removeEventListener('keydown', handleKeyDown);
      if (dialog.open) dialog.close();
    };
  }, []);

  const handleCopy = useCallback(async (field: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      window.setTimeout(() => setCopiedField((prev) => (prev === field ? null : prev)), 1600);
    } catch {
      // ignore
    }
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="fullscreen-dialog"
      closedby="any"
      aria-labelledby="fs-inspector-title"
    >
      <div className="fs-stage">
        {glbUrl ? (
          <ViewerErrorBoundary
            title={t.viewerErrorTitle}
            hint={t.viewerErrorHint}
            retryLabel={t.retry}
          >
            <Suspense
              fallback={
                <div className="usd-pending-pane" role="status" aria-live="polite">
                  <Box size={28} strokeWidth={1.4} aria-hidden="true" />
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.75rem' }}>
                    {t.loadingModelNoSize}
                  </span>
                </div>
              }
            >
              <LazyViewer3D
                glbUrl={glbUrl}
                assetId={asset.id}
                lang={lang}
                variant="fullscreen"
                initialBackdrop={theme}
                metricsSummary={metricsSummary}
                onLoaded={setMetrics}
              />
            </Suspense>
          </ViewerErrorBoundary>
        ) : (
          <div className="usd-pending-pane">
            <FileBox size={40} strokeWidth={1.3} aria-hidden="true" />
            <h3>{t.usdPendingTitle}</h3>
            <p>{t.usdPendingDesc}</p>
          </div>
        )}
      </div>

      <div className="fs-specs">
        <div className="fs-head">
          <div className="fs-title-wrap">
            <h2 id="fs-inspector-title" className="fs-title">
              {asset.title}
            </h2>
            <span className="fs-id">{asset.id}</span>
          </div>
          <div className="fs-head-actions">
            <button
              type="button"
              className="icon-btn"
              disabled={!hasPrev}
              aria-label={t.prevModel}
              title={t.prevModel}
              onClick={onPrevAsset}
            >
              <ChevronLeft size={16} />
            </button>
            <button
              type="button"
              className="icon-btn"
              disabled={!hasNext}
              aria-label={t.nextModel}
              title={t.nextModel}
              onClick={onNextAsset}
            >
              <ChevronRight size={16} />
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
              ref={closeBtnRef}
              type="button"
              className="icon-btn"
              aria-label={t.closeModal}
              onClick={requestClose}
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="fs-actions">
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
          <button
            type="button"
            className="btn-secondary"
            aria-pressed={isSaved}
            onClick={() => onToggleSave(asset.id)}
          >
            <Bookmark size={14} fill={isSaved ? 'currentColor' : 'none'} aria-hidden="true" />
            <span>{isSaved ? t.removeFromCollection : t.saveToCollection}</span>
          </button>
        </div>

        <dl className="fs-spec-grid">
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
                : `${licLabel} · ${getSourceDisplayLabel(src)}`}
            </dd>
          </div>
        </dl>

        <div className="fs-meta-section">
          {glbUrl && (
            <DevSnippetBox
              glbUrl={glbUrl}
              engineGlbUrl={engineGlbUrl}
              assetTitle={asset.title}
              lang={lang}
            />
          )}

          <div className="detail-row">
            <span className="detail-label">{t.sourceLabel}</span>
            <span className="detail-value">
              {getSourceDisplayLabel(src)} ({licLabel})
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
                {[
                  asset.animated
                    ? asset.clips && asset.clips.length > 0
                      ? `${t.animatedLabel} (${asset.clips.length})`
                      : t.animatedLabel
                    : '',
                  asset.rigged ? t.riggedLabel : '',
                ]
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
            <span style={{ fontSize: '0.6875rem', color: 'var(--ink-muted)' }}>
              {isCc0 ? t.attributionNoteCc0 : t.attributionNote}
            </span>
          </div>
        </div>
      </div>
    </dialog>
  );
}
