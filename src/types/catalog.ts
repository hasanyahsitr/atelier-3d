export type Lang = 'tr' | 'en';

export type Theme = 'light' | 'dark';

export type Density = 'comfortable' | 'compact';

export type ViewMode = 'grid' | 'list';

export type StatusFilter = 'all' | 'glb' | 'usd';

export type SortMode = 'featured' | 'name_asc' | 'size_asc' | 'size_desc';

export interface CatalogAsset {
  id: string;
  title: string;
  catId: string;
  sub: string;
  srcBytes: number;
  zipBytes: number;
  glbBytes?: number;
  sha256: string;
  hasGlb: boolean;
  review: boolean;
}

export interface CatalogEndpoints {
  glbBase: string;
  thumbBase: string;
  usdBase: string;
}

export interface SubcategoryStat {
  name: string;
  count: number;
}

export interface CategoryMeta {
  id: string;
  nameTr: string;
  nameEn: string;
  fullTr: string;
  count: number;
  glbCount: number;
  subcategories: SubcategoryStat[];
}

export interface CatalogMeta {
  version: string;
  generatedAt: string;
  sourceRevision: string;
  glbRevision: string;
  heroIds: string[];
  endpoints: CatalogEndpoints;
  totals: {
    assets: number;
    glbReady: number;
    pendingUsd: number;
    reviewFlagged: number;
    sourceBytes: number;
    zipBytes: number;
    glbBytes?: number;
  };
  categories: CategoryMeta[];
}

export interface ViewerMetrics {
  triangles: number;
  meshes: number;
  materials: number;
  glbBytes?: number;
  dimensions: {
    x: number;
    y: number;
    z: number;
  };
}
