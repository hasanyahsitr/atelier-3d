import { useCallback, useEffect, useRef } from 'react';
import { Check, Globe, Heart, X } from 'lucide-react';
import { AUTHOR_LINKS } from '../../config/author';
import { formatBytes, formatNumber, TRANSLATIONS } from '../../i18n/translations';
import type {
  CatalogMeta,
  Density,
  Lang,
  LicenseFilter,
  SortMode,
  SourceFilter,
  StatusFilter,
} from '../../types/catalog';
import { attachLightDismissFallback, closeTopLayer } from '../../utils/topLayer';
import { handleSpaLinkClick } from '../../utils/navigation';
import './FilterRail.css';

interface FilterRailProps {
  meta: CatalogMeta | null;
  lang: Lang;
  isDesktop: boolean;
  isOpen: boolean;
  onCloseMobile: () => void;
  source: SourceFilter;
  onSourceChange: (source: SourceFilter) => void;
  license: LicenseFilter;
  onLicenseChange: (license: LicenseFilter) => void;
  animatedOnly: boolean;
  onAnimatedOnlyChange: (next: boolean) => void;
  catId: string;
  onCatChange: (catId: string) => void;
  sub: string;
  onSubChange: (sub: string) => void;
  status: StatusFilter;
  onStatusChange: (status: StatusFilter) => void;
  sort: SortMode;
  onSortChange: (sort: SortMode) => void;
  density: Density;
  onDensityChange: (density: Density) => void;
}

