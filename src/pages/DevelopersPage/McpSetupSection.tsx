import { useCallback, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import type { Lang } from '../../types/catalog';

interface McpSetupSectionProps {
  lang: Lang;
  mcpUrl: string;
}

type ClientTab = 'cursor' | 'claude' | 'antigravity' | 'stdio';

interface ToolDoc {
  name: string;
  descTr: string;
  descEn: string;
  params: Array<{ name: string; type: string; required?: boolean; noteTr: string; noteEn: string }>;
}

const TOOL_DOCS: ToolDoc[] = [
  {
    name: 'search_3d_assets',
    descTr: 'Tüm 10 arşivde anahtar kelime, kaynak, lisans, sıralama ve animasyon durumuna göre model arar.',
    descEn: 'Search across all 10 archives by keyword, source, license, sort order, and animation flag.',
    params: [
      { name: 'query', type: 'string', noteTr: 'Başlık, ID, kit, marka veya klip adı', noteEn: 'Title, ID, kit, brand, or clip name' },
      { name: 'source', type: 'enum', noteTr: 'simready | kenney | smithsonian | quaternius | polyhaven | nasa | gso | abo | gpoly | objaverse', noteEn: 'simready | kenney | smithsonian | quaternius | polyhaven | nasa | gso | abo | gpoly | objaverse' },
      { name: 'license', type: 'enum', noteTr: 'cc0 | cc-by', noteEn: 'cc0 | cc-by' },
      { name: 'animated', type: 'boolean', noteTr: 'Sadece glTF animasyonlu modeller (952)', noteEn: 'Only models with glTF animation clips (952)' },
      { name: 'sort', type: 'enum', noteTr: 'featured | name_asc | size_asc | size_desc', noteEn: 'featured | name_asc | size_asc | size_desc' },
      { name: 'limit', type: '1–50', noteTr: 'Varsayılan: 10', noteEn: 'Default: 10' },
    ],
  },
  {
    name: 'get_3d_asset',
    descTr: 'Tek modelin CDN GLB URL’sini, düz Engine/Collision bağlantılarını, lisans metnini ve Three.js/R3F/HTML kodunu döner.',
    descEn: 'Returns CDN GLB URL, plain Engine/Collision links, attribution, and Three.js/R3F/HTML snippets.',
    params: [
      { name: 'id', type: 'string', required: true, noteTr: 'Örn: objv__phoenix-bird-844ba0cf, abo__B000S6N026, ph__ArmChair_01', noteEn: 'e.g. objv__phoenix-bird-844ba0cf, abo__B000S6N026, ph__ArmChair_01' },
    ],
  },
  {
    name: 'list_3d_sources',
    descTr: 'Katalog toplamlarını, 10 arşivi, lisansları, animasyon sayılarını (952) ve kategori kimliklerini listeler.',
    descEn: 'Lists catalog totals, all 10 archives, licenses, animated counts (952), and category IDs.',
    params: [],
  },
  {
    name: 'random_3d_asset',
    descTr: 'İsteğe bağlı filtrelerle rastgele bir 3D GLB model ve hazır kod parçacıkları döndürür.',
    descEn: 'Picks a random 3D GLB asset with optional filters and ready-to-paste code snippets.',
    params: [
      { name: 'source', type: 'enum', noteTr: 'İsteğe bağlı arşiv filtresi', noteEn: 'Optional source filter' },
      { name: 'license', type: 'enum', noteTr: 'cc0 | cc-by', noteEn: 'cc0 | cc-by' },
      { name: 'animated', type: 'boolean', noteTr: 'Animasyonlu model seç', noteEn: 'Pick animated model only' },
    ],
  },
];

export function McpSetupSection({ lang, mcpUrl }: McpSetupSectionProps) {
  const [tab, setTab] = useState<ClientTab>('cursor');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const remoteJson = JSON.stringify(
    {
      mcpServers: {
        'atelier-3d': {
          url: mcpUrl,
        },
      },
    },
    null,
    2
  );

  const claudeCli = `claude mcp add --transport http atelier-3d ${mcpUrl}`;

  const stdioJson = JSON.stringify(
    {
      mcpServers: {
        'atelier-3d': {
          command: 'node',
          args: ['/path/to/atelier-3d/mcp/atelier-3d-mcp.mjs'],
        },
      },
    },
    null,
    2
  );

  const tabMeta: Record<ClientTab, { label: string; hint: string; code: string; copyValue: string }> = {
    cursor: {
      label: 'Cursor',
      hint:
        lang === 'tr'
          ? 'Proje içinde .cursor/mcp.json veya genel ~/.cursor/mcp.json dosyasına ekleyin.'
          : 'Add to .cursor/mcp.json in your project or global ~/.cursor/mcp.json.',
      code: remoteJson,
      copyValue: remoteJson,
    },
    claude: {
      label: 'Claude',
      hint:
        lang === 'tr'
          ? 'Claude Code CLI ile tek komutta ekleyin veya JSON ayarını kullanın.'
          : 'Add in one command via Claude Code CLI, or paste the remote HTTP JSON config.',
      code: `${claudeCli}\n\n${remoteJson}`,
      copyValue: claudeCli,
    },
    antigravity: {
      label: 'Antigravity',
      hint:
        lang === 'tr'
          ? 'MCP yapılandırmasına uzak Streamable HTTP sunucusu olarak ekleyin.'
          : 'Register as a remote Streamable HTTP server in your MCP configuration.',
      code: remoteJson,
      copyValue: remoteJson,
    },
    stdio: {
      label: lang === 'tr' ? 'Stdio (Yerel)' : 'Stdio (Local)',
      hint:
        lang === 'tr'
          ? 'Node.js 20+ ile sıfır bağımlılıklı yerel köprü (mcp/atelier-3d-mcp.mjs).'
          : 'Zero-dependency local bridge for stdio-only hosts (Node.js 20+, mcp/atelier-3d-mcp.mjs).',
      code: stdioJson,
      copyValue: stdioJson,
    },
  };

  const handleCopy = useCallback(async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1600);
    } catch {
      // ignore clipboard errors
    }
  }, []);

  const current = tabMeta[tab];

  return (
    <section id="mcp" className="dev-section" aria-labelledby="mcp-heading">
      <div className="dev-section-head">
        <div>
          <span className="dev-eyebrow">STREAMABLE HTTP · JSON-RPC 2.0</span>
          <h2 id="mcp-heading" className="dev-h2">
            {lang === 'tr' ? 'MCP Kurulumu & Araçlar' : 'MCP Setup & Tools'}
          </h2>
        </div>
        <p className="dev-section-desc">
          {lang === 'tr'
            ? 'API anahtarı veya paket kurulumu olmadan Cursor, Claude ve Antigravity ajanlarını doğrudan kataloğa bağlayın.'
            : 'Connect Cursor, Claude, and Antigravity agents directly to the catalog — zero API keys or installs required.'}
        </p>
      </div>

      <div className="dev-card">
        <div className="dev-card-bar">
          <div className="dev-tablist" role="tablist" aria-label="MCP client">
            {(Object.keys(tabMeta) as ClientTab[]).map((id) => {
              const active = tab === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className={`dev-tab ${active ? 'is-active' : ''}`}
                  onClick={() => setTab(id)}
                >
                  {tabMeta[id].label}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            className="dev-copy-btn"
            onClick={() => void handleCopy(tab, current.copyValue)}
          >
            {copiedKey === tab ? <Check size={12} aria-hidden="true" /> : <Copy size={12} aria-hidden="true" />}
            <span>
              {copiedKey === tab
                ? lang === 'tr'
                  ? 'Kopyalandı'
                  : 'Copied'
                : tab === 'claude'
                  ? lang === 'tr'
                    ? 'CLI Kopyala'
                    : 'Copy CLI'
                  : lang === 'tr'
                    ? 'Kopyala'
                    : 'Copy'}
            </span>
          </button>
        </div>

        <div role="tabpanel" className="dev-card-body">
          <p className="dev-card-hint">{current.hint}</p>
          <pre className="dev-code-block">
            <code>{current.code}</code>
          </pre>
        </div>
      </div>

      <div className="dev-tools-grid">
        {TOOL_DOCS.map((tool) => (
          <article key={tool.name} className="dev-tool-card">
            <header className="dev-tool-head">
              <code className="dev-tool-name">{tool.name}</code>
              <span className="dev-micro-badge">TOOL</span>
            </header>
            <p className="dev-tool-desc">{lang === 'tr' ? tool.descTr : tool.descEn}</p>
            {tool.params.length > 0 ? (
              <dl className="dev-param-list">
                {tool.params.map((p) => (
                  <div key={p.name} className="dev-param-row">
                    <dt>
                      <code>{p.name}</code>
                      <span className="dev-param-type">{p.type}</span>
                      {p.required && (
                        <span className="dev-param-req">
                          {lang === 'tr' ? 'zorunlu' : 'required'}
                        </span>
                      )}
                    </dt>
                    <dd>{lang === 'tr' ? p.noteTr : p.noteEn}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="dev-param-none">
                {lang === 'tr' ? 'Parametre almaz.' : 'No arguments required.'}
              </p>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}
