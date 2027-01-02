import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Download, FileArchive, Loader2, Trash2, X } from 'lucide-react';
import { buildAssetAttribution, formatBytes, TRANSLATIONS } from '../../i18n/translations';
import type { CatalogAsset, Lang } from '../../types/catalog';
import {
  formatLicenseShort,
  getAssetLicense,
  getAssetPrimaryBytes,
  getAssetSource,
  getEngineGlbUrl,
  getGlbUrl,
  getUsdUrl,
} from '../../utils/media';
import { attachLightDismissFallback, closeTopLayer } from '../../utils/topLayer';
import { buildStoreZip, type ZipEntryInput } from '../../utils/zipBuilder';
import './CollectionDrawer.css';

const MAX_ZIP_ITEMS = 50;
const MAX_ZIP_BYTES = 250_000_000;
const ZIP_CONCURRENCY = 4;

interface CollectionDrawerProps {
  isOpen: boolean;
  items: CatalogAsset[];
  lang: Lang;
  onClose: () => void;
  onSelectAsset: (assetId: string) => void;
  onRemove: (assetId: string) => void;
  onClearAll: () => void;
}

function safeFileSegment(id: string): string {
  return id.replace(/[^A-Za-z0-9._-]/g, '_');
}

export function CollectionDrawer({
  isOpen,
  items,
  lang,
  onClose,
  onSelectAsset,
  onRemove,
  onClearAll,
}: CollectionDrawerProps) {
  const t = TRANSLATIONS[lang];
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const [copiedLinks, setCopiedLinks] = useState(false);
  const [zipProgress, setZipProgress] = useState<{ done: number; total: number } | null>(null);
  const [zipStatus, setZipStatus] = useState<{ text: string; isError: boolean } | null>(null);

  const downloadable = useMemo(() => items.filter((a) => Boolean(getGlbUrl(a))), [items]);
  const totalGlbBytes = useMemo(
    () => downloadable.reduce((sum, a) => sum + getAssetPrimaryBytes(a), 0),
    [downloadable]
  );
  const exceedsZipLimit =
    downloadable.length > MAX_ZIP_ITEMS || totalGlbBytes > MAX_ZIP_BYTES;

  const abortZip = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    setZipProgress(null);
  }, []);

  useEffect(() => {
    if (!isOpen) {
      abortZip();
      setZipStatus(null);
    }
  }, [isOpen, abortZip]);

  useEffect(() => abortZip, [abortZip]);

  const requestClose = useCallback(() => {
    abortZip();
    const dialog = dialogRef.current;
    if (!dialog) {
      onCloseRef.current();
      return;
    }
    void closeTopLayer(dialog);
  }, [abortZip]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !isOpen) return;

    if (!dialog.open) dialog.showModal();
    closeRef.current?.focus();

    const handleCancel = (e: Event) => {
      e.preventDefault();
      abortZip();
      void closeTopLayer(dialog);
    };
    const handleClose = () => {
      abortZip();
      onCloseRef.current();
    };
    const detachFallback = attachLightDismissFallback(dialog, () => {
      abortZip();
      void closeTopLayer(dialog);
    });

    dialog.addEventListener('cancel', handleCancel);
    dialog.addEventListener('close', handleClose);
    return () => {
      detachFallback();
      dialog.removeEventListener('cancel', handleCancel);
      dialog.removeEventListener('close', handleClose);
      if (dialog.open) dialog.close();
    };
  }, [isOpen, abortZip]);

  const buildManifest = useCallback(
    () =>
      items.map((a) => ({
        id: a.id,
        title: a.title,
        source: getAssetSource(a),
        license: getAssetLicense(a),
        catId: a.catId,
        sub: a.sub,
        glbBytes: getAssetPrimaryBytes(a),
        sha256: a.sha256 ?? null,
        glbUrl: getGlbUrl(a),
        engineGlbUrl: getEngineGlbUrl(a),
        usdUrl: getUsdUrl(a),
      })),
    [items]
  );

  const handleExportJson = useCallback(() => {
    const blob = new Blob([JSON.stringify(buildManifest(), null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'atelier3d-collection.json';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
  }, [buildManifest]);

  const handleDownloadZip = useCallback(async () => {
    if (downloadable.length === 0 || exceedsZipLimit || zipProgress) return;
    abortZip();
    const controller = new AbortController();
    abortRef.current = controller;
    setZipStatus(null);
    setZipProgress({ done: 0, total: downloadable.length });

    const encoder = new TextEncoder();
    const entries: ZipEntryInput[] = [];
    let failed = 0;
    let done = 0;
    let nextIdx = 0;

    async function worker() {
      while (nextIdx < downloadable.length) {
        if (controller.signal.aborted) return;
        const current = downloadable[nextIdx++];
        const glbUrl = getGlbUrl(current);
        if (!glbUrl) {
          failed++;
          done++;
          setZipProgress({ done, total: downloadable.length });
          continue;
        }
        try {
          const resp = await fetch(glbUrl, { signal: controller.signal });
          if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
          const buf = await resp.arrayBuffer();
          entries.push({
            name: `models/${safeFileSegment(current.id)}.glb`,
            data: new Uint8Array(buf),
          });
        } catch (err) {
          if (controller.signal.aborted || (err instanceof Error && err.name === 'AbortError')) {
            return;
          }
          failed++;
        } finally {
          done++;
          if (!controller.signal.aborted) {
            setZipProgress({ done, total: downloadable.length });
          }
        }
      }
    }

    try {
      const poolSize = Math.min(ZIP_CONCURRENCY, downloadable.length);
      await Promise.all(Array.from({ length: poolSize }, () => worker()));
      if (controller.signal.aborted) return;

      const okCount = entries.length;
      if (okCount === 0) {
        setZipStatus({ text: t.zipError(failed || downloadable.length), isError: true });
        return;
      }

      const attrLines = [
        'ATELIER 3D — Collection Attribution & Licenses',
        'https://atelier.hasanyahsi.com',
        `Generated: ${new Date().toISOString()}`,
        '',
        ...items.map(
          (a) => `[${a.id}] (${getAssetLicense(a)})\n${buildAssetAttribution(a)}`
        ),
        '',
      ];

      entries.push({
        name: 'manifest.json',
        data: encoder.encode(JSON.stringify(buildManifest(), null, 2)),
      });
      entries.push({
        name: 'ATTRIBUTION.txt',
        data: encoder.encode(attrLines.join('\n')),
      });

      const zipBlob = buildStoreZip(entries);
      const url = URL.createObjectURL(zipBlob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `atelier3d-collection-${okCount}.zip`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 5000);

      if (failed > 0) {
        setZipStatus({ text: t.zipError(failed), isError: true });
      } else {
        setZipStatus({ text: t.zipSuccess(okCount), isError: false });
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setZipProgress(null);
    }
  }, [downloadable, exceedsZipLimit, zipProgress, abortZip, buildManifest, items, t]);

  const handleCopyLinks = useCallback(async () => {
    const lines = items.map((a) => {
      const glb = getGlbUrl(a);
      const usd = getUsdUrl(a);
      const eng = getEngineGlbUrl(a);
      const parts = [`${a.id} (${getAssetLicense(a)})`];
      if (glb) parts.push(`  GLB: ${glb}`);
      if (eng) parts.push(`  Engine GLB: ${eng}`);
      if (usd) parts.push(`  USD: ${usd}`);
      return parts.join('\n');
    });
    try {
      await navigator.clipboard.writeText(lines.join('\n\n'));
      setCopiedLinks(true);
      window.setTimeout(() => setCopiedLinks(false), 1800);
    } catch {
      // ignore
    }
  }, [items]);

  if (!isOpen) return null;

  const zipLabel = zipProgress
    ? t.downloadingZip(zipProgress.done, zipProgress.total)
    : `${t.downloadZip}${downloadable.length > 0 ? ` (${formatBytes(totalGlbBytes, lang)})` : ''}`;

  return (
    <dialog
      ref={dialogRef}
      className="drawer-dialog"
      closedby="any"
      aria-label={t.collectionTitle}
    >
      <div className="drawer-header">
        <h2>
          {t.collectionTitle} ({items.length})
        </h2>
        <button
          ref={closeRef}
          type="button"
          className="icon-btn"
          onClick={requestClose}
          aria-label={t.closeModal}
        >
          <X size={16} />
        </button>
      </div>

      <div className="drawer-body">
        {items.length === 0 ? (
          <div className="drawer-empty">
            <p>
              <strong>{t.collectionEmpty}</strong>
            </p>
            <p>{t.collectionEmptyHint}</p>
          </div>
        ) : (
          items.map((item) => (
            <div key={item.id} className="drawer-item">
              <button
                type="button"
                className="drawer-item-info"
                onClick={() => {
                  onSelectAsset(item.id);
                  requestClose();
                }}
              >
                <span className="drawer-item-title">{item.title}</span>
                <span className="drawer-item-meta">
                  {formatLicenseShort(getAssetLicense(item))} ·{' '}
                  {formatBytes(getAssetPrimaryBytes(item), lang)}
                </span>
              </button>
              <button
                type="button"
                className="drawer-remove-btn"
                aria-label={`${t.remove}: ${item.title}`}
                onClick={() => onRemove(item.id)}
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))
        )}
      </div>

      {items.length > 0 && (
        <div className="drawer-footer">
          <button
            type="button"
            className="btn-primary"
            disabled={downloadable.length === 0 || exceedsZipLimit || Boolean(zipProgress)}
            onClick={() => void handleDownloadZip()}
          >
            {zipProgress ? (
              <Loader2 size={14} className="spin" aria-hidden="true" />
            ) : (
              <FileArchive size={14} aria-hidden="true" />
            )}
            <span>{zipLabel}</span>
          </button>

          {exceedsZipLimit && <p className="drawer-status">{t.zipLimitHint}</p>}
          {!exceedsZipLimit && zipStatus && (
            <p className={`drawer-status ${zipStatus.isError ? 'is-error' : ''}`}>
              {zipStatus.text}
            </p>
          )}

          <div className="drawer-footer-row">
            <button type="button" className="btn-secondary" onClick={handleExportJson}>
              <Download size={14} aria-hidden="true" />
              <span>{t.exportJson}</span>
            </button>
            <button type="button" className="btn-secondary" onClick={handleCopyLinks}>
              {copiedLinks ? (
                <Check size={14} aria-hidden="true" />
              ) : (
                <Copy size={14} aria-hidden="true" />
              )}
              <span>{copiedLinks ? t.copied : t.copyLinks}</span>
            </button>
          </div>
          <button type="button" className="btn-secondary" onClick={onClearAll}>
            {t.clearAll}
          </button>
        </div>
      )}
    </dialog>
  );
}
