import {
  corsPreflight,
  getMeta,
  jsonResponse,
  SITE_ORIGIN,
  type PagesContext,
} from './_catalog';

export const onRequest = async (context: PagesContext): Promise<Response> => {
  if (context.request.method === 'OPTIONS') return corsPreflight();
  if (context.request.method !== 'GET') {
    return jsonResponse({ error: 'Method not allowed' }, 405, 0);
  }
  try {
    const origin = new URL(context.request.url).origin;
    const meta = await getMeta(context.env, origin);
    return jsonResponse({
      name: 'ATELIER 3D',
      version: meta.version,
      generatedAt: meta.generatedAt,
      totals: meta.totals,
      sources: meta.sources.map((s) => ({
        id: s.id,
        name: s.nameEn,
        license: s.license,
        count: s.count,
        glbBytes: s.glbBytes,
        federated: Boolean(s.federated),
        repoUrl: s.repoUrl,
        glbRepoUrl: s.glbRepoUrl ?? null,
      })),
      categories: meta.categories.map((c) => ({
        id: c.id,
        source: c.source ?? 'simready',
        nameEn: c.nameEn,
        nameTr: c.nameTr,
        count: c.count,
      })),
      endpoints: {
        docs: `${SITE_ORIGIN}/developers`,
        mcpAlias: `${SITE_ORIGIN}/mcp`,
        stats: `${SITE_ORIGIN}/api/stats`,
        search: `${SITE_ORIGIN}/api/search?q={query}&source={simready|kenney|smithsonian|quaternius|polyhaven|nasa|gso|abo|gpoly|objaverse}&license={cc0|cc-by}&category={catId}&sub={sub}&status={all|glb|usd}&animated={1}&sort={featured|name_asc|size_asc|size_desc}&limit={1-100}&offset={0}`,
        asset: `${SITE_ORIGIN}/api/assets/{id}`,
        batchAssets: `${SITE_ORIGIN}/api/assets?ids={id1,id2}`,
        random: `${SITE_ORIGIN}/api/random?source={source}&license={cc0|cc-by}&animated={1}`,
        polyhavenGlb: `${SITE_ORIGIN}/api/polyhaven/{id}.glb`,
        mcp: `${SITE_ORIGIN}/api/mcp`,
        llmsTxt: `${SITE_ORIGIN}/llms.txt`,
      },
    });
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Internal error' },
      500,
      0
    );
  }
};
