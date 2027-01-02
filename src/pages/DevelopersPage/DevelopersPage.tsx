import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Check, Copy, ExternalLink, Globe, Heart, Moon, Sun } from 'lucide-react';
import { AtelierLogo } from '../../components/AtelierLogo/AtelierLogo';
import { AUTHOR_LINKS } from '../../config/author';
import { formatBytes, formatNumber } from '../../i18n/translations';
import type { Lang, Theme } from '../../types/catalog';
import { handleSpaLinkClick } from '../../utils/navigation';
import { runViewTransition } from '../../utils/topLayer';
import { ApiPlayground } from './ApiPlayground';
import { McpSetupSection } from './McpSetupSection';
import { RestReferenceSection } from './RestReferenceSection';
import type { ApiStatsResponse } from './types';
import './DevelopersPage.css';

const STORAGE_LANG_KEY = 'atelier_lang_v4';
const STORAGE_THEME_KEY = 'atelier_theme_v4';
const MCP_URL = 'https://atelier.hasanyahsi.com/api/mcp';

function readInitialLang(): Lang {
  if (typeof window !== 'undefined') {
    const raw = new URLSearchParams(window.location.search).get('lang');
    if (raw === 'tr' || raw === 'en') return raw;
    try {
      const saved = window.localStorage.getItem(STORAGE_LANG_KEY);
      if (saved === 'tr' || saved === 'en') return saved;
    } catch {
      // ignore
    }
    if (navigator.language?.toLowerCase().startsWith('tr')) return 'tr';
  }
  return 'en';
}

