/**
 * Rasterises the brand mark into every icon size and format the site needs.
 *
 *   node scripts/generate-icons.mjs
 *
 * THE MARK IS NOT FINAL. Everything below is derived from the single image at
 * SOURCE, so changing the brand mark is: replace that one file, re-run this
 * script, done. Nothing else in the codebase references an icon by shape or
 * colour, and no icon is hand-edited.
 *
 * `sharp` ships with Next.js for image optimisation, so there is no extra
 * dependency to install.
 *
 * Outputs:
 *   app/favicon.ico                           16+32+48  browser tab, legacy
 *   app/icon.png                              512×512   modern favicon
 *   app/apple-icon.png                        180×180   iOS home screen
 *   public/assets/icons/icon-192.png          192×192   manifest
 *   public/assets/icons/icon-512.png          512×512   manifest
 *   public/assets/icons/icon-maskable-512.png 512×512   manifest, maskable
 */
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import sharp from 'sharp';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

/**
 * Note the extension is a lie: this file is JPEG data with a `.png` name.
 * Sharp sniffs the actual format so reading it is fine, but it is why every
 * output below is re-encoded rather than copied — serving JPEG bytes under a
 * `.png` URL makes Next send `Content-Type: image/png` for them.
 */
const SOURCE = join(root, 'public/assets/icons/wolf-logo1.png');

/** Matches the mark's own background and `--surface-0` in the dark theme. */
const BACKGROUND = { r: 0x09, g: 0x0b, b: 0x0e, alpha: 1 };

/**
 * The mark sits inside a decorative ring with roughly 8% of empty frame
 * outside it. That margin is invisible at 512px and fatal at 16px, where the
 * wolf becomes an unreadable smudge. Trimming it enlarges the subject in every
 * output without cropping into the ring itself.
 */
const TRIM_RATIO = 0.07;

/**
 * Android masks a maskable icon to whatever shape the launcher uses and can
 * crop up to 20% off each edge doing it. Anything inside the outer 10% band is
 * not guaranteed to survive, so the mark is inset to 80% on a full-bleed
 * background rather than reaching the edges.
 */
const MASKABLE_SAFE_RATIO = 0.8;

/** Source with the dead outer margin removed, as a square PNG buffer. */
async function croppedMark() {
  const image = sharp(SOURCE);
  const { width = 0, height = 0 } = await image.metadata();
  const inset = Math.round(Math.min(width, height) * TRIM_RATIO);

  return image
    .extract({
      left: inset,
      top: inset,
      width: width - inset * 2,
      height: height - inset * 2,
    })
    .png()
    .toBuffer();
}

/**
 * PNG is a poor container for this mark — it is a low-poly illustration full of
 * smooth metallic gradients, and straight truecolour PNG encodes a 512px copy
 * at over 400 KB. The manifest icons are downloaded on install and the favicon
 * on first paint, so that size is not free.
 *
 * Palette quantisation gets the same 512px icon under 100 KB with no visible
 * banding at any size the icon is ever displayed at. `dither` is deliberately
 * low: the default scatters noise through the flat black background, which
 * costs bytes and shows up as speckle on a dark browser tab.
 */
async function square(mark, size) {
  return sharp(mark)
    .resize(size, size, { fit: 'contain', background: BACKGROUND })
    .png({ compressionLevel: 9, palette: true, quality: 90, dither: 0.4 })
    .toBuffer();
}

/**
 * Same geometry, but truecolour RGBA rather than palette.
 *
 * Next decodes `app/favicon.ico` at build time to derive its sizes, and its ICO
 * reader rejects a palette PNG outright — "The PNG is not in RGBA format"
 * fails the whole build. `ensureAlpha` also guarantees the channel is present
 * even though the source is opaque. At 16–48px the extra bytes are noise.
 */
async function squareRgba(mark, size) {
  return sharp(mark)
    .resize(size, size, { fit: 'contain', background: BACKGROUND })
    .ensureAlpha()
    .png({ compressionLevel: 9 })
    .toBuffer();
}

/**
 * Builds a real multi-resolution .ico.
 *
 * Sharp cannot write ICO, but the format has allowed whole PNG files as its
 * per-entry payload since Vista, so the container is just a 6-byte header plus
 * one 16-byte directory entry per size. Writing it here keeps the favicon
 * derived from the same source as everything else instead of being a stale
 * binary nobody can regenerate.
 */
function buildIco(images) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: icon
  header.writeUInt16LE(images.length, 4);

  const directory = Buffer.alloc(16 * images.length);
  let offset = header.length + directory.length;

  images.forEach(({ size, data }, index) => {
    const entry = index * 16;
    // 0 encodes 256; every size here is smaller, so a plain write is correct.
    directory.writeUInt8(size >= 256 ? 0 : size, entry);
    directory.writeUInt8(size >= 256 ? 0 : size, entry + 1);
    directory.writeUInt8(0, entry + 2); // palette size (0 = truecolour)
    directory.writeUInt8(0, entry + 3); // reserved
    directory.writeUInt16LE(1, entry + 4); // colour planes
    directory.writeUInt16LE(32, entry + 6); // bits per pixel
    directory.writeUInt32LE(data.length, entry + 8);
    directory.writeUInt32LE(offset, entry + 12);
    offset += data.length;
  });

  return Buffer.concat([header, directory, ...images.map((image) => image.data)]);
}

function report(label, detail, bytes) {
  console.log(`${label.padEnd(42)} ${detail.padEnd(9)} ${(bytes / 1024).toFixed(1)} KB`);
}

async function main() {
  const mark = await croppedMark();

  const targets = [
    { size: 512, out: 'app/icon.png' },
    { size: 180, out: 'app/apple-icon.png' },
    { size: 192, out: 'public/assets/icons/icon-192.png' },
    { size: 512, out: 'public/assets/icons/icon-512.png' },
  ];

  for (const { size, out } of targets) {
    const png = await square(mark, size);
    await writeFile(join(root, out), png);
    report(out, `${size}×${size}`, png.length);
  }

  const icoSizes = [16, 32, 48];
  const ico = buildIco(
    await Promise.all(icoSizes.map(async (size) => ({ size, data: await squareRgba(mark, size) }))),
  );
  await writeFile(join(root, 'app/favicon.ico'), ico);
  report('app/favicon.ico', icoSizes.join('+'), ico.length);

  const maskableSize = 512;
  const inner = await square(mark, Math.round(maskableSize * MASKABLE_SAFE_RATIO));
  const maskable = await sharp({
    create: { width: maskableSize, height: maskableSize, channels: 4, background: BACKGROUND },
  })
    .composite([{ input: inner, gravity: 'centre' }])
    .png({ compressionLevel: 9 })
    .toBuffer();

  const maskableOut = 'public/assets/icons/icon-maskable-512.png';
  await writeFile(join(root, maskableOut), maskable);
  report(maskableOut, '512×512', maskable.length);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
