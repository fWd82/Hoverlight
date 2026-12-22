import { copyFile, mkdir } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
await mkdir(new URL('demo/assets/', root), { recursive: true });
const files = [
  ['extension/content.js', 'demo/assets/cinema.js'],
  ['extension/cinema.css', 'demo/assets/cinema.css'],
  ...[32, 48, 128].map(size => [`extension/icons/hoverlight-${size}.png`, `demo/assets/hoverlight-${size}.png`])
];
for (const [source, destination] of files) await copyFile(new URL(source, root), new URL(destination, root));
console.log('Prepared self-contained demo/ with the current extension runtime and icons.');
