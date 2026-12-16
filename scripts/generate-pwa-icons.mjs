import { Buffer } from 'node:buffer';
import { mkdirSync, writeFileSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';

// Match --color-primary and --color-on-primary in src/index.css.
const background = '#8f4835';
const foreground = '#fff8f1';
const gridSize = 16;
const letter = [
  { x: 5, y: 4, width: 2, height: 9 },
  { x: 7, y: 4, width: 4, height: 2 },
  { x: 9, y: 6, width: 2, height: 2 },
  { x: 7, y: 8, width: 4, height: 2 }
];

function pngChunk(name, data) {
  const type = Buffer.from(name);
  const chunk = Buffer.alloc(12 + data.length);
  chunk.writeUInt32BE(data.length);
  type.copy(chunk, 4);
  data.copy(chunk, 8);
  chunk.writeUInt32BE(crc32(data, crc32(type)), 8 + data.length);
  return chunk;
}

function createPng(size) {
  const channels = 3;
  const rowLength = 1 + size * channels; // Each row starts with a filter byte of 0.
  const pixels = Buffer.alloc(size * rowLength);
  const backgroundRgb = Buffer.from(background.slice(1), 'hex');
  const foregroundRgb = Buffer.from(foreground.slice(1), 'hex');
  const scale = size / gridSize;

  for (let row = 0; row < size; row++) {
    const rowStart = row * rowLength + 1;
    pixels.fill(backgroundRgb, rowStart, rowStart + size * channels);
    for (const { x, y, width, height } of letter) {
      if (row >= y * scale && row < (y + height) * scale) {
        pixels.fill(
          foregroundRgb,
          rowStart + x * scale * channels,
          rowStart + (x + width) * scale * channels
        );
      }
    }
  }

  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8; // Bits per channel.
  header[9] = 2; // Truecolor (RGB).
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    pngChunk('IHDR', header),
    pngChunk('IDAT', deflateSync(pixels)),
    pngChunk('IEND', Buffer.alloc(0))
  ]);
}

const svgLetter = letter
  .map(
    ({ x, y, width, height }) =>
      `    <rect x="${x}" y="${y}" width="${width}" height="${height}" />`
  )
  .join('\n');
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${gridSize} ${gridSize}">
  <rect width="${gridSize}" height="${gridSize}" fill="${background}" />
  <g fill="${foreground}">
${svgLetter}
  </g>
</svg>
`;

mkdirSync('public', { recursive: true });
writeFileSync('public/favicon.svg', svg);
for (const size of [192, 512]) {
  writeFileSync(`public/icon-${size}.png`, createPng(size));
}
