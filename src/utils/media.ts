import type {
  AssetSource,
  CatalogAsset,
  CatalogEndpoints,
  LicenseId,
  SourceMeta,
} from '../types/catalog';

const MEDIA_BASE = (import.meta.env.VITE_MEDIA_BASE_URL || '').trim().replace(/\/+$/, '');
const ZIP_BASE = (import.meta.env.VITE_ZIP_BASE_URL || '').trim().replace(/\/+$/, '');

let activeEndpoints: CatalogEndpoints = {
  glbBase: 'https://atelier-assets.hasanyahsi.com/glb/',
  thumbBase: 'https://atelier-assets.hasanyahsi.com/thumbs/',
  usdBase:
    'https://huggingface.co/datasets/nvidia/simready-assets/tree/c87614185fef57102b9c9dc1d44b5fa7a2a5d844/',
};

let sourceRegistry: Record<string, SourceMeta> = {};

const SHORT_LABEL_FALLBACK: Record<string, string> = {
  simready: 'SimReady',
  kenney: 'Kenney',
  smithsonian: 'Smithsonian',
  quaternius: 'Quaternius',
  polyhaven: 'Poly Haven',
  nasa: 'NASA 3D',
  gso: 'Google GSO',
  abo: 'Amazon ABO',
  gpoly: 'Google Poly',
  objaverse: 'Objaverse',
};

const MOBILE_LABEL_FALLBACK: Record<string, string> = {
  simready: 'SimReady',
  kenney: 'Kenney',
  smithsonian: 'SI',
  quaternius: 'Quat',
  polyhaven: 'PH',
  nasa: 'NASA',
  gso: 'GSO',
  abo: 'ABO',
  gpoly: 'Poly',
  objaverse: 'Objv',
};

export function setCatalogEndpoints(endpoints: CatalogEndpoints): void {
  activeEndpoints = endpoints;
}

export function setCatalogSources(sources: SourceMeta[]): void {
  const next: Record<string, SourceMeta> = {};
  for (const s of sources) next[s.id] = s;
  sourceRegistry = next;
}

export function getSourceMeta(source: AssetSource): SourceMeta | undefined {
  return sourceRegistry[source];
}

export function getSourceShortLabel(source: AssetSource): string {
  return sourceRegistry[source]?.shortName || SHORT_LABEL_FALLBACK[source] || source;
}

export function getSourceMobileShortLabel(source: AssetSource): string {
  return (
    sourceRegistry[source]?.mobileShortName ||
    MOBILE_LABEL_FALLBACK[source] ||
    getSourceShortLabel(source)
  );
}

export function isPublicDomainLicense(lic: LicenseId): boolean {
  return lic === 'CC0-1.0' || lic === 'Public-Domain' || lic === 'MIT';
}

export function isCcByLicense(lic: LicenseId): boolean {
  return lic.startsWith('CC-BY');
}

export function formatLicenseShort(lic: LicenseId): string {
  if (lic === 'Public-Domain') return 'PD';
  if (lic === 'CC0-1.0') return 'CC0';
  if (lic === 'MIT') return 'MIT';
  if (lic.startsWith('CC-BY-SA')) return 'CC BY-SA';
  return 'CC BY';
}

export function formatLicenseLabel(lic: LicenseId): string {
  if (lic === 'Public-Domain') return 'Public Domain';
  if (lic === 'CC0-1.0') return 'CC0 1.0';
  if (lic === 'CC-BY-4.0') return 'CC BY 4.0';
  if (lic === 'CC-BY-3.0') return 'CC BY 3.0';
  if (lic === 'CC-BY-SA-4.0') return 'CC BY-SA 4.0';
  if (lic === 'CC-BY-SA-3.0') return 'CC BY-SA 3.0';
  return lic;
}

export function hasOpaqueThumb(source: AssetSource): boolean {
  const meta = sourceRegistry[source];
  if (meta && typeof meta.opaqueThumb === 'boolean') return meta.opaqueThumb;
  return (
    source === 'kenney' ||
    source === 'smithsonian' ||
    source === 'quaternius' ||
    source === 'nasa' ||
    source === 'gso' ||
    source === 'abo' ||
    source === 'gpoly' ||
    source === 'objaverse'
  );
}

export function getAssetSource(asset: CatalogAsset): AssetSource {
  return asset.source ?? 'simready';
}

export function getAssetLicense(asset: CatalogAsset): LicenseId {
  if (asset.license) return asset.license;
  const src = getAssetSource(asset);
  return sourceRegistry[src]?.license ?? (src === 'simready' ? 'CC-BY-4.0' : 'CC0-1.0');
}

export function getAssetPrimaryBytes(asset: CatalogAsset): number {
  return asset.glbBytes ?? asset.zipBytes ?? 0;
}

function getAssetsOrigin(): string {
  if (MEDIA_BASE) return MEDIA_BASE;
  try {
    return new URL(activeEndpoints.glbBase).origin;
  } catch {
    return 'https://atelier-assets.hasanyahsi.com';
  }
}