export function FilterRail({
  meta,
  lang,
  isDesktop,
  isOpen,
  onCloseMobile,
  source,
  onSourceChange,
  license,
  onLicenseChange,
  animatedOnly,
  onAnimatedOnlyChange,
  catId,
  onCatChange,
  sub,
  onSubChange,
  status,
  onStatusChange,
  sort,
  onSortChange,
  density,
  onDensityChange,
}: FilterRailProps) {
  const t = TRANSLATIONS[lang];
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onCloseMobile);
  onCloseRef.current = onCloseMobile;

  const requestClose = useCallback(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      onCloseRef.current();
      return;
    }
    void closeTopLayer(dialog);
  }, []);

  useEffect(() => {
    if (isDesktop) return;
    const dialog = dialogRef.current;
    if (!dialog || !isOpen) return;

    if (!dialog.open) dialog.showModal();
    closeRef.current?.focus();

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
  }, [isDesktop, isOpen]);

  const handleSourceSelect = (nextSrc: SourceFilter) => {
    onSourceChange(nextSrc);
    if (!isDesktop) requestClose();
  };

  const handleCatSelect = (nextCat: string) => {
    onCatChange(nextCat);
    if (!isDesktop) requestClose();
  };

  const handleSubSelect = (nextSub: string) => {
    onSubChange(nextSub);
    if (!isDesktop) requestClose();
  };

  const visibleCategories = (meta?.categories ?? []).filter((cat) => {
    if (source === 'all') return true;
    return (cat.source ?? 'simready') === source;
  });

  const cc0Count = meta?.totals.cc0Count ?? 0;
  const ccByCount = meta?.totals.ccByCount ?? meta?.totals.assets ?? 0;
  const animatedCount = meta?.totals.animatedCount ?? 0;
  const hasMultipleSources = (meta?.sources?.length ?? 0) > 1;

  const railContent = (
    <div className="rail-inner">
      <div className="rail-scroll">
        {hasMultipleSources && meta?.sources && (
          <section className="rail-section" aria-label={t.sourcesLabel}>
            <h2 className="rail-heading">{t.sourcesLabel}</h2>
            <ul className="rail-list">
              <li>
                <button
                  type="button"
                  className={`rail-item ${source === 'all' ? 'is-active' : ''}`}
                  aria-current={source === 'all' ? 'true' : undefined}
                  onClick={() => handleSourceSelect('all')}
                >
                  <span className="rail-item-label">{t.statusAll}</span>
                  <span className="rail-item-count">
                    {formatNumber(meta.totals.assets, lang)}
                  </span>
                </button>
              </li>
              {meta.sources.map((src) => {
                const active = source === src.id;
                const tag = src.license === 'CC0-1.0' ? 'CC0' : 'CC BY';
                const fullName = lang === 'tr' ? src.nameTr : src.nameEn;
                const shortLabel =
                  src.id === 'simready'
                    ? 'SimReady'
                    : src.id === 'kenney'
                      ? 'Kenney 3D'
                      : src.id === 'smithsonian'
                        ? 'Smithsonian'
                        : src.id === 'quaternius'
                          ? 'Quaternius'
                          : fullName;
                return (
                  <li key={src.id}>
                    <button
                      type="button"
                      className={`rail-item ${active ? 'is-active' : ''}`}
                      aria-current={active ? 'true' : undefined}
                      title={fullName}
                      onClick={() => handleSourceSelect(src.id)}
                    >
                      <span className="rail-item-label">{shortLabel}</span>
                      <span className="rail-micro-tag">{tag}</span>
                      <span className="rail-item-count">{formatNumber(src.count, lang)}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {hasMultipleSources && (
          <section className="rail-section" aria-label={t.licenseLabel}>
            <h2 className="rail-heading">{t.licenseLabel}</h2>
            <div className="rail-format-list">
              {(
                [
                  { key: 'all', label: t.licenseAll, count: meta?.totals.assets },
                  { key: 'cc0', label: t.licenseCc0, count: cc0Count },
                  { key: 'cc-by', label: t.licenseCcBy, count: ccByCount },
                ] as const
              ).map((opt) => {
                const active = license === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    className={`rail-check-row ${active ? 'is-active' : ''}`}
                    aria-pressed={active}
                    onClick={() => onLicenseChange(opt.key)}
                  >
                    <span
                      className={`rail-checkbox ${active ? 'is-checked' : ''}`}
                      aria-hidden="true"
                    >
                      {active && <Check size={10} strokeWidth={3} />}
                    </span>
                    <span className="rail-item-label">{opt.label}</span>
                    <span className="rail-item-count">
                      {opt.count !== undefined ? formatNumber(opt.count, lang) : '—'}
                    </span>
                  </button>
                );
              })}
              {animatedCount > 0 && (
                <button
                  type="button"
                  className={`rail-check-row ${animatedOnly ? 'is-active' : ''}`}
                  aria-pressed={animatedOnly}
                  onClick={() => onAnimatedOnlyChange(!animatedOnly)}
                  style={{ marginBlockStart: '4px' }}
                >
                  <span
                    className={`rail-checkbox ${animatedOnly ? 'is-checked' : ''}`}
                    aria-hidden="true"
                  >
                    {animatedOnly && <Check size={10} strokeWidth={3} />}
                  </span>
                  <span className="rail-item-label">{t.animatedOnlyLabel}</span>
                  <span className="rail-item-count">{formatNumber(animatedCount, lang)}</span>
                </button>
              )}
            </div>
          </section>
        )}

        <section className="rail-section" aria-label={t.categories}>
          <h2 className="rail-heading">{t.categories}</h2>
          <ul className="rail-list">
            <li>
              <button
                type="button"
                className={`rail-item ${catId === '' ? 'is-active' : ''}`}
                aria-current={catId === '' ? 'true' : undefined}
                onClick={() => handleCatSelect('')}
              >
                <span className="rail-item-label">{t.allCategories}</span>
                <span className="rail-item-count">
                  {meta
                    ? formatNumber(
                        source === 'all'
                          ? meta.totals.assets
                          : meta.sources?.find((s) => s.id === source)?.count ?? 0,
                        lang
                      )
                    : '—'}
                </span>
              </button>
            </li>

            {visibleCategories.map((cat) => {
              const isSelected = catId === cat.id;
              const label = lang === 'tr' ? cat.nameTr : cat.nameEn;
              return (
                <li key={cat.id}>
                  <button
                    type="button"
                    className={`rail-item ${isSelected ? 'is-active' : ''}`}
                    aria-current={isSelected ? 'true' : undefined}
                    title={`${cat.id} · ${label}`}
                    onClick={() => handleCatSelect(cat.id)}
                  >
                    <span className="rail-item-label">{label}</span>
                    <span className="rail-item-count">{formatNumber(cat.count, lang)}</span>
                  </button>

                  {isSelected && cat.subcategories.length > 1 && (
                    <ul className="rail-sublist">
                      <li>
                        <button
                          type="button"
                          className={`rail-subitem ${sub === '' ? 'is-active' : ''}`}
                          onClick={() => handleSubSelect('')}
                        >
                          <span className="rail-item-label">{t.allSubcategories}</span>
                        </button>
                      </li>
                      {cat.subcategories.slice(0, 16).map((sc) => (
                        <li key={sc.name}>
                          <button
                            type="button"
                            className={`rail-subitem ${sub === sc.name ? 'is-active' : ''}`}
                            onClick={() => handleSubSelect(sc.name)}
                          >
                            <span className="rail-item-label">{sc.name}</span>
                            <span className="rail-item-count">{sc.count}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </section>

        {(meta?.totals.pendingUsd ?? 0) > 0 && (
          <section className="rail-section" aria-label={t.formatLabel}>
            <h2 className="rail-heading">{t.formatLabel}</h2>
            <div className="rail-format-list">
              {(
                [
                  { key: 'all', label: t.statusAll, count: meta?.totals.assets },
                  { key: 'glb', label: t.statusGlbLong, count: meta?.totals.glbReady },
                  { key: 'usd', label: t.statusUsdLong, count: meta?.totals.pendingUsd },
                ] as const
              ).map((opt) => {
                const active = status === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    className={`rail-check-row ${active ? 'is-active' : ''}`}
                    aria-pressed={active}
                    onClick={() => onStatusChange(opt.key)}
                  >
                    <span
                      className={`rail-checkbox ${active ? 'is-checked' : ''}`}
                      aria-hidden="true"
                    >
                      {active && <Check size={10} strokeWidth={3} />}
                    </span>
                    <span className="rail-item-label">{opt.label}</span>
                    <span className="rail-item-count">
                      {opt.count !== undefined ? formatNumber(opt.count, lang) : '—'}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        <section className="rail-section" aria-label={t.viewAndSortLabel}>
          <h2 className="rail-heading">{t.viewAndSortLabel}</h2>
          <div className="rail-controls-stack">
            <label className="rail-field">
              <span className="sr-only">{t.sortLabel}</span>
              <select
                className="rail-select"
                value={sort}
                onChange={(e) => onSortChange(e.target.value as SortMode)}
              >
                <option value="featured">{t.sortFeatured}</option>
                <option value="name_asc">{t.sortNameAsc}</option>
                <option value="size_asc">{t.sortSizeAsc}</option>
                <option value="size_desc">{t.sortSizeDesc}</option>
              </select>
            </label>

            <div className="rail-density-toggle" role="group" aria-label={t.densityLabel}>
              <button
                type="button"
                className={`rail-density-btn ${density === 'comfortable' ? 'is-active' : ''}`}
                aria-pressed={density === 'comfortable'}
                onClick={() => onDensityChange('comfortable')}
              >
                {t.densityComfortable}
              </button>
              <button
                type="button"
                className={`rail-density-btn ${density === 'compact' ? 'is-active' : ''}`}
                aria-pressed={density === 'compact'}
                onClick={() => onDensityChange('compact')}
              >
                {t.densityCompact}
              </button>
            </div>
          </div>
        </section>
      </div>

      <footer className="rail-footer">
        <div className="rail-footer-line">
          <span>{t.footerSource}</span>
          <span>SimReady · Kenney · SI · Quat</span>
        </div>
        <div className="rail-footer-line">
          <span>{t.footerConverted}</span>
          <a
            href="https://huggingface.co/codepawl"
            target="_blank"
            rel="noopener noreferrer"
          >
            codepawl/glb
          </a>
        </div>
        {meta && (
          <div className="rail-footer-vol">
            {meta.totals.glbBytes ? `${formatBytes(meta.totals.glbBytes, lang)} GLB · ` : ''}
            CC BY + CC0
          </div>
        )}
        <div className="rail-maker">
          <div className="rail-footer-line">
            <span>{t.builtBy}</span>
            <a
              href={AUTHOR_LINKS.website}
              target="_blank"
              rel="noopener noreferrer"
              className="rail-maker-name"
            >
              {AUTHOR_LINKS.name}
            </a>
          </div>
          <div className="rail-maker-links">
            <a
              href={AUTHOR_LINKS.website}
              target="_blank"
              rel="noopener noreferrer"
            >
              <Globe size={11} aria-hidden="true" />
              <span>{AUTHOR_LINKS.websiteLabel}</span>
            </a>
            <a
              href={AUTHOR_LINKS.githubRepo}
              target="_blank"
              rel="noopener noreferrer"
            >
              <span>GitHub</span>
            </a>
            <a href="/developers" onClick={(e) => handleSpaLinkClick(e, '/developers')}>
              <span>API / MCP</span>
            </a>
            <a
              href={AUTHOR_LINKS.sponsors}
              target="_blank"
              rel="noopener noreferrer"
            >
              <Heart size={11} aria-hidden="true" />
              <span>{t.sponsorLabel}</span>
            </a>
          </div>
        </div>
      </footer>
    </div>
  );

  if (isDesktop) {
    if (!isOpen) return null;
    return (
      <aside className="filter-rail" aria-label={t.filtersLabel}>
        {railContent}
      </aside>
    );
  }

  if (!isOpen) return null;

  return (
    <dialog
      ref={dialogRef}
      className="rail-dialog"
      closedby="any"
      aria-label={t.filtersLabel}
    >
      <div className="rail-dialog-header">
        <h2>{t.filtersLabel}</h2>
        <button
          ref={closeRef}
          type="button"
          className="icon-btn"
          onClick={requestClose}
          aria-label={t.closePanel}
        >
          <X size={16} />
        </button>
      </div>
      {railContent}
    </dialog>
  );
}
