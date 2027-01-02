import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Copy, Download, ExternalLink, Loader2, Play, TriangleAlert } from 'lucide-react';
import { formatBytes } from '../../i18n/translations';
import type { Lang } from '../../types/catalog';
import type { ApiAssetItem, ApiSearchResponse } from './types';

interface ApiPlaygroundProps {
  lang: Lang;
}

type Mode = 'rest' | 'mcp' | 'asset';

interface PlaygroundResult {
  method: 'GET' | 'POST';
  path: string;
  status: number;
  ok: boolean;
  ms: number;
  curl: string;
  rawJson: string;
  items: ApiAssetItem[];
}

const PRESETS = [
  { label: 'Objaverse Phoenix (Anim)', q: 'phoenix', source: 'objaverse', license: 'all', animated: true, assetId: 'objv__phoenix-bird-844ba0cf' },
  { label: 'Amazon ABO', q: 'chair', source: 'abo', license: 'all', animated: false, assetId: 'abo__B07SHYRLMK' },
  { label: 'Google Poly', q: 'pond', source: 'gpoly', license: 'all', animated: false, assetId: 'gpoly__pond-5rf3yuzfjaw' },
  { label: 'Alien (Animated)', q: 'alien', source: 'quaternius', license: 'all', animated: true, assetId: 'quat__animatedalien__Alien' },
  { label: 'Poly Haven Chair', q: 'chair', source: 'polyhaven', license: 'cc0', animated: false, assetId: 'ph__ArmChair_01' },
  { label: 'NASA JWST', q: 'webb', source: 'nasa', license: 'all', animated: false, assetId: 'nasa__james-webb-space-telescope-a' },
];

