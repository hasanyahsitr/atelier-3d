import {
  CORS_HEADERS,
  corsPreflight,
  enrichAsset,
  findAssetById,
  getMeta,
  jsonResponse,
  pickRandomAsset,
  searchCatalog,
  SITE_ORIGIN,
  type PagesContext,
} from './_catalog';

const SERVER_INFO = {
  name: 'atelier-3d-mcp',
  version: '1.2.0',
};

const PROTOCOL_VERSION = '2025-03-26';

const SOURCE_ENUM = [
  'simready',
  'kenney',
  'smithsonian',
  'quaternius',
  'polyhaven',
  'nasa',
  'gso',
  'abo',
  'gpoly',
  'objaverse',
];

const TOOLS = [
  {
    name: 'search_3d_assets',
    description:
      'Search 37,734 open-source 3D GLB assets across 10 archives: NVIDIA SimReady (CC BY 4.0), Kenney 3D (CC0), Smithsonian Open Access 3D (CC0), Quaternius 3D (CC0), Poly Haven (CC0), NASA 3D Resources (Public Domain), Google Scanned Objects (CC BY 4.0), Amazon Berkeley Objects (CC BY 4.0), Google Poly Archive (CC BY 3.0), and Objaverse Clean (CC BY 4.0 / CC0, 654 animated). Returns direct CDN GLB URLs, thumbnails, triangle counts, dimensions, animation flags, and licenses.',
    inputSchema: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description:
            'Keyword search across title, ID, kit, museum division, brand, animation clips, or category.',
        },
        source: {
          type: 'string',
          enum: SOURCE_ENUM,
          description: 'Optional archive filter.',
        },
        license: {
          type: 'string',
          enum: ['cc0', 'cc-by'],
          description:
            'Optional license filter (cc0 includes Public Domain, cc-by includes CC BY 4.0 & CC BY 3.0).',
        },
        animated: {
          type: 'boolean',
          description: 'If true, only return assets with embedded glTF animation clips (952 total).',
        },
        sort: {
          type: 'string',
          enum: ['featured', 'name_asc', 'size_asc', 'size_desc'],
          description: 'Optional sort mode (default featured).',
        },
        limit: {
          type: 'number',
          minimum: 1,
          maximum: 50,
          default: 10,
          description: 'Maximum results to return (1-50, default 10).',
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'get_3d_asset',
    description:
      'Get full metadata, direct CDN GLB URL, plain Engine GLB / Collision GLB / OpenUSD links, license attribution, and copy-ready Three.js / React Three Fiber / <model-viewer> code snippets for a specific ATELIER 3D asset ID.',
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description:
            'Asset ID (e.g. objv__phoenix-bird-844ba0cf, abo__B000S6N026, gpoly__pond-5rf3yuzfjaw, ph__ArmChair_01, nasa__james-webb-space-telescope-a, gso__11pro_SL_TRX_FG, engineAssembly_v8_engine_a01, si__command-module-apollo-11-d8c63e8a, quat__animatedalien__Alien, kenney__space-kit__turret_double).',
        },
      },
      required: ['id'],
      additionalProperties: false,
    },
  },
  {
    name: 'list_3d_sources',
    description:
      'List catalog statistics, all 10 open-source 3D archives, licenses, asset counts, animated counts (952), and category IDs available in ATELIER 3D.',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: 'random_3d_asset',
    description:
      'Pick a random 3D GLB asset from ATELIER 3D with optional source, license, or animated filters. Includes ready-to-use Three.js/R3F/HTML code snippets.',
    inputSchema: {
      type: 'object',
      properties: {
        source: {
          type: 'string',
          enum: SOURCE_ENUM,
        },
        license: {
          type: 'string',
          enum: ['cc0', 'cc-by'],
        },
        animated: {
          type: 'boolean',
        },
      },
      additionalProperties: false,
    },
  },
];

interface JsonRpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
}

function rpcResult(id: string | number | null, result: unknown): Response {
  return new Response(JSON.stringify({ jsonrpc: '2.0', id, result }), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...CORS_HEADERS,
    },
  });
}

function rpcError(id: string | number | null, code: number, message: string): Response {
  return new Response(
    JSON.stringify({ jsonrpc: '2.0', id, error: { code, message } }),
    {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        ...CORS_HEADERS,
      },
    }
  );
}

function toolOk(payload: unknown) {
  return {
    content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }],
    structuredContent: payload,
  };
}

function toolErr(message: string) {
  return {
    content: [{ type: 'text', text: message }],
    isError: true,
  };
}

