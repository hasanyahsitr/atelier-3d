import { CORS_HEADERS, corsPreflight, jsonResponse, type PagesContext } from '../_catalog';

interface PolyHavenIncludeEntry {
  url: string;
  size?: number;
  md5?: string;
}

interface PolyHavenGltfEntry {
  url: string;
  size?: number;
  md5?: string;
  include?: Record<string, PolyHavenIncludeEntry>;
}

interface PolyHavenFilesResponse {
  gltf?: Record<string, { gltf?: PolyHavenGltfEntry }>;
}

interface GltfBuffer {
  uri?: string;
  byteLength: number;
}

interface GltfBufferView {
  buffer: number;
  byteOffset?: number;
  byteLength: number;
  byteStride?: number;
  target?: number;
}

interface GltfImage {
  uri?: string;
  mimeType?: string;
  bufferView?: number;
  name?: string;
}

interface GltfJson {
  buffers?: GltfBuffer[];
  bufferViews?: GltfBufferView[];
  images?: GltfImage[];
  [key: string]: unknown;
}

const UA = 'atelier-3d/1.0 (https://atelier.hasanyahsi.com)';
const ID_RE = /^[A-Za-z0-9_-]{1,120}$/;

function pad4(n: number): number {
  return (4 - (n % 4)) % 4;
}

function guessMime(uri: string): string {
  const lower = uri.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  return 'image/jpeg';
}

function resolveIncludeUrl(
  uri: string,
  include: Record<string, PolyHavenIncludeEntry>
): string | null {
  if (include[uri]?.url) return include[uri].url;
  const stripped = uri.replace(/^\.\//, '');
  if (include[stripped]?.url) return include[stripped].url;
  const base = stripped.split('/').pop()?.toLowerCase() ?? '';
  for (const [k, v] of Object.entries(include)) {
    const kBase = k.split('/').pop()?.toLowerCase() ?? '';
    if (kBase === base && v?.url) return v.url;
  }
  return null;
}

function concatChunks(chunks: Uint8Array[], padByte: number): { bytes: Uint8Array; totalLen: number } {
  let offset = 0;
  for (const c of chunks) {
    offset += c.byteLength + pad4(c.byteLength);
  }
  const out = new Uint8Array(offset);
  if (padByte !== 0) out.fill(padByte);
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.byteLength + pad4(c.byteLength);
  }
  return { bytes: out, totalLen: offset };
}

