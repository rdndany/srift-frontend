// Draws SolRift's favicon set and its social share image, in the game's own pixel-art style, with no outside tools but `sharp`.
//
//   node scripts/make-icons.mjs
//
// Writes (all committed, so a build never needs this script):
//   apps/web/src/app/icon.svg        the tab icon (a vector of the 16x16 pixel grid, corners cut)
//   apps/web/src/app/favicon.ico     16, 32 and 48 px for browsers that ask for /favicon.ico
//   apps/web/src/app/apple-icon.png  180 px, full bleed (iOS rounds it itself)
//   apps/web/public/icon-192.png     the web app manifest's icons (see src/app/manifest.ts)
//   apps/web/public/icon-512.png
//   apps/web/public/og.jpg           1200x630 for link previews: the hero art with the logo on it
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const web = path.join(root, 'apps', 'web');

// ---- the letters: a 5 x 7 pixel font, only what the logo needs ------------------------------------------------------
const FONT = {
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  I: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '#####'],
  F: ['#####', '#....', '#....', '####.', '#....', '#....', '#....'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
};

const GOLD_TOP = '#ffe27d';
const GOLD_MID = '#f3c15a';
const GOLD_LOW = '#d99a2a';
const SHADOW = '#5b2aa8';
const BG = '#150a26';
const BG_EDGE = '#1f1138';

/** A rectangle list for one block of pixels, merged along rows, as SVG. */
function rects(cells, unit, ox = 0, oy = 0) {
  const rows = new Map();
  for (const c of cells) {
    const k = `${c.y}|${c.color}`;
    if (!rows.has(k)) rows.set(k, []);
    rows.get(k).push(c.x);
  }
  const out = [];
  for (const [k, xs] of rows) {
    const [y, color] = k.split('|');
    xs.sort((a, b) => a - b);
    let start = xs[0];
    let prev = xs[0];
    const flush = () => out.push(`<rect x="${ox + start * unit}" y="${oy + Number(y) * unit}" width="${(prev - start + 1) * unit}" height="${unit}" fill="${color}"/>`);
    for (let i = 1; i < xs.length; i++) {
      if (xs[i] !== prev + 1) {
        flush();
        start = xs[i];
      }
      prev = xs[i];
    }
    flush();
  }
  return out.join('');
}

/** The tab icon on a 16 x 16 grid: a dark tile, a gold block-letter S with a violet shadow. `cut` takes the four corner pixels off. */
function iconCells(cut) {
  const cells = [];
  const at = new Map();
  const put = (x, y, color) => {
    at.set(`${x},${y}`, color);
  };
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      if (cut && (x === 0 || x === 15) && (y === 0 || y === 15)) continue;
      // a one-pixel bevel round the tile
      put(x, y, x === 0 || y === 0 || x === 15 || y === 15 ? BG_EDGE : BG);
    }
  }
  const glyph = FONT.S;
  // each pixel of the 5 x 7 letter is a 2 x 2 block of the grid: a 10 x 14 letter, centred, in gold that darkens down the letter
  const left = 3;
  const top = 1;
  for (let gy = 0; gy < 7; gy++) {
    for (let gx = 0; gx < 5; gx++) {
      if (glyph[gy][gx] !== '#') continue;
      for (let dy = 0; dy < 2; dy++) {
        for (let dx = 0; dx < 2; dx++) {
          const x = left + gx * 2 + dx;
          const y = top + gy * 2 + dy;
          put(x, y, y <= 5 ? GOLD_TOP : y <= 9 ? GOLD_MID : GOLD_LOW);
        }
      }
    }
  }
  for (const [k, color] of at) {
    const [x, y] = k.split(',').map(Number);
    cells.push({ x, y, color });
  }
  return cells;
}

const iconSvg = (cut) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" width="16" height="16" shape-rendering="crispEdges">${rects(iconCells(cut), 1)}</svg>\n`;

