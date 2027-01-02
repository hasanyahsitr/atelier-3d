import { useEffect, useRef } from 'react';
import {
  Bookmark,
  HelpCircle,
  LayoutGrid,
  List,
  Moon,
  PanelLeft,
  PanelRight,
  Search,
  Shuffle,
  SlidersHorizontal,
  Sun,
  X,
} from 'lucide-react';
import { formatNumber, TRANSLATIONS } from '../../i18n/translations';
import type {
  Lang,
  LicenseFilter,
  SourceFilter,
  Theme,
  ViewMode,
} from '../../types/catalog';
import { AtelierLogo } from '../AtelierLogo/AtelierLogo';
import './CommandBar.css';

interface CommandBarProps {
  lang: Lang;
  onLangChange: (lang: Lang) => void;
  theme: Theme;
  onToggleTheme: () => void;
  totalCount: number;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  source: SourceFilter;
  license: LicenseFilter;
  onQuickFilter: (next: 'all' | 'cc0' | 'simready') => void;
  viewMode: ViewMode;
  onViewModeChange: (m: ViewMode) => void;
  collectionCount: number;
  onOpenCollection: () => void;
  onOpenCommandPalette: () => void;
  onOpenInfo: () => void;
  onPickRandom: () => void;
  railOpen: boolean;
  onToggleRail: () => void;
  inspectorOpen: boolean;
  onToggleInspector: () => void;
  isDesktopRail: boolean;
  isDesktopInspector: boolean;
  onResetAll: () => void;
  searchInputRef?: React.RefObject<HTMLInputElement | null>;
}

