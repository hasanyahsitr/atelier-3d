import { useCallback, useState } from 'react';
import { Check, Copy, ExternalLink } from 'lucide-react';
import { formatBytes, formatNumber } from '../../i18n/translations';
import type { Lang } from '../../types/catalog';
import type { ApiStatsResponse } from './types';

interface RestReferenceSectionProps {
  lang: Lang;
  stats: ApiStatsResponse | null;
}

const ENDPOINTS = [
  {
    method: 'GET',
    path: '/api/stats',
    url: 'https://atelier.hasanyahsi.com/api/stats',
    descTr: 'Toplamlar, 10 arşiv, kategoriler ve uç nokta haritası.',
    descEn: 'Totals, 10 archives, category counts, and endpoint map.',
  },
  {
    method: 'GET',
    path: '/api/search',
    url: 'https://atelier.hasanyahsi.com/api/search?q=phoenix&animated=1&limit=10',
    descTr: 'Tüm 37.734 modelde başlık, ID, kit, lisans ve klip araması (kenar TSV indeksi).',
    descEn: 'Edge-indexed search across 37,734 models by title, ID, kit, license, and clip names.',
  },
  {
    method: 'GET',
    path: '/api/assets/{id}',
    url: 'https://atelier.hasanyahsi.com/api/assets/objv__phoenix-bird-844ba0cf',
    descTr: 'Tek model detayı + CDN URL + Three.js, R3F ve HTML kodları.',
    descEn: 'Single-asset metadata + CDN URLs + Three.js, R3F, and HTML snippets.',
  },
  {
    method: 'GET',
    path: '/api/assets?ids=...',
    url: 'https://atelier.hasanyahsi.com/api/assets?ids=abo__B000S6N026,gpoly__pond-5rf3yuzfjaw',
    descTr: 'Tek istekte 100 adede kadar toplu model detayı.',
    descEn: 'Batch lookup for up to 100 asset IDs in a single request.',
  },
  {
    method: 'GET',
    path: '/api/random',
    url: 'https://atelier.hasanyahsi.com/api/random?animated=1',
    descTr: 'İsteğe bağlı filtrelerle rastgele canlı 3D GLB model.',
    descEn: 'Returns a random live WebGL GLB asset matching optional filters.',
  },
  {
    method: 'POST',
    path: '/api/mcp',
    url: 'https://atelier.hasanyahsi.com/api/mcp',
    descTr: 'Streamable HTTP MCP sunucusu (JSON-RPC 2.0, 4 araç).',
    descEn: 'Streamable HTTP MCP endpoint (JSON-RPC 2.0, 4 tools).',
  },
  {
    method: 'GET',
    path: '/llms.txt',
    url: 'https://atelier.hasanyahsi.com/llms.txt',
    descTr: 'AI ajanları ve indeksleyiciler için düz metin keşif dosyası.',
    descEn: 'Plain-text discovery guide for AI agents and crawlers.',
  },
];

const QUERY_PARAMS = [
  { name: 'q', type: 'string', def: '""', noteTr: 'Anahtar kelime (boşlukla çoklu)', noteEn: 'Keywords (space-separated AND)' },
  { name: 'source', type: 'enum', def: 'all', noteTr: 'simready | kenney | smithsonian | quaternius | polyhaven | nasa | gso | abo | gpoly | objaverse', noteEn: 'simready | kenney | smithsonian | quaternius | polyhaven | nasa | gso | abo | gpoly | objaverse' },
  { name: 'license', type: 'enum', def: 'all', noteTr: 'cc0 | cc-by', noteEn: 'cc0 | cc-by' },
  { name: 'category', type: 'string', def: 'null', noteTr: 'Örn: 02, abo-seating, gpoly-animals, objv-characters', noteEn: 'e.g. 02, abo-seating, gpoly-animals, objv-characters' },
  { name: 'sub', type: 'string', def: 'null', noteTr: 'Alt kategori / paket / marka', noteEn: 'Subcategory / kit / brand filter' },
  { name: 'status', type: 'enum', def: 'all', noteTr: 'all | glb | usd', noteEn: 'all | glb | usd' },
  { name: 'sort', type: 'enum', def: 'featured', noteTr: 'featured | name_asc | size_asc | size_desc', noteEn: 'featured | name_asc | size_asc | size_desc' },
  { name: 'animated', type: '1 | true', def: 'false', noteTr: 'Yalnızca animasyonlu modeller (952)', noteEn: 'Only animated assets (952)' },
  { name: 'limit', type: '1–100', def: '20', noteTr: 'Sayfa başına kayıt', noteEn: 'Results per page' },
  { name: 'offset', type: 'number', def: '0', noteTr: 'Sayfalama başlangıcı', noteEn: 'Pagination offset' },
];