export function getGlbUrl(asset: CatalogAsset): string | null {
  if (!asset.hasGlb) return null;
  const src = getAssetSource(asset);
  if (asset.glbPath) {
    if (/^(https?:)?\//i.test(asset.glbPath)) return asset.glbPath;
    const base = sourceRegistry[src]?.glbBaseUrl;
    if (base) {
      return `${base.replace(/\/+$/, '')}/${asset.glbPath.replace(/^\/+/, '')}`;
    }
  }
  if (src === 'kenney') {
    const stem = asset.id.replace(/^kenney__/, '');
    return `${getAssetsOrigin()}/kenney/glb/${encodeURIComponent(stem)}.glb`;
  }
  if (src === 'smithsonian') {
    const stem = asset.id.replace(/^si__/, '');
    return `${getAssetsOrigin()}/smithsonian/glb/${encodeURIComponent(stem)}.glb`;
  }
  if (src === 'quaternius') {
    const stem = asset.id.replace(/^quat__/, '');
    return `${getAssetsOrigin()}/quaternius/glb/${encodeURIComponent(stem)}.glb`;
  }
  if (MEDIA_BASE) return `${MEDIA_BASE}/glb/${encodeURIComponent(asset.id)}.glb`;
  return `${activeEndpoints.glbBase}${encodeURIComponent(asset.id)}.glb`;
}

export function getThumbUrl(asset: CatalogAsset): string | null {
  if (!asset.hasGlb) return null;
  const src = getAssetSource(asset);
  if (asset.thumbPath) {
    if (/^(https?:)?\//i.test(asset.thumbPath)) return asset.thumbPath;
    const base = sourceRegistry[src]?.thumbBaseUrl;
    if (base) {
      return `${base.replace(/\/+$/, '')}/${asset.thumbPath.replace(/^\/+/, '')}`;
    }
  }
  if (src === 'kenney') {
    const stem = asset.id.replace(/^kenney__/, '');
    return `${getAssetsOrigin()}/kenney/thumbs/${encodeURIComponent(stem)}.webp`;
  }
  if (src === 'smithsonian') {
    const stem = asset.id.replace(/^si__/, '');
    return `${getAssetsOrigin()}/smithsonian/thumbs/${encodeURIComponent(stem)}.webp`;
  }
  if (src === 'quaternius') {
    const stem = asset.id.replace(/^quat__/, '');
    return `${getAssetsOrigin()}/quaternius/thumbs/${encodeURIComponent(stem)}.webp`;
  }
  if (MEDIA_BASE) return `${MEDIA_BASE}/thumbs/${encodeURIComponent(asset.id)}.webp`;
  return `${activeEndpoints.thumbBase}${encodeURIComponent(asset.id)}.webp`;
}

export function getUsdUrl(asset: CatalogAsset): string | null {
  if (getAssetSource(asset) !== 'simready') return null;
  return `${activeEndpoints.usdBase}${encodeURIComponent(asset.id)}`;
}

export function getZipUrl(asset: CatalogAsset): string | null {
  if (getAssetSource(asset) !== 'simready' || !ZIP_BASE) return null;
  return `${ZIP_BASE}/zip/${encodeURIComponent(asset.id)}.zip`;
}

export function getEngineGlbUrl(asset: CatalogAsset): string | null {
  if (!asset.enginePath) return null;
  if (/^(https?:)?\//i.test(asset.enginePath)) return asset.enginePath;
  const src = getAssetSource(asset);
  const base =
    sourceRegistry[src]?.engineBaseUrl ||
    sourceRegistry[src]?.glbBaseUrl ||
    (src === 'kenney'
      ? 'https://huggingface.co/datasets/codepawl/kenney-glb/resolve/main/'
      : src === 'smithsonian'
        ? 'https://huggingface.co/datasets/codepawl/smithsonian-3d-glb/resolve/main/'
        : src === 'quaternius'
          ? 'https://huggingface.co/datasets/codepawl/quaternius-glb/resolve/main/'
          : src === 'nasa'
            ? 'https://huggingface.co/datasets/codepawl/nasa-3d-glb/resolve/main/'
            : src === 'gso'
              ? 'https://huggingface.co/datasets/codepawl/scanned-objects-glb/resolve/main/'
              : src === 'abo'
                ? 'https://huggingface.co/datasets/codepawl/abo-glb/resolve/main/'
                : src === 'gpoly'
                  ? 'https://huggingface.co/datasets/codepawl/google-poly-glb/resolve/main/'
                  : src === 'objaverse'
                    ? 'https://huggingface.co/datasets/codepawl/objaverse-clean-glb/resolve/main/'
                    : '');
  if (!base) return null;
  return `${base.replace(/\/+$/, '')}/${asset.enginePath.replace(/^\/+/, '')}`;
}

export function getCollisionGlbUrl(asset: CatalogAsset): string | null {
  if (!asset.collisionPath) return null;
  if (/^(https?:)?\//i.test(asset.collisionPath)) return asset.collisionPath;
  const src = getAssetSource(asset);
  const base =
    sourceRegistry[src]?.engineBaseUrl ||
    sourceRegistry[src]?.glbBaseUrl ||
    (src === 'smithsonian'
      ? 'https://huggingface.co/datasets/codepawl/smithsonian-3d-glb/resolve/main/'
      : src === 'nasa'
        ? 'https://huggingface.co/datasets/codepawl/nasa-3d-glb/resolve/main/'
        : src === 'gpoly'
          ? 'https://huggingface.co/datasets/codepawl/google-poly-glb/resolve/main/'
          : src === 'objaverse'
            ? 'https://huggingface.co/datasets/codepawl/objaverse-clean-glb/resolve/main/'
            : '');
  if (!base) return null;
  return `${base.replace(/\/+$/, '')}/${asset.collisionPath.replace(/^\/+/, '')}`;
}
