import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { packTrueType } from './packTrueType';

const fonts = ['Almarai-Light', 'Almarai-Regular', 'Almarai-Bold', 'Almarai-ExtraBold', 'Alexandria-Variable'];

export async function prepareAssets() {
  const root = join(process.cwd(), 'public');
  const output = join(root, 'optimized');
  await mkdir(output, { recursive: true });

  for (const name of fonts) {
    const source = await readFile(join(root, 'fonts', name + '.ttf'));
    const result = packTrueType(source);
    await writeFile(join(output, name + '.woff2'), result);
    console.info(`[assets] ${name}: ${source.length} -> ${result.length} bytes`);
  }

  // Preserve the original canvas, alpha and aspect ratio. The mark is also
  // used by the larger category tile. Keep enough pixels for high-DPI screens.
  const logos = { 'mark-light': 384, 'beside-light': 724, 'v6-logo-dark': 528, 'v6-logo-light': 528 };
  for (const [name, width] of Object.entries(logos)) {
    const source = await readFile(join(root, 'images', 'logo', name + '.png'));
    const { data: result, info } = await sharp(source)
      .resize({ width, withoutEnlargement: true })
      .webp({ lossless: true })
      .toBuffer({ resolveWithObject: true });
    const decoded = await sharp(result).metadata();
    if (decoded.format !== 'webp' || decoded.width !== info.width || decoded.height !== info.height) {
      throw new Error('Invalid WebP output: ' + name);
    }
    await writeFile(join(output, name + '.webp'), result);
    console.info(`[assets] ${name}: ${source.length} -> ${result.length} bytes`);
  }
}
