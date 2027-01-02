import { useCallback, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { TRANSLATIONS } from '../../i18n/translations';
import type { Lang } from '../../types/catalog';
import './DevSnippetBox.css';

interface DevSnippetBoxProps {
  glbUrl: string;
  engineGlbUrl?: string | null;
  assetTitle: string;
  lang: Lang;
}

type SnippetTab = 'three' | 'r3f' | 'html' | 'url';

const TAB_ITEMS: Array<{ id: SnippetTab; label: string }> = [
  { id: 'three', label: 'Three.js' },
  { id: 'r3f', label: 'R3F' },
  { id: 'html', label: 'HTML' },
  { id: 'url', label: 'URL' },
];

export function DevSnippetBox({ glbUrl, engineGlbUrl, assetTitle, lang }: DevSnippetBoxProps) {
  const t = TRANSLATIONS[lang];
  const [tab, setTab] = useState<SnippetTab>('three');
  const [copied, setCopied] = useState<'code' | 'url' | null>(null);

  const safeTitle = assetTitle.replace(/"/g, '&quot;');

  const snippets: Record<SnippetTab, string> = {
    three: `import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const gltf = await loader.loadAsync('${glbUrl}');
scene.add(gltf.scene);`,
    r3f: `import { useGLTF } from '@react-three/drei';

export function Model(props) {
  const { scene } = useGLTF('${glbUrl}');
  return <primitive object={scene} {...props} />;
}`,
    html: `<model-viewer src="${glbUrl}" alt="${safeTitle}" camera-controls auto-rotate ar></model-viewer>`,
    url: engineGlbUrl
      ? `${glbUrl}\n# Plain Engine GLB (no meshopt)\n${engineGlbUrl}`
      : glbUrl,
  };

  const activeCode = snippets[tab];

  const handleCopy = useCallback(async (kind: 'code' | 'url', value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(kind);
      window.setTimeout(() => setCopied((prev) => (prev === kind ? null : prev)), 1600);
    } catch {
      // ignore clipboard errors
    }
  }, []);

  return (
    <div className="detail-block dev-snippet-box">
      <div className="detail-block-head">
        <span className="detail-label">{t.devSnippetLabel}</span>
        <div className="detail-btn-row">
          <button
            type="button"
            className="detail-copy-btn"
            onClick={() => handleCopy('url', glbUrl)}
          >
            {copied === 'url' ? <Check size={10} /> : <Copy size={10} />}
            <span>{copied === 'url' ? t.copied : t.copyGlbUrl}</span>
          </button>
          <button
            type="button"
            className="detail-copy-btn"
            onClick={() => handleCopy('code', tab === 'url' ? glbUrl : activeCode)}
          >
            {copied === 'code' ? <Check size={10} /> : <Copy size={10} />}
            <span>{copied === 'code' ? t.copied : t.copyCode}</span>
          </button>
        </div>
      </div>

      <div className="dev-snippet-tabs" role="tablist" aria-label={t.devSnippetLabel}>
        {TAB_ITEMS.map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              className={`dev-snippet-tab ${active ? 'is-active' : ''}`}
              onClick={() => setTab(item.id)}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      <div role="tabpanel" className="dev-snippet-panel">
        <pre className="dev-snippet-pre">
          <code>{activeCode}</code>
        </pre>
      </div>
    </div>
  );
}
