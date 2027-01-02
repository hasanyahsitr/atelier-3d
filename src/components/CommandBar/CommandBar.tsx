import { useEffect, useRef } from 'react';
import {
  Bookmark,
  HelpCircle,
  Moon,
  Search,
  Shuffle,
  Sun,
  X,
} from 'lucide-react';
import { formatNumber, TRANSLATIONS } from '../../i18n/translations';
import type { Lang, Theme } from '../../types/catalog';
import { handleSpaLinkClick } from '../../utils/navigation';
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
  collectionCount: number;
  onOpenCollection: () => void;
  onOpenCommandPalette: () => void;
  onOpenInfo: () => void;
  onPickRandom: () => void;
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
  collectionCount,
  onOpenCollection,
  onOpenCommandPalette,
  onOpenInfo,
  onPickRandom,
  onResetAll,
  searchInputRef,
}: CommandBarProps) {
  const t = TRANSLATIONS[lang];
  const localRef = useRef<HTMLInputElement>(null);
  const inputRef = searchInputRef ?? localRef;

  const shortcutRef = useRef('⌘K');
  useEffect(() => {
    if (typeof navigator !== 'undefined' && !/Mac|iPod|iPhone|iPad/i.test(navigator.platform)) {
      shortcutRef.current = 'Ctrl K';
    }
  }, []);

  return (
    <header className="command-bar">
      <div className="cmd-inner">
        <div className="cmd-left">
          <button
            type="button"
            className="cmd-brand"
            onClick={onResetAll}
            aria-label={`${t.brandTitle} ${t.brandMarkSuffix} — ${formatNumber(totalCount, lang)}`}
          >
            <span className="cmd-brand-logo" aria-hidden="true">
              <AtelierLogo size={21} />
            </span>
            <span className="cmd-brand-name">{t.brandTitle}</span>
            <span className="cmd-brand-3d">{t.brandMarkSuffix}</span>
          </button>
        </div>

        <div className="cmd-center">
          <div className="cmd-search-wrap">
            <Search size={15} className="cmd-search-icon" aria-hidden="true" />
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
                <X size={14} />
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
          <a
            href="/developers"
            className="cmd-nav-link cmd-hide-mobile"
            onClick={(e) => handleSpaLinkClick(e, '/developers')}
          >
            API / MCP
          </a>

          <button
            type="button"
            className="icon-btn cmd-hide-mobile"
            onClick={onPickRandom}
            aria-label={t.randomModel}
            title={`${t.randomModel} (R)`}
          >
            <Shuffle size={15} />
          </button>

          <button
            type="button"
            className="cmd-text-btn"
            onClick={onOpenCollection}
            aria-label={`${t.collection} (${collectionCount})`}
            title={t.collection}
          >
            <Bookmark size={15} aria-hidden="true" />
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
        </div>
      </div>
    </header>
  );
}
