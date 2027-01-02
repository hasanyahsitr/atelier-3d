import type { AssetSource, LicenseId } from '../../types/catalog';

export interface ApiSourceStat {
  id: AssetSource;
  name: string;
  license: LicenseId;
  count: number;
  glbBytes: number;
  repoUrl: string;
  glbRepoUrl: string | null;
}

export interface ApiCategoryStat {
  id: string;
  source: AssetSource;
  nameEn: string;
  nameTr: string;
  count: number;
}

export interface ApiStatsResponse {
  name: string;
  version: string;
  generatedAt: string;
  totals: {
    assets: number;
    glbReady: number;
    pendingUsd: number;
    cc0Count?: number;
    ccByCount?: number;
    animatedCount?: number;
    glbBytes?: number;
    zipBytes?: number;
  };
  sources: ApiSourceStat[];
  categories: ApiCategoryStat[];
  endpoints: {
    stats: string;
    search: string;
    asset: string;
    mcp: string;
    llmsTxt: string;
    docs?: string;
  };
}

export interface ApiAssetItem {
  id: string;
  title: string;
  source: AssetSource;
  license: LicenseId;
  catId: string;
  sub: string;
  author: string | null;
  tris: number | null;
  glbBytes: number;
  engineBytes: number | null;
  animated: boolean;
  rigged: boolean;
  clips: string[];
  glbUrl: string | null;
  thumbUrl: string | null;
  engineGlbUrl: string | null;
  collisionGlbUrl: string | null;
  usdUrl: string | null;
  sourceUrl: string | null;
  viewerUrl: string;
  attribution: string;
  snippets?: {
    threeJs: string;
    r3f: string;
    html: string;
  };
}

export interface ApiSearchResponse {
  total: number;
  limit: number;
  offset: number;
  query: string;
  filters: {
    source: AssetSource | 'all';
    license: 'cc0' | 'cc-by' | 'all';
    category: string | null;
    animated: boolean;
  };
  items: ApiAssetItem[];
}
