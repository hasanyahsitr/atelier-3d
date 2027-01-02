import {
  corsPreflight,
  jsonResponse,
  normalizeSort,
  normalizeStatus,
  searchCatalog,
  type PagesContext,
} from './_catalog';

export const onRequest = async (context: PagesContext): Promise<Response> => {
  if (context.request.method === 'OPTIONS') return corsPreflight();
  if (context.request.method !== 'GET') {
    return jsonResponse({ error: 'Method not allowed' }, 405, 0);
  }
  try {
    const url = new URL(context.request.url);
    const sp = url.searchParams;
    const limitRaw = Number(sp.get('limit') || '20');
    const offsetRaw = Number(sp.get('offset') || '0');
    const animRaw = (sp.get('animated') || '').toLowerCase();

    const result = await searchCatalog(context.env, url.origin, {
      q: sp.get('q') || '',
      source: sp.get('source') || undefined,
      license: sp.get('license') || undefined,
      category: sp.get('category') || sp.get('cat') || undefined,
      sub: sp.get('sub') || undefined,
      status: normalizeStatus(sp.get('status')),
      sort: normalizeSort(sp.get('sort')),
      animated: animRaw === '1' || animRaw === 'true',
      limit: Number.isFinite(limitRaw) ? limitRaw : 20,
      offset: Number.isFinite(offsetRaw) ? offsetRaw : 0,
    });
    return jsonResponse(result, 200, 120);
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Internal error' },
      500,
      0
    );
  }
};
