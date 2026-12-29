import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const vendorDir = path.join(root, 'www', 'vendor', 'three');

const copies = [
  {
    src: path.join(root, 'node_modules', 'three', 'build', 'three.module.js'),
    dest: path.join(vendorDir, 'three.module.js'),
  },
  {
    src: path.join(root, 'node_modules', 'three', 'examples', 'jsm', 'environments', 'RoomEnvironment.js'),
    dest: path.join(vendorDir, 'environments', 'RoomEnvironment.js'),
  },
];

for (const { src, dest } of copies) {
  if (!fs.existsSync(src)) {
    throw new Error(`Missing Three.js file: ${src}. Run npm install first.`);
  }
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
  console.log(`Copied ${path.relative(root, src)} -> ${path.relative(root, dest)}`);
}

// Rewrite CDN importmap in www/index.html to local offline vendor files
const indexPath = path.join(root, 'www', 'index.html');
let html = fs.readFileSync(indexPath, 'utf8');

const cdnCore = 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';
const cdnAddons = 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/';

if (html.includes(cdnCore)) {
  html = html.replace(cdnCore, './vendor/three/three.module.js');
}
if (html.includes(cdnAddons)) {
  html = html.replace(cdnAddons, './vendor/three/');
}

fs.writeFileSync(indexPath, html, 'utf8');
console.log('Updated www/index.html importmap to offline local Three.js bundle.');
