import {
  corsPreflight,
  enrichAsset,
  getMeta,
  getShard,
  jsonResponse,
  sourceFromAssetId,
  type PagesContext,
} from '../_catalog';

export const onRequest = async (context: PagesContext): Promise<Response> => {
  if (context.request.method === 'OPTIONS') return corsPreflight();
  if (context.request.method !== 'GET') {
    return jsonResponse({ error: 'Method not allowed' }, 405, 0);
  }
  const rawParam = context.params?.id;
  const rawId = Array.isArray(rawParam) ? rawParam[0] : rawParam;
  const assetId = rawId ? decodeURIComponent(rawId).trim() : '';
  if (!assetId) {
    return jsonResponse({ error: 'Missing asset id' }, 400, 0);
  }
  try {
    const origin = new URL(context.request.url).origin;
    const meta = await getMeta(context.env, origin);
    const src = sourceFromAssetId(assetId, meta);
    const rows = await getShard(context.env, origin, meta, src);
    const found = rows.find((r) => r.id === assetId);
    if (!found) {
      return jsonResponse({ error: 'Asset not found', id: assetId }, 404, 60);
    }
    return jsonResponse(enrichAsset(found, meta, true), 200, 300);
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Internal error' },
      500,
      0
    );
  }
};
