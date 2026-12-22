import { PNG } from "pngjs";
import { inflateSync } from "node:zlib";
import { LOGO_LIMITS, OpenAiExportError } from "./openAiPluginConfig";

const invalidPng = () => new OpenAiExportError(400, "INVALID_LOGO_PNG", "Logo must be a valid static square PNG, 48–1024 pixels, at most 1 MiB, supplied as base64 or a PNG data URL.");
const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const crcTable = Uint32Array.from({ length: 256 }, (_, value) => {
  for (let bit = 0; bit < 8; bit++) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  return value >>> 0;
});
function crc32(bytes: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = crcTable[(crc ^ byte) & 255] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** Bounded decode plus re-encode removes all ancillary metadata and hidden bytes. */
export function normalizeOpenAiLogo(value: string | undefined): Buffer | undefined {
  if (value === undefined) return undefined;
  try {
    const encoded = value.startsWith("data:image/png;base64,") ? value.slice(22) : value;
    if (!encoded || encoded.length > 4 * Math.ceil(LOGO_LIMITS.maxBytes / 3) || encoded.length % 4 !== 0 ||
        !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) throw invalidPng();
    const bytes = Buffer.from(encoded, "base64");
    if (bytes.toString("base64") !== encoded || bytes.length > LOGO_LIMITS.maxBytes || bytes.length < 45 ||
        !bytes.subarray(0, 8).equals(signature) || bytes.readUInt32BE(8) !== 13 || bytes.toString("ascii", 12, 16) !== "IHDR") throw invalidPng();
    const width = bytes.readUInt32BE(16), height = bytes.readUInt32BE(20);
    if (width !== height || width < LOGO_LIMITS.minDimension || width > LOGO_LIMITS.maxDimension) throw invalidPng();
    const depth = bytes[24], color = bytes[25], interlace = bytes[28];
    const channels: Record<number, number> = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };
    const depths: Record<number, number[]> = { 0: [1, 2, 4, 8, 16], 2: [8, 16], 3: [1, 2, 4, 8], 4: [8, 16], 6: [8, 16] };
    if (!depths[color]?.includes(depth) || bytes[26] !== 0 || bytes[27] !== 0 || interlace > 1) throw invalidPng();
    const compressed: Buffer[] = [];
    let offset = 8, ended = false, idatEnded = false;
    while (offset < bytes.length) {
      if (offset + 12 > bytes.length) throw invalidPng();
      const size = bytes.readUInt32BE(offset), end = offset + 12 + size;
      if (end > bytes.length) throw invalidPng();
      const kind = bytes.toString("ascii", offset + 4, offset + 8);
      if (!/^[A-Za-z]{4}$/.test(kind) || kind[2] !== kind[2].toUpperCase() ||
          crc32(bytes.subarray(offset + 4, end - 4)) !== bytes.readUInt32BE(end - 4)) throw invalidPng();
      if ((kind === "IHDR" && offset !== 8) || ["acTL", "fcTL", "fdAT"].includes(kind)) throw invalidPng();
      if (kind === "IDAT") {
        if (idatEnded) throw invalidPng();
        compressed.push(bytes.subarray(offset + 8, end - 4));
      } else if (compressed.length) idatEnded = true;
      if (kind === "IEND") {
        if (size !== 0 || end !== bytes.length || !compressed.length) throw invalidPng();
        ended = true;
      }
      offset = end;
    }
    if (!ended) throw invalidPng();
    // Bound zlib before pngjs (whose interlaced path otherwise inflates without a cap).
    const passes = interlace ? [[0, 0, 8, 8], [4, 0, 8, 8], [0, 4, 4, 8], [2, 0, 4, 4], [0, 2, 2, 4], [1, 0, 2, 2], [0, 1, 1, 2]] : [[0, 0, 1, 1]];
    const expected = passes.reduce((sum, [x, y, dx, dy]) => {
      const w = Math.max(0, Math.ceil((width - x) / dx)), h = Math.max(0, Math.ceil((height - y) / dy));
      return sum + (w && h ? (1 + Math.ceil(w * channels[color] * depth / 8)) * h : 0);
    }, 0);
    const compressedBytes = Buffer.concat(compressed);
    const inflated = inflateSync(compressedBytes, { maxOutputLength: expected });
    if (inflated.length !== expected) throw invalidPng();
    const decoded = PNG.sync.read(bytes, { checkCRC: true });
    if (decoded.width !== width || decoded.height !== height || decoded.data.length !== width * height * 4) throw invalidPng();
    decoded.gamma = 0;
    const clean = PNG.sync.write(decoded, { colorType: 6, inputColorType: 6, bitDepth: 8 });
    if (clean.length > LOGO_LIMITS.maxBytes) throw invalidPng();
    return clean;
  } catch { throw invalidPng(); }
}
