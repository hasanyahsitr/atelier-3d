import {
  corsPreflight,
  enrichAsset,
  findAssetsByIds,
  getMeta,
  jsonResponse,
  type PagesContext,
} from '../_catalog';

export const onRequest = async (context: PagesContext): Promise<Response> => {
  if (context.request.method === 'OPTIONS') return corsPreflight();
  if (context.request.method !== 'GET') {
    return jsonResponse({ error: 'Method not allowed' }, 405, 0);
  }
  try {
    const url = new URL(context.request.url);
    const rawIds = url.searchParams.get('ids') || '';
    const ids = rawIds
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 100);

    if (ids.length === 0) {
      return jsonResponse({ items: [] }, 200, 60);
    }

    const meta = await getMeta(context.env, url.origin);
    const found = await findAssetsByIds(context.env, url.origin, meta, ids);
    return jsonResponse(
      {
        items: found.map((a) => enrichAsset(a, meta, false)),
      },
      200,
      120
    );
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Internal error' },
      500,
      0
    );
  }
};