export function CommandBar({
  lang,
  onLangChange,
  theme,
  onToggleTheme,
  totalCount,
  searchQuery,
  onSearchChange,
  source,
  license,
  onQuickFilter,
  viewMode,
  onViewModeChange,
  collectionCount,
  onOpenCollection,
  onOpenCommandPalette,
  onOpenInfo,
  onPickRandom,
  railOpen,
  onToggleRail,
  inspectorOpen,
  onToggleInspector,
  isDesktopRail,
  isDesktopInspector,
  onResetAll,
  searchInputRef,
}: CommandBarProps) {
  const t = TRANSLATIONS[lang];
  const localRef = useRef<HTMLInputElement>(null);
  const inputRef = searchInputRef ?? localRef;
  const activeQuick =
    license === 'cc0' && source === 'all'
      ? 'cc0'
      : source === 'simready' && license === 'all'
        ? 'simready'
        : source === 'all' && license === 'all'
          ? 'all'
          : null;

  const shortcutRef = useRef('⌘K');
  useEffect(() => {
    if (typeof navigator !== 'undefined' && !/Mac|iPod|iPhone|iPad/i.test(navigator.platform)) {
      shortcutRef.current = 'Ctrl K';
    }
  }, []);

  return (
    <header className="command-bar">
      <div className="cmd-left">
        <button
          type="button"
          className={`icon-btn ${railOpen ? 'is-active' : ''}`}
          onClick={onToggleRail}
          aria-pressed={railOpen}
          aria-label={isDesktopRail ? t.toggleRail : t.filtersLabel}
          title={isDesktopRail ? t.toggleRail : t.filtersLabel}
        >
          {isDesktopRail ? <PanelLeft size={16} /> : <SlidersHorizontal size={15} />}
        </button>

        <button
          type="button"
          className="cmd-brand"
          onClick={onResetAll}
          aria-label={`${t.brandTitle} ${t.brandMarkSuffix} — ${formatNumber(totalCount, lang)}`}
        >
          <span className="cmd-brand-logo" aria-hidden="true">
            <AtelierLogo size={20} />
          </span>
          <span className="cmd-brand-name">{t.brandTitle}</span>
          <span className="cmd-brand-3d">{t.brandMarkSuffix}</span>
          <span className="cmd-brand-sep" aria-hidden="true">/</span>
          <span className="cmd-brand-count">{formatNumber(totalCount, lang)}</span>
        </button>
      </div>

      <div className="cmd-center">
        <div className="cmd-search-wrap">
          <Search size={14} className="cmd-search-icon" aria-hidden="true" />
          <input
            ref={inputRef}
            type="search"
            className="cmd-search-input"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={t.commandSearchPlaceholder}
            aria-label={t.searchLabel}
          />
          {searchQuery ? (
            <button
              type="button"
              className="cmd-search-clear"
              onClick={() => onSearchChange('')}
              aria-label={t.clearSearch}
            >
              <X size={13} />
            </button>
          ) : (
            <button
              type="button"
              className="cmd-kbd-trigger"
              onClick={onOpenCommandPalette}
              title={t.commandPaletteTitle}
              aria-label={t.commandPaletteTitle}
            >
              <kbd>{shortcutRef.current}</kbd>
            </button>
          )}
        </div>
      </div>

      <div className="cmd-right">
        <div className="cmd-seg cmd-hide-mobile" role="group" aria-label={t.licenseLabel}>
          {(
            [
              { key: 'all', label: t.statusAll },
              { key: 'cc0', label: t.quickCc0 },
              { key: 'simready', label: t.quickSimReady },
            ] as const
          ).map((entry) => (
            <button
              key={entry.key}
              type="button"
              className={`cmd-seg-btn ${activeQuick === entry.key ? 'is-active' : ''}`}
              aria-pressed={activeQuick === entry.key}
              onClick={() => onQuickFilter(entry.key)}
            >
              {entry.label}
            </button>
          ))}
        </div>

        <div className="cmd-seg" role="group" aria-label={t.viewGrid}>
          <button
            type="button"
            className={`cmd-seg-icon ${viewMode === 'grid' ? 'is-active' : ''}`}
            aria-pressed={viewMode === 'grid'}
            aria-label={t.viewGrid}
            title={t.viewGrid}
            onClick={() => onViewModeChange('grid')}
          >
            <LayoutGrid size={14} />
          </button>
          <button
            type="button"
            className={`cmd-seg-icon ${viewMode === 'list' ? 'is-active' : ''}`}
            aria-pressed={viewMode === 'list'}
            aria-label={t.viewList}
            title={t.viewList}
            onClick={() => onViewModeChange('list')}
          >
            <List size={14} />
          </button>
        </div>

        <button
          type="button"
          className="icon-btn cmd-hide-mobile"
          onClick={onPickRandom}
          aria-label={t.randomModel}
          title={`${t.randomModel} (R)`}
        >
          <Shuffle size={14} />
        </button>

        <button
          type="button"
          className="cmd-text-btn"
          onClick={onOpenCollection}
          aria-label={`${t.collection} (${collectionCount})`}
          title={t.collection}
        >
          <Bookmark size={14} aria-hidden="true" />
          <span className="cmd-hide-tablet">{t.collection}</span>
          {collectionCount > 0 && <span className="cmd-badge">{collectionCount}</span>}
        </button>

        <button
          type="button"
          className="icon-btn cmd-hide-mobile"
          onClick={onOpenInfo}
          aria-label={t.aboutTooltip}
          title={t.aboutTooltip}
        >
          <HelpCircle size={15} />
        </button>

        <button
          type="button"
          className="icon-btn"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? t.themeLight : t.themeDark}
          title={theme === 'dark' ? t.themeLight : t.themeDark}
        >
          {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
        </button>

        <div className="cmd-lang cmd-hide-mobile" role="group" aria-label="Language">
          <button
            type="button"
            className={`cmd-lang-btn ${lang === 'tr' ? 'is-active' : ''}`}
            aria-pressed={lang === 'tr'}
            onClick={() => onLangChange('tr')}
          >
            TR
          </button>
          <span aria-hidden="true" className="cmd-lang-sep">|</span>
          <button
            type="button"
            className={`cmd-lang-btn ${lang === 'en' ? 'is-active' : ''}`}
            aria-pressed={lang === 'en'}
            onClick={() => onLangChange('en')}
          >
            EN
          </button>
        </div>

        {isDesktopInspector && (
          <button
            type="button"
            className={`icon-btn ${inspectorOpen ? 'is-active' : ''}`}
            onClick={onToggleInspector}
            aria-pressed={inspectorOpen}
            aria-label={t.toggleInspector}
            title={t.toggleInspector}
          >
            <PanelRight size={16} />
          </button>
        )}
      </div>
    </header>
  );
}
