// Astro integration. After the build it writes WebP copies of the JPG/PNG files into dist/ and points
// <img> tags and CSS backgrounds at them. Wide photos also get smaller versions for phones (srcset).
// Every image also gets its width and height. Originals stay in dist/ for social previews and old links. Source files are never changed.
import { readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const WIDE = 900;          // only photos wider than this get extra sizes
const SIZES = [640, 1024];
const walk = (d) => readdirSync(d).flatMap((n) => { const f = join(d, n); return statSync(f).isDirectory() ? walk(f) : [f]; });

export default function optimizeImages() {
  return {
    name: 'jms-optimize-images',
    hooks: {
      'astro:build:done': async ({ dir, logger }) => {
        const root = fileURLToPath(dir);
        const files = walk(root);
        const map = new Map(); const dims = new Map(); let before = 0; let after = 0;
        for (const f of files.filter((x) => /\.(jpe?g|png)$/i.test(x))) {
          const url = '/' + relative(root, f).split(sep).join('/');
          const src = readFileSync(f);
          const { width, height, orientation } = await sharp(src).metadata();
          dims.set(url, orientation >= 5 ? [height, width] : [width, height]);
          const out = await sharp(src).rotate().webp({ quality: 80, alphaQuality: 90, effort: 5 }).toBuffer();
          if (out.length >= src.length) continue; // already smaller as it is
          // keep the extension in the name: a.jpg and a.png must not collide
          writeFileSync(f + '.webp', out);
          before += src.length; after += out.length;
          const set = [];
          if (width > WIDE && /\.jpe?g$/i.test(f)) {
            for (const w of SIZES.filter((s) => s < width)) {
              writeFileSync(`${f}.${w}.webp`, await sharp(src).rotate().resize({ width: w }).webp({ quality: 78, effort: 5 }).toBuffer());
              set.push(`${url}.${w}.webp ${w}w`);
            }
            set.push(`${url}.webp ${width}w`);
          }
          map.set(url, set.join(', '));
        }
        for (const f of files.filter((x) => /\.(html|css)$/.test(x))) {
          const s = readFileSync(f, 'utf8');
          const t = f.endsWith('.css')
            ? s.replace(/url\((["']?)(\/[^"')]+)\1\)/g, (m, q, u) => (map.has(u) ? `url(${q}${u}.webp${q})` : m))
            : s.replace(/<img\b[^>]*>/g, (tag) => tag.replace(/\ssrc="([^"]+)"/, (m, u) => {
                // reserve the image's space so the page does not jump as it loads, and never hold up scrolling to decode it
                const size = dims.has(u) && !/\swidth=/.test(tag) ? ` width="${dims.get(u)[0]}" height="${dims.get(u)[1]}"` : '';
                const extra = size + (/\sloading="lazy"/.test(tag) ? ' decoding="async"' : '');
                if (!map.has(u)) return m + extra;
                const set = map.get(u);
                return ` src="${u}.webp"` + (set ? ` srcset="${set}" ${/\ssizes=/.test(tag) ? '' : ' sizes="100vw"'}` : '') + extra;
              }));
          if (t !== s) writeFileSync(f, t);
        }
        logger.info(`${map.size} images: ${(before / 1e6).toFixed(1)} MB -> ${(after / 1e6).toFixed(1)} MB as WebP`);
      },
    },
  };
}
