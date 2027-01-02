import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Copy, Download, Trash2, X } from 'lucide-react';
import { formatBytes, TRANSLATIONS } from '../../i18n/translations';
import type { CatalogAsset, Lang } from '../../types/catalog';
import {
  getAssetLicense,
  getAssetPrimaryBytes,
  getAssetSource,
  getEngineGlbUrl,
  getGlbUrl,
  getUsdUrl,
} from '../../utils/media';
import { attachLightDismissFallback, closeTopLayer } from '../../utils/topLayer';
import './CollectionDrawer.css';

interface CollectionDrawerProps {
  isOpen: boolean;
  items: CatalogAsset[];
  lang: Lang;
  onClose: () => void;
  onSelectAsset: (assetId: string) => void;
  onRemove: (assetId: string) => void;
  onClearAll: () => void;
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
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const [copiedLinks, setCopiedLinks] = useState(false);

  const requestClose = useCallback(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      onCloseRef.current();
      return;
    }
    void closeTopLayer(dialog);
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !isOpen) return;

    if (!dialog.open) dialog.showModal();
    closeRef.current?.focus();

    const handleCancel = (e: Event) => {
      e.preventDefault();
      void closeTopLayer(dialog);
    };
    const handleClose = () => {
      onCloseRef.current();
    };
    const detachFallback = attachLightDismissFallback(dialog, () => {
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
  }, [isOpen]);

  const handleExportJson = useCallback(() => {
    const payload = items.map((a) => ({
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
    }));
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'atelier3d-collection.json';
    link.click();
    URL.revokeObjectURL(url);
  }, [items]);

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
                  {getAssetLicense(item) === 'CC0-1.0' ? 'CC0' : 'CC BY'} ·{' '}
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
          <div className="drawer-footer-row">
            <button type="button" className="btn-primary" onClick={handleExportJson}>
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
