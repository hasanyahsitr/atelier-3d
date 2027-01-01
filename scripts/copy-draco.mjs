import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = path.join(root, 'node_modules', 'three', 'examples', 'jsm', 'libs', 'draco', 'gltf');
const dstDir = path.join(root, 'public', 'draco');

if (!fs.existsSync(srcDir)) {
  console.error(`Draco source directory not found: ${srcDir}`);
  process.exit(1);
}

fs.rmSync(dstDir, { recursive: true, force: true });
fs.mkdirSync(dstDir, { recursive: true });

const files = fs.readdirSync(srcDir).filter((f) =>
  f.endsWith('.js') || f.endsWith('.wasm')
);

for (const file of files) {
  fs.copyFileSync(path.join(srcDir, file), path.join(dstDir, file));
}

console.log(`Copied ${files.length} Draco decoder files to public/draco/`);
