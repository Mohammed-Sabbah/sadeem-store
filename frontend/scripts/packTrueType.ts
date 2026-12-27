import { brotliCompressSync, constants } from 'node:zlib';

// W3C WOFF2 §4.1. Keep TrueType tables intact (including Arabic shaping,
// hinting and variable font axes). Only the container and compression change.
const tags = [
  'cmap head hhea hmtx maxp name OS/2 post cvt_ fpgm glyf loca prep CFF_ VORG EBDT',
  'EBLC gasp hdmx kern LTSH PCLT VDMX vhea vmtx BASE GDEF GPOS GSUB EBSC JSTF MATH',
  'CBDT CBLC COLR CPAL SVG_ sbix acnt avar bdat bloc bsln cvar fdsc feat fmtx fvar',
  'gvar hsty just lcar mort morx opbd prop trak Zapf Silf Glat Gloc Feat Sill',
].join(' ').split(' ').map(tag => tag.replace('_', ' '));

function base128(value: number) {
  const bytes = [value & 127];
  for (value >>>= 7; value; value >>>= 7) bytes.unshift(128 | (value & 127));
  return bytes;
}

export function packTrueType(font: Buffer) {
  if (font.readUInt32BE(0) !== 0x10000) throw new Error('Expected a TrueType font');
  const count = font.readUInt16BE(4);
  const directory: number[] = [];
  const tables: Buffer[] = [];
  let sfntSize = 12 + count * 16;
  for (let i = 0; i < count; i++) {
    const entry = 12 + i * 16;
    const tag = font.toString('ascii', entry, entry + 4);
    const start = font.readUInt32BE(entry + 8);
    const size = font.readUInt32BE(entry + 12);
    if (start + size > font.length) throw new Error('Truncated table: ' + tag);
    const index = tags.indexOf(tag);
    // The null transform uses version 3 for glyf/loca and 0 otherwise.
    const version = tag === 'glyf' || tag === 'loca' ? 0xc0 : 0;
    if (index < 0) directory.push(63, ...font.subarray(entry, entry + 4));
    else directory.push(version | index);
    directory.push(...base128(size));
    tables.push(font.subarray(start, start + size));
    sfntSize += Math.ceil(size / 4) * 4;
  }
  const compressed = brotliCompressSync(Buffer.concat(tables), {
    params: { [constants.BROTLI_PARAM_QUALITY]: 9 },
  });
  const output = Buffer.alloc(Math.ceil((48 + directory.length + compressed.length) / 4) * 4);
  output.write('wOF2');
  output.writeUInt32BE(0x10000, 4);
  output.writeUInt32BE(output.length, 8);
  output.writeUInt16BE(count, 12);
  output.writeUInt32BE(sfntSize, 16);
  output.writeUInt32BE(compressed.length, 20);
  output.writeUInt16BE(1, 24);
  output.set(directory, 48);
  output.set(compressed, 48 + directory.length);
  return output;
}
