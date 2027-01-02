import {
  corsPreflight,
  jsonResponse,
  pickRandomAsset,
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
    const animRaw = (sp.get('animated') || '').toLowerCase();

    const asset = await pickRandomAsset(context.env, url.origin, {
      q: sp.get('q') || '',
      source: sp.get('source') || undefined,
      license: sp.get('license') || undefined,
      category: sp.get('category') || sp.get('cat') || undefined,
      sub: sp.get('sub') || undefined,
      animated: animRaw === '1' || animRaw === 'true',
      excludeId: sp.get('exclude') || undefined,
    });

    if (!asset) {
      return jsonResponse({ error: 'No matching 3D asset found' }, 404, 0);
    }
    return jsonResponse(asset, 200, 0);
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Internal error' },
      500,
      0
    );
  }
};
