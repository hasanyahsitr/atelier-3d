import type { CatalogAsset, CatalogEndpoints } from '../types/catalog';

const MEDIA_BASE = (import.meta.env.VITE_MEDIA_BASE_URL || '').trim().replace(/\/+$/, '');
const ZIP_BASE = (import.meta.env.VITE_ZIP_BASE_URL || '').trim().replace(/\/+$/, '');

let activeEndpoints: CatalogEndpoints = {
  glbBase:
    'https://huggingface.co/datasets/codepawl/simready-glb/resolve/c8164c030c555b1fac02f4c4eebecb28e028d4d4/glb/',
  thumbBase:
    'https://huggingface.co/datasets/codepawl/simready-glb/resolve/c8164c030c555b1fac02f4c4eebecb28e028d4d4/thumbs/',
  usdBase:
    'https://huggingface.co/datasets/nvidia/simready-assets/tree/c87614185fef57102b9c9dc1d44b5fa7a2a5d844/',
};

export function setCatalogEndpoints(endpoints: CatalogEndpoints): void {
  activeEndpoints = endpoints;
}

export function getGlbUrl(asset: CatalogAsset): string | null {
  if (!asset.hasGlb) return null;
  if (MEDIA_BASE) return `${MEDIA_BASE}/glb/${encodeURIComponent(asset.id)}.glb`;
  return `${activeEndpoints.glbBase}${encodeURIComponent(asset.id)}.glb`;
}

export function getThumbUrl(asset: CatalogAsset): string | null {
  if (!asset.hasGlb) return null;
  if (MEDIA_BASE) return `${MEDIA_BASE}/thumbs/${encodeURIComponent(asset.id)}.webp`;
  return `${activeEndpoints.thumbBase}${encodeURIComponent(asset.id)}.webp`;
}

export function getUsdUrl(asset: CatalogAsset): string {
  return `${activeEndpoints.usdBase}${encodeURIComponent(asset.id)}`;
}

export function getZipUrl(asset: CatalogAsset): string | null {
  if (!ZIP_BASE) return null;
  return `${ZIP_BASE}/zip/${encodeURIComponent(asset.id)}.zip`;
}
