export type Lang = 'tr' | 'en';

export type Theme = 'light' | 'dark';

export type Density = 'comfortable' | 'compact';

export type ViewMode = 'grid' | 'list';

export type StatusFilter = 'all' | 'glb' | 'usd';

export type AssetSource = string;

export type SourceFilter = 'all' | AssetSource;

export type LicenseId =
  | 'CC-BY-4.0'
  | 'CC0-1.0'
  | 'CC-BY-3.0'
  | 'CC-BY-SA-4.0'
  | 'CC-BY-SA-3.0'
  | 'MIT'
  | 'Public-Domain';

export type LicenseFilter = 'all' | 'cc0' | 'cc-by';

export type SortMode = 'featured' | 'name_asc' | 'size_asc' | 'size_desc';

export interface CatalogAsset {
  id: string;
  title: string;
  catId: string;
  sub: string;
  source?: AssetSource;
  license?: LicenseId;
  glbPath?: string;
  thumbPath?: string;
  dims?: [number, number, number];
  srcBytes?: number;
  zipBytes?: number;
  glbBytes?: number;
  engineBytes?: number;
  enginePath?: string;
  collisionPath?: string;
  sourceUrl?: string;
  author?: string;
  tris?: number;
  animated?: boolean;
  rigged?: boolean;
  clips?: string[];
  sha256?: string;
  hasGlb: boolean;
  review?: boolean;
}

export interface CatalogEndpoints {
  glbBase: string;
  thumbBase: string;
  usdBase: string;
}

export interface SourceMeta {
  id: AssetSource;
  nameTr: string;
  nameEn: string;
  shortName?: string;
  mobileShortName?: string;
  idPrefix?: string;
  license: LicenseId;
  count: number;
  glbBytes: number;
  catalogFile: string;
  repoUrl: string;
  glbRepoUrl?: string;
  glbBaseUrl?: string;
  thumbBaseUrl?: string;
  engineBaseUrl?: string;
  opaqueThumb?: boolean;
  federated?: boolean;
}

export interface CategoryMeta {
  id: string;
  source?: AssetSource;
  nameTr: string;
  nameEn: string;
  fullTr: string;
  count: number;
  glbCount: number;
  subcategories: SubcategoryStat[];
}

export interface SubcategoryStat {
  name: string;
  count: number;
}

export interface CatalogMeta {
  version: string;
  generatedAt: string;
  sourceRevision: string;
  glbRevision: string;
  heroIds: string[];
  endpoints: CatalogEndpoints;
  sources?: SourceMeta[];
  totals: {
    assets: number;
    glbReady: number;
    pendingUsd: number;
    reviewFlagged: number;
    cc0Count?: number;
    ccByCount?: number;
    animatedCount?: number;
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
  animations?: number;
  glbBytes?: number;
  dimensions: {
    x: number;
    y: number;
    z: number;
  };
}