export const onRequest = async (context: PagesContext): Promise<Response> => {
  if (context.request.method === 'OPTIONS') return corsPreflight();
  if (context.request.method !== 'GET') {
    return jsonResponse({ error: 'Method not allowed' }, 405, 0);
  }

  const rawParam = context.params?.id;
  const rawId = Array.isArray(rawParam) ? rawParam[0] : rawParam;
  const assetId = rawId
    ? decodeURIComponent(rawId)
        .trim()
        .replace(/\.(glb|gltf)$/i, '')
    : '';

  if (!ID_RE.test(assetId)) {
    return jsonResponse({ error: 'Invalid Poly Haven asset id' }, 400, 0);
  }

  const reqUrl = new URL(context.request.url);
  const resParam = (reqUrl.searchParams.get('res') || '1k').toLowerCase();
  const prefRes = resParam === '2k' ? '2k' : '1k';

  const cache = (globalThis as unknown as { caches?: { default?: Cache } }).caches?.default;
  const cacheKey = new Request(reqUrl.toString(), { method: 'GET' });
  if (cache) {
    try {
      const hit = await cache.match(cacheKey);
      if (hit) return hit;
    } catch {
      // continue without edge cache hit
    }
  }

  try {
    const filesRes = await fetch(`https://api.polyhaven.com/files/${encodeURIComponent(assetId)}`, {
      headers: { 'User-Agent': UA },
    });
    if (!filesRes.ok) {
      return jsonResponse({ error: 'Poly Haven asset not found', id: assetId }, filesRes.status === 404 ? 404 : 502, 60);
    }

    const filesData = (await filesRes.json()) as PolyHavenFilesResponse;
    const gltfMap = filesData.gltf;
    const entry =
      gltfMap?.[prefRes]?.gltf ??
      gltfMap?.['1k']?.gltf ??
      gltfMap?.['2k']?.gltf ??
      Object.values(gltfMap ?? {})[0]?.gltf;

    if (!entry?.url) {
      return jsonResponse({ error: 'No glTF export available for asset', id: assetId }, 404, 300);
    }

    const gltfRes = await fetch(entry.url, { headers: { 'User-Agent': UA } });
    if (!gltfRes.ok) {
      return jsonResponse({ error: `Failed fetching glTF JSON (${gltfRes.status})` }, 502, 0);
    }
    const gltf = (await gltfRes.json()) as GltfJson;
    const include = entry.include ?? {};

    const origBuffers = Array.isArray(gltf.buffers) ? gltf.buffers : [];
    const origBufferViews: GltfBufferView[] = Array.isArray(gltf.bufferViews)
      ? gltf.bufferViews
      : [];
    const origImages = Array.isArray(gltf.images) ? gltf.images : [];

    // Fetch all referenced buffers and external images in parallel
    const bufPromises = origBuffers.map(async (buf) => {
      if (!buf.uri || buf.uri.startsWith('data:')) {
        if (buf.uri?.startsWith('data:')) {
          const b64 = buf.uri.split(',')[1] || '';
          const bin = atob(b64);
          const arr = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i += 1) arr[i] = bin.charCodeAt(i);
          return arr;
        }
        return new Uint8Array(0);
      }
      const target = resolveIncludeUrl(buf.uri, include);
      if (!target) throw new Error(`Missing buffer URI in Poly Haven manifest: ${buf.uri}`);
      const r = await fetch(target, { headers: { 'User-Agent': UA } });
      if (!r.ok) throw new Error(`Failed buffer fetch (${r.status}): ${buf.uri}`);
      return new Uint8Array(await r.arrayBuffer());
    });

    const imgPromises = origImages.map(async (img) => {
      if (!img.uri || img.uri.startsWith('data:')) return null;
      const target = resolveIncludeUrl(img.uri, include);
      if (!target) return null;
      const r = await fetch(target, { headers: { 'User-Agent': UA } });
      if (!r.ok) throw new Error(`Failed texture fetch (${r.status}): ${img.uri}`);
      return { bytes: new Uint8Array(await r.arrayBuffer()), mime: img.mimeType || guessMime(img.uri) };
    });

    const [bufArrays, imgArrays] = await Promise.all([
      Promise.all(bufPromises),
      Promise.all(imgPromises),
    ]);

    // Merge buffers into single buffer[0] with 4-byte aligned offsets
    const binChunks: Uint8Array[] = [];
    const bufOffsets: number[] = [];
    let cursor = 0;
    for (const arr of bufArrays) {
      bufOffsets.push(cursor);
      binChunks.push(arr);
      cursor += arr.byteLength + pad4(arr.byteLength);
    }

    const updatedViews: GltfBufferView[] = origBufferViews.map((bv) => {
      const baseOff = bufOffsets[bv.buffer ?? 0] ?? 0;
      return {
        ...bv,
        buffer: 0,
        byteOffset: baseOff + (bv.byteOffset ?? 0),
      };
    });

    // Embed external images directly into bufferViews
    const updatedImages: GltfImage[] = origImages.map((img, idx) => {
      const fetched = imgArrays[idx];
      if (!fetched) return img;
      const byteOffset = cursor;
      const byteLength = fetched.bytes.byteLength;
      binChunks.push(fetched.bytes);
      cursor += byteLength + pad4(byteLength);
      const bvIndex = updatedViews.length;
      updatedViews.push({
        buffer: 0,
        byteOffset,
        byteLength,
      });
      const copy: GltfImage = {
        ...img,
        mimeType: fetched.mime,
        bufferView: bvIndex,
      };
      delete copy.uri;
      return copy;
    });

    const { bytes: binBody, totalLen: binLen } = concatChunks(binChunks, 0x00);

    const packedGltf: GltfJson = {
      ...gltf,
      buffers: [{ byteLength: binLen }],
      bufferViews: updatedViews,
    };
    if (origImages.length > 0) packedGltf.images = updatedImages;

    const jsonBytesRaw = new TextEncoder().encode(JSON.stringify(packedGltf));
    const jsonPad = pad4(jsonBytesRaw.byteLength);
    const jsonLen = jsonBytesRaw.byteLength + jsonPad;

    const totalGlbLen = 12 + 8 + jsonLen + 8 + binLen;
    const glb = new Uint8Array(totalGlbLen);
    const dv = new DataView(glb.buffer);

    // GLB v2 header
    dv.setUint32(0, 0x46546c67, true); // 'glTF'
    dv.setUint32(4, 2, true); // version 2
    dv.setUint32(8, totalGlbLen, true);

    // JSON chunk
    dv.setUint32(12, jsonLen, true);
    dv.setUint32(16, 0x4e4f534a, true); // 'JSON'
    glb.set(jsonBytesRaw, 20);
    for (let i = 0; i < jsonPad; i += 1) {
      glb[20 + jsonBytesRaw.byteLength + i] = 0x20;
    }

    // BIN chunk
    const binHeaderOff = 20 + jsonLen;
    dv.setUint32(binHeaderOff, binLen, true);
    dv.setUint32(binHeaderOff + 4, 0x004e4942, true); // 'BIN\0'
    glb.set(binBody, binHeaderOff + 8);

    const resp = new Response(glb, {
      status: 200,
      headers: {
        'Content-Type': 'model/gltf-binary',
        'Content-Disposition': `inline; filename="${assetId}.glb"`,
        'Content-Length': String(totalGlbLen),
        'Cache-Control': 'public, max-age=604800, immutable',
        ...CORS_HEADERS,
      },
    });

    if (cache) {
      try {
        await cache.put(cacheKey, resp.clone());
      } catch {
        // ignore cache write errors
      }
    }

    return resp;
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Poly Haven pack failed', id: assetId },
      502,
      0
    );
  }
};
