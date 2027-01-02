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

let sourceRegistry: Partial<Record<AssetSource, SourceMeta>> = {};

export function setCatalogEndpoints(endpoints: CatalogEndpoints): void {
  activeEndpoints = endpoints;
}

export function setCatalogSources(sources: SourceMeta[]): void {
  const next: Partial<Record<AssetSource, SourceMeta>> = {};
  for (const s of sources) next[s.id] = s;
  sourceRegistry = next;
}

export function getAssetSource(asset: CatalogAsset): AssetSource {
  return asset.source ?? 'simready';
}

export function getAssetLicense(asset: CatalogAsset): LicenseId {
  if (asset.license) return asset.license;
  return getAssetSource(asset) === 'simready' ? 'CC-BY-4.0' : 'CC0-1.0';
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
  const src = getAssetSource(asset);
  const base =
    sourceRegistry[src]?.engineBaseUrl ||
    (src === 'kenney'
      ? 'https://huggingface.co/datasets/codepawl/kenney-glb/resolve/main/'
      : src === 'smithsonian'
        ? 'https://huggingface.co/datasets/codepawl/smithsonian-3d-glb/resolve/main/'
        : src === 'quaternius'
          ? 'https://huggingface.co/datasets/codepawl/quaternius-glb/resolve/main/'
          : '');
  if (!base) return null;
  return `${base.replace(/\/+$/, '')}/${asset.enginePath.replace(/^\/+/, '')}`;
}

export function getCollisionGlbUrl(asset: CatalogAsset): string | null {
  if (!asset.collisionPath) return null;
  const src = getAssetSource(asset);
  const base =
    sourceRegistry[src]?.engineBaseUrl ||
    (src === 'smithsonian'
      ? 'https://huggingface.co/datasets/codepawl/smithsonian-3d-glb/resolve/main/'
      : '');
  if (!base) return null;
  return `${base.replace(/\/+$/, '')}/${asset.collisionPath.replace(/^\/+/, '')}`;
}