function readInitialTheme(): Theme {
  if (typeof window !== 'undefined') {
    try {
      const saved = window.localStorage.getItem(STORAGE_THEME_KEY);
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {
      // ignore
    }
  }
  return 'light';
}

export function DevelopersPage() {
  const [lang, setLangState] = useState<Lang>(readInitialLang);
  const [theme, setThemeState] = useState<Theme>(readInitialTheme);
  const [stats, setStats] = useState<ApiStatsResponse | null>(null);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [copiedMcp, setCopiedMcp] = useState(false);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = lang === 'tr' ? 'ATELIER 3D — API & MCP Dokümantasyonu' : 'ATELIER 3D — API & MCP Portal';
  }, [lang]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', theme === 'light' ? '#FFFFFF' : '#141518');
    }
  }, [theme]);

  useEffect(() => {
    const ctrl = new AbortController();
    const t0 = performance.now();
    fetch('/api/stats', { signal: ctrl.signal })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<ApiStatsResponse>;
      })
      .then((data) => {
        setStats(data);
        setLatencyMs(Math.round(performance.now() - t0));
      })
      .catch(() => {
        // leave stats null cleanly; playground shows live state
      });
    return () => ctrl.abort();
  }, []);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    try {
      window.localStorage.setItem(STORAGE_LANG_KEY, next);
    } catch {
      // ignore
    }
  }, []);

  const toggleTheme = useCallback(() => {
    runViewTransition(() => {
      setThemeState((prev) => {
        const next: Theme = prev === 'light' ? 'dark' : 'light';
        document.documentElement.dataset.theme = next;
        try {
          window.localStorage.setItem(STORAGE_THEME_KEY, next);
        } catch {
          // ignore
        }
        return next;
      });
    });
  }, []);

  const handleCopyMcp = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(MCP_URL);
      setCopiedMcp(true);
      window.setTimeout(() => setCopiedMcp(false), 1600);
    } catch {
      // ignore
    }
  }, []);

  const totalAssets = stats?.totals.assets ?? 37734;
  const cc0Count = stats?.totals.cc0Count ?? 9516;
  const animCount = stats?.totals.animatedCount ?? 952;
  const glbBytes = stats?.totals.glbBytes ?? 8863976608;

  return (
    <div className="dev-shell">
      <a href="#dev-main" className="skip-link">
        {lang === 'tr' ? 'İçeriğe geç' : 'Skip to content'}
      </a>

      <header className="dev-topbar">
        <div className="dev-topbar-left">
          <a
            href="/"
            className="dev-brand"
            onClick={(e) => handleSpaLinkClick(e, '/')}
          >
            <AtelierLogo size={20} />
            <span className="dev-brand-name">ATELIER</span>
            <span className="dev-brand-tag">API &amp; MCP</span>
          </a>

          <a
            href="/"
            className="dev-back-link"
            onClick={(e) => handleSpaLinkClick(e, '/')}
          >
            <ArrowLeft size={13} aria-hidden="true" />
            <span>{lang === 'tr' ? 'Stüdyo' : 'Studio'}</span>
          </a>
        </div>

        <nav className="dev-topbar-nav" aria-label="Page sections">
          <a href="#mcp">MCP</a>
          <a href="#playground">Playground</a>
          <a href="#rest">REST</a>
          <a href="/llms.txt" target="_blank" rel="noopener noreferrer">
            llms.txt
          </a>
        </nav>

        <div className="dev-topbar-right">
          <button
            type="button"
            className="icon-btn"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Light theme' : 'Dark theme'}
            title={theme === 'dark' ? 'Light theme' : 'Dark theme'}
          >
            {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
          </button>
          <div className="dev-lang" role="group" aria-label="Language">
            <button
              type="button"
              className={`dev-lang-btn ${lang === 'tr' ? 'is-active' : ''}`}
              aria-pressed={lang === 'tr'}
              onClick={() => setLang('tr')}
            >
              TR
            </button>
            <span aria-hidden="true" className="dev-lang-sep">|</span>
            <button
              type="button"
              className={`dev-lang-btn ${lang === 'en' ? 'is-active' : ''}`}
              aria-pressed={lang === 'en'}
              onClick={() => setLang('en')}
            >
              EN
            </button>
          </div>
        </div>
      </header>

      <main id="dev-main" className="dev-container">
        <section className="dev-hero">
          <div className="dev-hero-top">
            <span className="dev-eyebrow">
              {lang === 'tr'
                ? 'AÇIK 3D KATALOG API & REMOTE MCP'
                : 'OPEN 3D CATALOG API & REMOTE MCP'}
            </span>
            <h1 className="dev-h1">
              {lang === 'tr'
                ? 'AI Ajanları & Geliştiriciler İçin 3D Erişim'
                : '3D Assets for Developers & AI Agents'}
            </h1>
            <p className="dev-lead">
              {lang === 'tr'
                ? `${formatNumber(totalAssets, lang)} açık kaynak GLB model (${formatNumber(cc0Count, lang)} CC0, ${formatNumber(animCount, lang)} animasyonlu). Anahtarsız REST API ve Streamable HTTP MCP ile doğrudan arama yapın, CDN bağlantısı ve kod parçacığı alın.`
                : `${formatNumber(totalAssets, lang)} open-source GLB models (${formatNumber(cc0Count, lang)} CC0, ${formatNumber(animCount, lang)} animated). Keyless REST API and Streamable HTTP MCP returning verified CDN URLs and code snippets.`}
            </p>
          </div>

          <div className="dev-endpoint-hero-bar">
            <div className="dev-endpoint-hero-info">
              <span className="dev-live-dot" aria-hidden="true" />
              <span className="dev-hero-label">REMOTE MCP</span>
              <code className="dev-hero-url">{MCP_URL}</code>
            </div>
            <div className="dev-endpoint-hero-actions">
              {latencyMs !== null && <span className="dev-latency">{latencyMs} ms</span>}
              <button type="button" className="btn-primary dev-hero-copy" onClick={() => void handleCopyMcp()}>
                {copiedMcp ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                <span>{copiedMcp ? (lang === 'tr' ? 'Kopyalandı' : 'Copied') : (lang === 'tr' ? 'URL Kopyala' : 'Copy URL')}</span>
              </button>
            </div>
          </div>

          <dl className="dev-stat-strip">
            <div className="dev-stat-cell">
              <dt>{lang === 'tr' ? 'Toplam Model' : 'Total Models'}</dt>
              <dd>{formatNumber(totalAssets, lang)}</dd>
            </div>
            <div className="dev-stat-cell">
              <dt>{lang === 'tr' ? 'CC0 Kamu Malı' : 'CC0 Public Domain'}</dt>
              <dd>{formatNumber(cc0Count, lang)}</dd>
            </div>
            <div className="dev-stat-cell">
              <dt>{lang === 'tr' ? 'Animasyonlu' : 'Animated'}</dt>
              <dd>{formatNumber(animCount, lang)}</dd>
            </div>
            <div className="dev-stat-cell">
              <dt>{lang === 'tr' ? 'GLB Arşivi' : 'GLB Archive'}</dt>
              <dd>{formatBytes(glbBytes, lang)}</dd>
            </div>
          </dl>
        </section>

        <McpSetupSection lang={lang} mcpUrl={MCP_URL} />
        <ApiPlayground lang={lang} />
        <RestReferenceSection lang={lang} stats={stats} />

        <footer className="dev-footer">
          <div className="dev-footer-left">
            <a href="/" onClick={(e) => handleSpaLinkClick(e, '/')}>
              <ArrowLeft size={12} aria-hidden="true" />
              <span>{lang === 'tr' ? 'Stüdyoya Dön' : 'Back to Studio'}</span>
            </a>
            <span aria-hidden="true">·</span>
            <a href="/llms.txt" target="_blank" rel="noopener noreferrer">
              <span>llms.txt</span>
              <ExternalLink size={11} aria-hidden="true" />
            </a>
          </div>

          <div className="dev-footer-right">
            <a href={AUTHOR_LINKS.website} target="_blank" rel="noopener noreferrer">
              <Globe size={12} aria-hidden="true" />
              <span>{AUTHOR_LINKS.websiteLabel}</span>
            </a>
            <a href={AUTHOR_LINKS.githubRepo} target="_blank" rel="noopener noreferrer">
              <span>GitHub</span>
            </a>
            <a href={AUTHOR_LINKS.sponsors} target="_blank" rel="noopener noreferrer">
              <Heart size={12} aria-hidden="true" />
              <span>Sponsors</span>
            </a>
          </div>
        </footer>
      </main>
    </div>
  );
}