export function RestReferenceSection({ lang, stats }: RestReferenceSectionProps) {
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);

  const handleCopy = useCallback(async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedUrl(url);
      window.setTimeout(() => setCopiedUrl((prev) => (prev === url ? null : prev)), 1600);
    } catch {
      // ignore
    }
  }, []);

  return (
    <section id="rest" className="dev-section" aria-labelledby="rest-heading">
      <div className="dev-section-head">
        <div>
          <span className="dev-eyebrow">OPEN REST API · CORS *</span>
          <h2 id="rest-heading" className="dev-h2">
            {lang === 'tr' ? 'REST Uç Noktaları & Arşivler' : 'REST Reference & Archives'}
          </h2>
        </div>
        <p className="dev-section-desc">
          {lang === 'tr'
            ? 'Tüm uç noktalar kimlik doğrulama gerektirmez ve Access-Control-Allow-Origin: * ile sunulur.'
            : 'All endpoints are public, keyless, and served with Access-Control-Allow-Origin: *.'}
        </p>
      </div>

      <div className="dev-endpoints-list">
        {ENDPOINTS.map((ep) => (
          <div key={ep.path} className="dev-endpoint-row">
            <div className="dev-endpoint-left">
              <span className="dev-method">{ep.method}</span>
              <code className="dev-endpoint-path">{ep.path}</code>
              <span className="dev-endpoint-desc">{lang === 'tr' ? ep.descTr : ep.descEn}</span>
            </div>
            <div className="dev-endpoint-right">
              <button
                type="button"
                className="dev-copy-btn"
                onClick={() => void handleCopy(ep.url)}
              >
                {copiedUrl === ep.url ? <Check size={11} /> : <Copy size={11} />}
                <span>{copiedUrl === ep.url ? (lang === 'tr' ? 'Kopyalandı' : 'Copied') : 'URL'}</span>
              </button>
              {ep.method === 'GET' && (
                <a
                  href={ep.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="dev-copy-btn"
                >
                  <ExternalLink size={11} aria-hidden="true" />
                  <span>{lang === 'tr' ? 'Aç' : 'Open'}</span>
                </a>
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="dev-split-grid">
        <div className="dev-card">
          <div className="dev-card-bar">
            <h3 className="dev-card-title">
              {lang === 'tr' ? '/api/search Parametreleri' : '/api/search Query Params'}
            </h3>
          </div>
          <div className="dev-table-wrap">
            <table className="dev-table">
              <thead>
                <tr>
                  <th>Param</th>
                  <th>{lang === 'tr' ? 'Tür' : 'Type'}</th>
                  <th>{lang === 'tr' ? 'Varsayılan' : 'Default'}</th>
                  <th>{lang === 'tr' ? 'Açıklama' : 'Description'}</th>
                </tr>
              </thead>
              <tbody>
                {QUERY_PARAMS.map((qp) => (
                  <tr key={qp.name}>
                    <td><code>{qp.name}</code></td>
                    <td className="dev-mono-muted">{qp.type}</td>
                    <td className="dev-mono-muted">{qp.def}</td>
                    <td>{lang === 'tr' ? qp.noteTr : qp.noteEn}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="dev-card">
          <div className="dev-card-bar">
            <h3 className="dev-card-title">
              {lang === 'tr' ? 'Canlı Arşivler & Lisanslar' : 'Live Archives & Licenses'}
            </h3>
          </div>
          <div className="dev-table-wrap">
            <table className="dev-table">
              <thead>
                <tr>
                  <th>{lang === 'tr' ? 'Arşiv' : 'Archive'}</th>
                  <th>{lang === 'tr' ? 'Lisans' : 'License'}</th>
                  <th className="dev-num">{lang === 'tr' ? 'Model' : 'Models'}</th>
                  <th className="dev-num">GLB</th>
                </tr>
              </thead>
              <tbody>
                {(stats?.sources ?? []).map((src) => (
                  <tr key={src.id}>
                    <td>
                      <a href={src.repoUrl} target="_blank" rel="noopener noreferrer" className="dev-src-link">
                        {src.name}
                      </a>
                    </td>
                    <td>
                      <code>
                        {src.license === 'Public-Domain'
                          ? 'Public Domain'
                          : src.license === 'CC0-1.0'
                            ? 'CC0'
                            : src.license.replace(/-/g, ' ')}
                      </code>
                    </td>
                    <td className="dev-num">{formatNumber(src.count, lang)}</td>
                    <td className="dev-num">
                      {src.glbBytes > 0
                        ? formatBytes(src.glbBytes, lang)
                        : lang === 'tr'
                          ? 'Federe'
                          : 'Federated'}
                    </td>
                  </tr>
                ))}
                {!stats && (
                  <tr>
                    <td colSpan={4} className="dev-mono-muted">
                      {lang === 'tr' ? 'Yükleniyor…' : 'Loading…'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <p className="dev-card-foot-note">
            {lang === 'tr'
              ? 'Web GLB dosyaları EXT_meshopt_compression kullanır; Meshopt gerektirmeyen düz dosya için engineGlbUrl alanını kullanın.'
              : 'Web GLBs use EXT_meshopt_compression; use engineGlbUrl for plain uncompressed GLBs on Kenney, Smithsonian & Quaternius.'}
          </p>
        </div>
      </div>
    </section>
  );
}