export function ApiPlayground({ lang }: ApiPlaygroundProps) {
  const [mode, setMode] = useState<Mode>('rest');
  const [query, setQuery] = useState('alien');
  const [source, setSource] = useState('quaternius');
  const [license, setLicense] = useState('all');
  const [animated, setAnimated] = useState(true);
  const [limit, setLimit] = useState(6);
  const [assetId, setAssetId] = useState('quat__animatedalien__Alien');

  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PlaygroundResult | null>(null);
  const [copied, setCopied] = useState<'curl' | 'json' | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const didAutoRunRef = useRef(false);

  const runRequest = useCallback(
    async (override?: Partial<{ mode: Mode; q: string; source: string; license: string; animated: boolean; limit: number; assetId: string }>) => {
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;

      const m = override?.mode ?? mode;
      const q = override?.q ?? query;
      const src = override?.source ?? source;
      const lic = override?.license ?? license;
      const anim = override?.animated ?? animated;
      const lim = override?.limit ?? limit;
      const id = (override?.assetId ?? assetId).trim();

      const origin = typeof window !== 'undefined' ? window.location.origin : 'https://atelier.hasanyahsi.com';
      const t0 = performance.now();
      setRunning(true);
      setError(null);

      try {
        let method: 'GET' | 'POST' = 'GET';
        let path = '';
        let curl = '';
        let resp: Response;

        if (m === 'rest') {
          const sp = new URLSearchParams();
          if (q.trim()) sp.set('q', q.trim());
          if (src !== 'all') sp.set('source', src);
          if (lic !== 'all') sp.set('license', lic);
          if (anim) sp.set('animated', '1');
          sp.set('limit', String(lim));
          path = `/api/search?${sp.toString()}`;
          curl = `curl "${origin}${path}"`;
          resp = await fetch(path, { signal: ctrl.signal });
        } else if (m === 'asset') {
          const safeId = encodeURIComponent(id || 'quat__animatedalien__Alien');
          path = `/api/assets/${safeId}`;
          curl = `curl "${origin}${path}"`;
          resp = await fetch(path, { signal: ctrl.signal });
        } else {
          method = 'POST';
          path = '/api/mcp';
          const args: Record<string, unknown> = { limit: lim };
          if (q.trim()) args.query = q.trim();
          if (src !== 'all') args.source = src;
          if (lic !== 'all') args.license = lic;
          if (anim) args.animated = true;
          const payload = {
            jsonrpc: '2.0',
            id: 1,
            method: 'tools/call',
            params: { name: 'search_3d_assets', arguments: args },
          };
          const bodyStr = JSON.stringify(payload);
          curl = `curl -X POST "${origin}/api/mcp" -H "Content-Type: application/json" -d '${bodyStr}'`;
          resp = await fetch(path, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: bodyStr,
            signal: ctrl.signal,
          });
        }

        const data = await resp.json();
        const ms = Math.round(performance.now() - t0);
        let items: ApiAssetItem[] = [];
        if (m === 'rest' && resp.ok && Array.isArray((data as ApiSearchResponse).items)) {
          items = (data as ApiSearchResponse).items;
        } else if (m === 'asset' && resp.ok && data && typeof data === 'object' && 'id' in data) {
          items = [data as ApiAssetItem];
        } else if (m === 'mcp' && resp.ok) {
          const sc = (data as { result?: { structuredContent?: ApiSearchResponse } })?.result
            ?.structuredContent;
          if (sc && Array.isArray(sc.items)) items = sc.items;
        }

        setResult({
          method,
          path,
          status: resp.status,
          ok: resp.ok,
          ms,
          curl,
          rawJson: JSON.stringify(data, null, 2),
          items,
        });
      } catch (err) {
        if (ctrl.signal.aborted) return;
        setError(err instanceof Error ? err.message : 'Request failed');
      } finally {
        if (abortRef.current === ctrl) {
          setRunning(false);
        }
      }
    },
    [mode, query, source, license, animated, limit, assetId]
  );

  useEffect(() => {
    if (didAutoRunRef.current) return;
    didAutoRunRef.current = true;
    void runRequest();
  }, [runRequest]);

  useEffect(() => {
    return () => abortRef.current?.abort();
  }, []);

  const handleCopy = useCallback(async (kind: 'curl' | 'json', val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopied(kind);
      window.setTimeout(() => setCopied((prev) => (prev === kind ? null : prev)), 1600);
    } catch {
      // ignore
    }
  }, []);

  const applyPreset = (p: (typeof PRESETS)[number]) => {
    setQuery(p.q);
    setSource(p.source);
    setLicense(p.license);
    setAnimated(p.animated);
    setAssetId(p.assetId);
    void runRequest({
      q: p.q,
      source: p.source,
      license: p.license,
      animated: p.animated,
      assetId: p.assetId,
    });
  };

  return (
    <section id="playground" className="dev-section" aria-labelledby="playground-heading">
      <div className="dev-section-head">
        <div>
          <span className="dev-eyebrow">LIVE SANDBOX</span>
          <h2 id="playground-heading" className="dev-h2">
            {lang === 'tr' ? 'Canlı API & MCP Deneme Alanı' : 'Interactive API & MCP Playground'}
          </h2>
        </div>
        <p className="dev-section-desc">
          {lang === 'tr'
            ? 'Gerçek canlı uç noktalara anında istek atın; önizlemeleri ve JSON-RPC 2.0 yanıtını görün.'
            : 'Send real requests to production endpoints and inspect visual results plus raw JSON-RPC 2.0 payloads.'}
        </p>
      </div>

      <div className="dev-card">
        <div className="dev-card-bar">
          <div className="dev-tablist" role="tablist" aria-label="Playground mode">
            {(
              [
                { id: 'rest', label: 'REST /api/search' },
                { id: 'mcp', label: 'MCP tools/call' },
                { id: 'asset', label: 'GET /api/assets/:id' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={mode === item.id}
                className={`dev-tab ${mode === item.id ? 'is-active' : ''}`}
                onClick={() => {
                  setMode(item.id);
                  void runRequest({ mode: item.id });
                }}
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="dev-presets">
            {PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                className="dev-preset-chip"
                onClick={() => applyPreset(p)}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <form
          className="dev-pg-form"
          onSubmit={(e) => {
            e.preventDefault();
            void runRequest();
          }}
        >
          {mode === 'asset' ? (
            <label className="dev-field dev-field-grow">
              <span className="dev-field-label">Asset ID</span>
              <input
                type="text"
                className="dev-input"
                value={assetId}
                onChange={(e) => setAssetId(e.target.value)}
                placeholder="quat__animatedalien__Alien"
              />
            </label>
          ) : (
            <>
              <label className="dev-field dev-field-grow">
                <span className="dev-field-label">{lang === 'tr' ? 'Arama' : 'Query'}</span>
                <input
                  type="text"
                  className="dev-input"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="alien, apollo, chair…"
                />
              </label>

              <label className="dev-field">
                <span className="dev-field-label">{lang === 'tr' ? 'Kaynak' : 'Source'}</span>
                <select className="dev-select" value={source} onChange={(e) => setSource(e.target.value)}>
                  <option value="all">{lang === 'tr' ? 'Tümü' : 'All'}</option>
                  <option value="simready">SimReady</option>
                  <option value="kenney">Kenney 3D</option>
                  <option value="smithsonian">Smithsonian</option>
                  <option value="quaternius">Quaternius</option>
                  <option value="polyhaven">Poly Haven</option>
                  <option value="nasa">NASA 3D</option>
                  <option value="gso">Google GSO</option>
                  <option value="abo">Amazon ABO</option>
                  <option value="gpoly">Google Poly</option>
                  <option value="objaverse">Objaverse</option>
                </select>
              </label>

              <label className="dev-field">
                <span className="dev-field-label">{lang === 'tr' ? 'Lisans' : 'License'}</span>
                <select className="dev-select" value={license} onChange={(e) => setLicense(e.target.value)}>
                  <option value="all">{lang === 'tr' ? 'Tümü' : 'All'}</option>
                  <option value="cc0">CC0</option>
                  <option value="cc-by">CC BY 3.0 / 4.0</option>
                </select>
              </label>

              <label className="dev-field">
                <span className="dev-field-label">Limit</span>
                <select className="dev-select" value={limit} onChange={(e) => setLimit(Number(e.target.value))}>
                  <option value={6}>6</option>
                  <option value={12}>12</option>
                </select>
              </label>

              <label className="dev-checkbox-field">
                <input
                  type="checkbox"
                  checked={animated}
                  onChange={(e) => setAnimated(e.target.checked)}
                />
                <span>{lang === 'tr' ? 'Animasyonlu' : 'Animated'}</span>
              </label>
            </>
          )}

          <button type="submit" className="btn-primary dev-run-btn" disabled={running}>
            {running ? <Loader2 size={14} className="dev-spin" aria-hidden="true" /> : <Play size={13} fill="currentColor" aria-hidden="true" />}
            <span>{lang === 'tr' ? 'Çalıştır' : 'Run Request'}</span>
          </button>
        </form>

        {error && (
          <div className="dev-error" role="alert">
            <TriangleAlert size={14} aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {result && (
          <div className="dev-pg-output">
            <div className="dev-pg-status-bar">
              <div className="dev-pg-req">
                <span className="dev-method">{result.method}</span>
                <code className="dev-pg-path">{result.path}</code>
              </div>
              <div className="dev-pg-meta">
                <span className={`dev-status-pill ${result.ok ? 'is-ok' : 'is-err'}`}>
                  {result.status} {result.ok ? 'OK' : 'ERR'}
                </span>
                <span className="dev-latency">{result.ms} ms</span>
                <button
                  type="button"
                  className="dev-copy-btn"
                  onClick={() => void handleCopy('curl', result.curl)}
                >
                  {copied === 'curl' ? <Check size={11} /> : <Copy size={11} />}
                  <span>{copied === 'curl' ? (lang === 'tr' ? 'Kopyalandı' : 'Copied') : 'curl'}</span>
                </button>
                <button
                  type="button"
                  className="dev-copy-btn"
                  onClick={() => void handleCopy('json', result.rawJson)}
                >
                  {copied === 'json' ? <Check size={11} /> : <Copy size={11} />}
                  <span>{copied === 'json' ? (lang === 'tr' ? 'Kopyalandı' : 'Copied') : 'JSON'}</span>
                </button>
              </div>
            </div>

            {result.items.length > 0 && (
              <div className="dev-result-grid">
                {result.items.map((item) => (
                  <article key={item.id} className="dev-result-tile">
                    <div className="dev-result-thumb" data-source={item.source}>
                      {item.thumbUrl && (
                        <img src={item.thumbUrl} alt={item.title} loading="eager" decoding="async" />
                      )}
                    </div>
                    <div className="dev-result-body">
                      <h3 className="dev-result-title">{item.title}</h3>
                      <p className="dev-result-meta">
                        {item.license === 'Public-Domain'
                          ? 'PD'
                          : item.license === 'CC0-1.0'
                            ? 'CC0'
                            : 'CC BY'}{' '}
                        · {item.source} ·{' '}
                        {item.glbBytes > 0
                          ? formatBytes(item.glbBytes, lang)
                          : item.tris
                            ? `${item.tris.toLocaleString('en-US')} tris`
                            : 'GLB'}
                        {item.animated && item.clips.length > 0 ? ` · ${item.clips.length} clips` : ''}
                      </p>
                      <div className="dev-result-actions">
                        <a
                          href={item.viewerUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="dev-mini-link"
                        >
                          <ExternalLink size={10} aria-hidden="true" />
                          <span>3D</span>
                        </a>
                        {item.glbUrl && (
                          <a
                            href={item.glbUrl}
                            download={`${item.id}.glb`}
                            className="dev-mini-link"
                          >
                            <Download size={10} aria-hidden="true" />
                            <span>GLB</span>
                          </a>
                        )}
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}

            <pre className="dev-code-block dev-json-block">
              <code>{result.rawJson}</code>
            </pre>
          </div>
        )}
      </div>
    </section>
  );
}
