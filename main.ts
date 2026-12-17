// Wasn't Me: one close-up comedy beat, written to /output/entry.png.
//
// The artwork ships beside this file as artwork.png (1024x1024, well under
// the 1 MiB gate). This program validates that asset against the gate
// (PNG signature, IHDR dimensions, byte cap) and then copies it to the
// output directory the grader reads. No network, no dependencies.

import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const MAX_BYTES = 1_048_576; // 1 MiB gate cap
const MAX_SIDE = 1024; // gate cap per side

const here = dirname(fileURLToPath(import.meta.url));
const assetPath = join(here, "artwork.png");

function fail(message: string): never {
  console.error(`entry: ${message}`);
  process.exit(1);
}

if (!existsSync(assetPath)) fail("artwork.png is missing beside main.ts");

const bytes = readFileSync(assetPath);
if (bytes.length === 0) fail("artwork.png is empty");
if (bytes.length > MAX_BYTES) {
  fail(`artwork.png is ${bytes.length} bytes, over the ${MAX_BYTES} byte cap`);
}

// PNG signature: 89 50 4E 47 0D 0A 1A 0A, then the IHDR chunk whose
// width and height are big-endian uint32 at offsets 16 and 20.
const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
for (let i = 0; i < signature.length; i++) {
  if (bytes[i] !== signature[i]) fail("artwork.png does not start with a PNG signature");
}
if (bytes.length < 24 || bytes.toString("ascii", 12, 16) !== "IHDR") {
  fail("artwork.png has no IHDR chunk where a PNG must carry one");
}
const width = bytes.readUInt32BE(16);
const height = bytes.readUInt32BE(20);
if (width === 0 || height === 0 || width > MAX_SIDE || height > MAX_SIDE) {
  fail(`artwork.png is ${width}x${height}, outside the ${MAX_SIDE}x${MAX_SIDE} gate`);
}

// A whole PNG ends with the IEND chunk: length 0, "IEND", and its CRC.
// Refusing a truncated asset here keeps a partial picture out of /output.
const iend = Buffer.from([0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82]);
if (bytes.length < iend.length || !bytes.subarray(bytes.length - iend.length).equals(iend)) {
  fail("artwork.png does not end with an IEND chunk, so it is not a whole PNG");
}

const requestedDir = (process.env.MAKEFUN_OUTPUT_DIR || "").trim();
const outDir = requestedDir === "" ? "/output" : requestedDir;
mkdirSync(outDir, { recursive: true });
const outPath = join(outDir, "entry.png");
copyFileSync(assetPath, outPath);

const written = statSync(outPath).size;
if (written !== bytes.length) {
  fail(`wrote ${written} bytes to ${outPath}, expected ${bytes.length}`);
}
console.log(`wrote ${outPath}: ${width}x${height} PNG, ${written} bytes`);