// ---- the share image: the hero art, a dark fade, and the logo in blocks -----------------------------------------------
function logoSvg(width, height, scale, left, bottom) {
  const word = 'SOLRIFT';
  const gap = 1; // columns between letters
  const letters = [];
  let col = 0;
  for (const ch of word) {
    const glyph = FONT[ch];
    for (let gy = 0; gy < 7; gy++) {
      for (let gx = 0; gx < 5; gx++) {
        if (glyph[gy][gx] === '#') letters.push({ x: col + gx, y: gy });
      }
    }
    col += 5 + gap;
  }
  const w = (col - gap) * scale;
  const h = 7 * scale;
  const x0 = left;
  const y0 = height - bottom - h;
  const blocks = [];
  const shadow = [];
  for (const c of letters) {
    const x = x0 + c.x * scale;
    const y = y0 + c.y * scale;
    const color = c.y <= 2 ? GOLD_TOP : c.y <= 4 ? GOLD_MID : GOLD_LOW;
    shadow.push(`<rect x="${x + scale * 0.16}" y="${y + scale * 0.16}" width="${scale}" height="${scale}" fill="${SHADOW}"/>`);
    // a block with a light top-left edge and a dark bottom-right one, the way the game's blocks are lit
    blocks.push(`<rect x="${x}" y="${y}" width="${scale}" height="${scale}" fill="${color}"/>`);
    blocks.push(`<rect x="${x}" y="${y}" width="${scale}" height="${scale * 0.14}" fill="#fff6c4" opacity="0.85"/>`);
    blocks.push(`<rect x="${x}" y="${y + scale * 0.86}" width="${scale}" height="${scale * 0.14}" fill="#8a5410" opacity="0.8"/>`);
  }
  return {
    width: w,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" shape-rendering="crispEdges">
<defs><linearGradient id="f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b0516" stop-opacity="0"/><stop offset="0.55" stop-color="#0b0516" stop-opacity="0.35"/><stop offset="1" stop-color="#0b0516" stop-opacity="0.92"/></linearGradient>
<linearGradient id="v" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#0b0516" stop-opacity="0.55"/><stop offset="0.6" stop-color="#0b0516" stop-opacity="0"/></linearGradient></defs>
<rect width="${width}" height="${height}" fill="url(#v)"/>
<rect width="${width}" height="${height}" fill="url(#f)"/>
${shadow.join('')}${blocks.join('')}</svg>`,
  };
}

async function main() {
  const write = (file, data) => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, data);
    console.log('wrote', path.relative(root, file), `${(fs.statSync(file).size / 1024).toFixed(1)} KB`);
  };

  // the vector tab icon
  write(path.join(web, 'src', 'app', 'icon.svg'), iconSvg(true));

  // the raster ones, drawn from the same grid so every size is the same picture
  const tile = Buffer.from(iconSvg(true));
  const full = Buffer.from(iconSvg(false));
  const png = (svg, size) => sharp(svg, { density: Math.max(72, size * 6) }).resize(size, size, { kernel: 'nearest' }).png().toBuffer();

  const ico = await Promise.all([16, 32, 48].map((s) => png(tile, s)));
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(ico.length, 4);
  let offset = 6 + 16 * ico.length;
  const entries = ico.map((data, i) => {
    const size = [16, 32, 48][i];
    const e = Buffer.alloc(16);
    e.writeUInt8(size, 0);
    e.writeUInt8(size, 1);
    e.writeUInt8(0, 2);
    e.writeUInt8(0, 3);
    e.writeUInt16LE(1, 4);
    e.writeUInt16LE(32, 6);
    e.writeUInt32LE(data.length, 8);
    e.writeUInt32LE(offset, 12);
    offset += data.length;
    return e;
  });
  write(path.join(web, 'src', 'app', 'favicon.ico'), Buffer.concat([header, ...entries, ...ico]));
  write(path.join(web, 'src', 'app', 'apple-icon.png'), await png(full, 180));
  write(path.join(web, 'public', 'icon-192.png'), await png(full, 192));
  write(path.join(web, 'public', 'icon-512.png'), await png(full, 512));

  // the link preview
  const W = 1200;
  const H = 630;
  const hero = path.join(web, 'public', 'art', 'solrift-hero.jpg');
  const logo = logoSvg(W, H, 15, 64, 56);
  const og = await sharp(hero)
    .resize(W, H, { fit: 'cover', position: 'centre' })
    .composite([{ input: Buffer.from(logo.svg) }])
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer();
  write(path.join(web, 'public', 'og.jpg'), og);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