export const onRequest = async (context: PagesContext): Promise<Response> => {
  if (context.request.method === 'OPTIONS') return corsPreflight();

  if (context.request.method === 'GET') {
    return jsonResponse(
      {
        server: SERVER_INFO,
        protocolVersion: PROTOCOL_VERSION,
        transport: 'streamable-http',
        endpoint: `${SITE_ORIGIN}/api/mcp`,
        docs: `${SITE_ORIGIN}/developers`,
        llmsTxt: `${SITE_ORIGIN}/llms.txt`,
        tools: TOOLS.map((t) => ({ name: t.name, description: t.description })),
        clientConfig: {
          mcpServers: {
            'atelier-3d': {
              url: `${SITE_ORIGIN}/api/mcp`,
            },
          },
        },
      },
      200,
      300
    );
  }

  if (context.request.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405, 0);
  }

  let body: JsonRpcRequest;
  try {
    body = (await context.request.json()) as JsonRpcRequest;
  } catch {
    return rpcError(null, -32700, 'Parse error: invalid JSON');
  }

  if (!body || typeof body !== 'object' || typeof body.method !== 'string') {
    return rpcError(null, -32600, 'Invalid JSON-RPC request');
  }

  const isNotification = body.id === undefined || body.id === null;
  const reqId = body.id ?? null;

  if (body.method.startsWith('notifications/') || (isNotification && body.method === 'initialized')) {
    return new Response(null, { status: 202, headers: CORS_HEADERS });
  }

  if (body.method === 'initialize') {
    return rpcResult(reqId, {
      protocolVersion: PROTOCOL_VERSION,
      capabilities: { tools: {} },
      serverInfo: SERVER_INFO,
    });
  }

  if (body.method === 'ping') {
    return rpcResult(reqId, {});
  }

  if (body.method === 'tools/list') {
    return rpcResult(reqId, { tools: TOOLS });
  }

  if (body.method === 'tools/call') {
    const params = (body.params ?? {}) as { name?: string; arguments?: Record<string, unknown> };
    const name = params.name;
    const args = (params.arguments && typeof params.arguments === 'object' ? params.arguments : {}) as Record<
      string,
      unknown
    >;
    const origin = new URL(context.request.url).origin;

    try {
      if (name === 'search_3d_assets') {
        const limitRaw = typeof args.limit === 'number' ? args.limit : 10;
        const result = await searchCatalog(context.env, origin, {
          q: typeof args.query === 'string' ? args.query : '',
          source: typeof args.source === 'string' ? args.source : undefined,
          license: typeof args.license === 'string' ? args.license : undefined,
          animated: Boolean(args.animated),
          sort:
            args.sort === 'name_asc' || args.sort === 'size_asc' || args.sort === 'size_desc'
              ? args.sort
              : 'featured',
          limit: Math.max(1, Math.min(50, Math.floor(limitRaw))),
          offset: 0,
        });
        return rpcResult(reqId, toolOk(result));
      }

      if (name === 'get_3d_asset') {
        const id = typeof args.id === 'string' ? args.id.trim() : '';
        if (!id) return rpcResult(reqId, toolErr('Missing required argument: id'));
        const meta = await getMeta(context.env, origin);
        const found = await findAssetById(context.env, origin, meta, id);
        if (!found) return rpcResult(reqId, toolErr(`Asset not found: ${id}`));
        return rpcResult(reqId, toolOk(enrichAsset(found, meta, true)));
      }

      if (name === 'list_3d_sources') {
        const meta = await getMeta(context.env, origin);
        return rpcResult(
          reqId,
          toolOk({
            version: meta.version,
            totals: meta.totals,
            sources: meta.sources.map((s) => ({
              id: s.id,
              name: s.nameEn,
              license: s.license,
              count: s.count,
              glbBytes: s.glbBytes,
              federated: Boolean(s.federated),
              repoUrl: s.repoUrl,
            })),
            categories: meta.categories.map((c) => ({
              id: c.id,
              source: c.source ?? 'simready',
              nameEn: c.nameEn,
              count: c.count,
            })),
          })
        );
      }

      if (name === 'random_3d_asset') {
        const pick = await pickRandomAsset(context.env, origin, {
          source: typeof args.source === 'string' ? args.source : undefined,
          license: typeof args.license === 'string' ? args.license : undefined,
          animated: Boolean(args.animated),
        });
        if (!pick) {
          return rpcResult(reqId, toolErr('No assets match the requested filters.'));
        }
        return rpcResult(reqId, toolOk(pick));
      }

      return rpcError(reqId, -32601, `Unknown tool: ${String(name)}`);
    } catch (err) {
      return rpcResult(
        reqId,
        toolErr(err instanceof Error ? err.message : 'Tool execution error')
      );
    }
  }

  return rpcError(reqId, -32601, `Method not found: ${body.method}`);
};
