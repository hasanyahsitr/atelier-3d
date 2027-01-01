#!/usr/bin/env node
/**
 * Optimize a raw Blender-exported GLB for web delivery (WebP + Meshopt high).
 *
 * Usage:
 *   NODE_PATH=/path/to/gltf-opt/node_modules node optimize_glb.mjs <raw.glb> <final.glb> [maxTex=1024]
 * Prints one JSON stats line to stdout on success.
 */

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const [inputPath, outputPath, maxTexArg = '1024'] = process.argv.slice(2);
if (!inputPath || !outputPath) {
  console.error('Usage: node optimize_glb.mjs <raw.glb> <final.glb> [maxTex=1024]');
  process.exit(2);
}
const maxTextureEdge = Number(maxTexArg);
if (!Number.isFinite(maxTextureEdge) || maxTextureEdge < 64) {
  console.error(`Invalid maxTex: ${maxTexArg}`);
  process.exit(2);
}

async function importDep(pkgName) {
  try {
    return await import(pkgName);
  } catch (err) {
    const searchPaths = [
      process.env.GLTF_OPT_NODE_MODULES,
      ...(process.env.NODE_PATH || '').split(path.delimiter),
    ].filter(Boolean);
    for (const baseDir of searchPaths) {
      const pkgDir = path.join(baseDir, pkgName);
      const pkgJsonPath = path.join(pkgDir, 'package.json');
      if (fs.existsSync(pkgJsonPath)) {
        const pkg = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf8'));
        let entry = null;
        if (typeof pkg.exports === 'string') {
          entry = pkg.exports;
        } else if (pkg.exports?.['.']) {
          const dot = pkg.exports['.'];
          entry =
            typeof dot === 'string'
              ? dot
              : dot.import?.default || dot.import || dot.module || dot.default || dot.require;
        }
        entry = entry || pkg.module || pkg.main || 'index.js';
        if (typeof entry === 'string') {
          return await import(pathToFileURL(path.resolve(pkgDir, entry)).href);
        }
      }
    }
    throw err;
  }
}

const [{ NodeIO }, { ALL_EXTENSIONS }, fnMod, meshoptMod, sharpMod] = await Promise.all([
  importDep('@gltf-transform/core'),
  importDep('@gltf-transform/extensions'),
  importDep('@gltf-transform/functions'),
  importDep('meshoptimizer'),
  importDep('sharp'),
]);

const { dedup, prune, weld, textureCompress, meshopt, getBounds } = fnMod;
const { MeshoptEncoder, MeshoptDecoder } = meshoptMod;
const sharp = sharpMod.default || sharpMod;

function matrixKey(matrix) {
  return Array.from(matrix, (v) => v.toFixed(5)).join(',');
}

function measure(document, bytes) {
  const root = document.getRoot();
  let triangles = 0;
  let drawCalls = 0;
  for (const node of root.listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    for (const prim of mesh.listPrimitives()) {
      const indices = prim.getIndices();
      const pos = prim.getAttribute('POSITION');
      const count = indices ? indices.getCount() : pos ? pos.getCount() : 0;
      triangles += count / 3;
      drawCalls += 1;
    }
  }
  let largestTextureEdge = 0;
  for (const tex of root.listTextures()) {
    const size = tex.getSize();
    if (size) {
      largestTextureEdge = Math.max(largestTextureEdge, size[0], size[1]);
    }
  }
  return {
    bytes,
    triangles: Math.round(triangles),
    drawCalls,
    textures: root.listTextures().length,
    largestTextureEdge,
  };
}

function removePrototypeRoots(document) {
  const scene = document.getRoot().listScenes()[0];
  if (!scene) return 0;
  const rootNodes = new Set(scene.listChildren());
  const nestedMeshes = new Set();
  scene.traverse((node) => {
    const mesh = node.getMesh();
    if (!mesh || rootNodes.has(node)) return;
    nestedMeshes.add(mesh);
  });
  let removed = 0;
  for (const node of rootNodes) {
    const mesh = node.getMesh();
    if (!mesh || node.listChildren().length > 0 || !nestedMeshes.has(mesh)) continue;
    node.dispose();
    removed += 1;
  }
  return removed;
}

function removeDuplicateInstances(document) {
  const seen = new Set();
  let removed = 0;
  for (const node of document.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const key = `${mesh.getName()}|${matrixKey(node.getWorldMatrix())}`;
    if (seen.has(key)) {
      node.setMesh(null);
      removed += 1;
    } else {
      seen.add(key);
    }
  }
  return removed;
}

await MeshoptEncoder.ready;
await MeshoptDecoder.ready;

const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({
    'meshopt.encoder': MeshoptEncoder,
    'meshopt.decoder': MeshoptDecoder,
  });

const document = await io.read(inputPath);
const before = measure(document, fs.statSync(inputPath).size);
const prototypesRemoved = removePrototypeRoots(document);
const duplicateNodesRemoved = removeDuplicateInstances(document);

await document.transform(
  dedup(),
  prune(),
  weld(),
  textureCompress({
    encoder: sharp,
    targetFormat: 'webp',
    resize: [maxTextureEdge, maxTextureEdge],
  }),
  meshopt({
    encoder: MeshoptEncoder,
    level: 'high',
  }),
);

fs.mkdirSync(path.dirname(path.resolve(outputPath)), { recursive: true });
await io.write(outputPath, document);

const outBytes = fs.statSync(outputPath).size;
const after = measure(document, outBytes);
const scene = document.getRoot().listScenes()[0];
const bounds = scene ? getBounds(scene) : null;

if (after.triangles <= 0) {
  throw new Error(`Optimized GLB has 0 triangles: ${outputPath}`);
}
if (!bounds || !bounds.min || !bounds.max) {
  throw new Error(`Optimized GLB has missing bounds: ${outputPath}`);
}
const allVals = [...bounds.min, ...bounds.max];
if (allVals.some((v) => !Number.isFinite(v))) {
  throw new Error(`Optimized GLB has non-finite bounds: ${JSON.stringify(bounds)}`);
}
const extent = [
  bounds.max[0] - bounds.min[0],
  bounds.max[1] - bounds.min[1],
  bounds.max[2] - bounds.min[2],
];
if (Math.max(...extent) <= 0) {
  throw new Error(`Optimized GLB has degenerate bounds: ${JSON.stringify(bounds)}`);
}

console.log(
  JSON.stringify({
    prototypesRemoved,
    duplicateNodesRemoved,
    before,
    after,
    bounds,
    extensionsUsed: document.getRoot().listExtensionsUsed().map((ext) => ext.extensionName),
  }),
);
