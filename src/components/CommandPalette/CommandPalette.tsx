import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CornerDownLeft, FileBox, Folder, Search, X } from 'lucide-react';
import { formatBytes, formatNumber, getSourceDisplayLabel, TRANSLATIONS } from '../../i18n/translations';
import type { CatalogAsset, CatalogMeta, Lang } from '../../types/catalog';
import {
  formatLicenseShort,
  getAssetLicense,
  getAssetPrimaryBytes,
  getAssetSource,
  getThumbUrl,
} from '../../utils/media';
import { attachLightDismissFallback, closeTopLayer } from '../../utils/topLayer';
import './CommandPalette.css';

interface CommandPaletteProps {
  isOpen: boolean;
  meta: CatalogMeta | null;
  lang: Lang;
  quickSearch: (query: string, limit?: number, signal?: AbortSignal) => Promise<CatalogAsset[]>;
  onClose: () => void;
  onSelectAsset: (assetId: string) => void;
  onSelectCategory: (catId: string) => void;
}

type ResultItem =
  | { kind: 'category'; id: string; label: string; count: number }
  | { kind: 'asset'; asset: CatalogAsset };

export function CommandPalette({
  isOpen,
  meta,
  lang,
  quickSearch,
  onClose,
  onSelectAsset,
  onSelectCategory,
}: CommandPaletteProps) {
  const t = TRANSLATIONS[lang];
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [matchedAssets, setMatchedAssets] = useState<CatalogAsset[]>([]);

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

    setQuery('');
    setActiveIndex(0);
    if (!dialog.open) dialog.showModal();
    inputRef.current?.focus();

    const handleCancel = (e: Event) => {
      e.preventDefault();
      void closeTopLayer(dialog);
    };
    const handleClose = () => onCloseRef.current();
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

  useEffect(() => {
    if (!isOpen) return;
    const ctrl = new AbortController();
    const delay = query.trim() ? 140 : 0;
    const timer = window.setTimeout(() => {
      quickSearch(query, 12, ctrl.signal)
        .then((items) => {
          if (!ctrl.signal.aborted) {
            setMatchedAssets(items);
          }
        })
        .catch(() => {
          // ignore aborted fetches
        });
    }, delay);
    return () => {
      window.clearTimeout(timer);
      ctrl.abort();
    };
  }, [isOpen, query, quickSearch]);

  const results = useMemo<ResultItem[]>(() => {
    const q = query.trim().toLocaleLowerCase(lang === 'tr' ? 'tr' : 'en');
    const items: ResultItem[] = [];

    if (meta) {
      const matchedCats = q
        ? meta.categories.filter((c) =>
            `${c.id} ${c.nameTr} ${c.nameEn}`.toLocaleLowerCase(lang === 'tr' ? 'tr' : 'en').includes(q)
          )
        : meta.categories.slice(0, 4);
      for (const c of matchedCats.slice(0, 5)) {
        items.push({
          kind: 'category',
          id: c.id,
          label: lang === 'tr' ? c.nameTr : c.nameEn,
          count: c.count,
        });
      }
    }

    for (const a of matchedAssets) {
      items.push({ kind: 'asset', asset: a });
    }
    return items;
  }, [meta, query, lang, matchedAssets]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  const pick = useCallback(
    (entry: ResultItem) => {
      if (entry.kind === 'category') {
        onSelectCategory(entry.id);
      } else {
        onSelectAsset(entry.asset.id);
      }
      requestClose();
    },
    [onSelectAsset, onSelectCategory, requestClose]
  );

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (results.length > 0 ? (prev + 1) % results.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) =>
        results.length > 0 ? (prev - 1 + results.length) % results.length : 0
      );
    } else if (e.key === 'Enter') {
      const target = results[activeIndex];
      if (target) {
        e.preventDefault();
        pick(target);
      }
    }
  };

  if (!isOpen) return null;

  const categoryResults = results.filter((r) => r.kind === 'category');
  const assetResults = results.filter((r) => r.kind === 'asset');

  let runningIndex = -1;

  return (
    <dialog
      ref={dialogRef}
      className="cmd-dialog"
      closedby="any"
      aria-label={t.commandPaletteTitle}
    >
      <div className="cmd-palette-head">
        <Search size={15} className="cmd-palette-icon" aria-hidden="true" />
        <input
          ref={inputRef}
          type="text"
          className="cmd-palette-input"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={t.commandPalettePlaceholder}
          aria-label={t.commandPaletteTitle}
        />
        <button
          type="button"
          className="icon-btn"
          onClick={requestClose}
          aria-label={t.closeModal}
        >
          <X size={15} />
        </button>
      </div>

      <div className="cmd-palette-body" role="listbox" aria-label={t.commandPaletteTitle}>
        {results.length === 0 ? (
          <div className="cmd-palette-empty">{t.commandPaletteEmpty}</div>
        ) : (
          <>
            {categoryResults.length > 0 && (
              <div className="cmd-group">
                <div className="cmd-group-label">{t.commandPaletteDisciplines}</div>
                {categoryResults.map((entry) => {
                  runningIndex += 1;
                  const idx = runningIndex;
                  const active = idx === activeIndex;
                  return (
                    <button
                      key={`cat-${entry.id}`}
                      type="button"
                      role="option"
                      aria-selected={active}
                      className={`cmd-row ${active ? 'is-active' : ''}`}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => pick(entry)}
                    >
                      <span className="cmd-row-thumb">
                        <Folder size={13} aria-hidden="true" />
                      </span>
                      <span className="cmd-row-text">
                        <span className="cmd-row-title">{entry.label}</span>
                        <span className="cmd-row-meta">
                          {entry.id} · {formatNumber(entry.count, lang)}
                        </span>
                      </span>
                      {active && <CornerDownLeft size={12} className="cmd-enter-icon" aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
            )}

            {assetResults.length > 0 && (
              <div className="cmd-group">
                <div className="cmd-group-label">{t.commandPaletteModels}</div>
                {assetResults.map((entry) => {
                  runningIndex += 1;
                  const idx = runningIndex;
                  const active = idx === activeIndex;
                  const a = entry.asset;
                  const thumb = getThumbUrl(a);
                  return (
                    <button
                      key={`asset-${a.id}`}
                      type="button"
                      role="option"
                      aria-selected={active}
                      className={`cmd-row ${active ? 'is-active' : ''}`}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => pick(entry)}
                    >
                      <span className="cmd-row-thumb">
                        {thumb ? (
                          <img src={thumb} alt="" width={26} height={26} />
                        ) : (
                          <FileBox size={13} aria-hidden="true" />
                        )}
                      </span>
                      <span className="cmd-row-text">
                        <span className="cmd-row-title">{a.title}</span>
                        <span className="cmd-row-meta">
                          {getSourceDisplayLabel(getAssetSource(a))} ·{' '}
                          {formatLicenseShort(getAssetLicense(a))} ·{' '}
                          {formatBytes(getAssetPrimaryBytes(a), lang)}
                        </span>
                      </span>
                      {active && <CornerDownLeft size={12} className="cmd-enter-icon" aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>

      <div className="cmd-palette-foot">
        <span>{t.commandPaletteHint}</span>
      </div>
    </dialog>
  );
}
