#!/usr/bin/env node
/**
 * Zero-dependency Web OTA Bundle Packer for One Basket (一篮子).
 * Runs after `npm run build` and generates:
 *   - dist/ota/bundle.zip     (full static web bundle excluding dist/ota)
 *   - dist/ota/manifest.json  (version, minNativeVersion, url, sha256, sizeBytes, builtAt)
 * Deployed automatically to Cloudflare Pages (https://one-basket.pages.dev/ota/).
 */

import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT, 'dist');
const OTA_DIR = path.join(DIST_DIR, 'ota');
const PUBLIC_BASE_URL =
  process.env.OTA_PUBLIC_BASE_URL?.replace(/\/+$/, '') ||
  'https://one-basket.pages.dev/ota';

// Minimum Android APK native version required for current JS/bridge features
const MIN_NATIVE_VERSION = '0.4.0';

// Precomputed CRC32 table for standard ZIP generation
const CRC32_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC32_TABLE[i] = c >>> 0;
}

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = CRC32_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function createZipBuffer(files) {
  const localChunks = [];
  const centralChunks = [];
  let offset = 0;

  for (const { name, data } of files) {
    const nameBuf = Buffer.from(name, 'utf8');
    const crc = crc32(data);
    const compressed = zlib.deflateRawSync(data, { level: 9 });
    const useDeflate = compressed.length < data.length;
    const payload = useDeflate ? compressed : data;
    const method = useDeflate ? 8 : 0;

    // Local file header (30 bytes + filename)
    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4); // version needed
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8 flag
    localHeader.writeUInt16LE(method, 8);
    localHeader.writeUInt16LE(0, 10); // mod time
    localHeader.writeUInt16LE(0, 12); // mod date
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(payload.length, 18);
    localHeader.writeUInt32LE(data.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localChunks.push(localHeader, nameBuf, payload);

    // Central directory header (46 bytes + filename)
    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4); // version made by
    centralHeader.writeUInt16LE(20, 6); // version needed
    centralHeader.writeUInt16LE(0x0800, 8); // UTF-8 flag
    centralHeader.writeUInt16LE(method, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(payload.length, 20);
    centralHeader.writeUInt32LE(data.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralChunks.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + payload.length;
  }

  const centralDir = Buffer.concat(centralChunks);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localChunks, centralDir, eocd]);
}

async function collectDistFiles(dir, baseDir = dir) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const results = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    const rel = path.relative(baseDir, full).replace(/\\/g, '/');
    if (rel === 'ota' || rel.startsWith('ota/')) continue;
    if (entry.name === '_headers' || entry.name === '_redirects') continue;
    if (entry.isDirectory()) {
      results.push(...(await collectDistFiles(full, baseDir)));
    } else if (entry.isFile()) {
      const data = await fs.readFile(full);
      results.push({ name: rel, data });
    }
  }
  return results;
}

function getShortGitSha() {
  try {
    return execSync('git rev-parse --short=7 HEAD', { cwd: ROOT, encoding: 'utf8' }).trim();
  } catch {
    return Date.now().toString(36);
  }
}

async function main() {
  const pkg = JSON.parse(await fs.readFile(path.join(ROOT, 'package.json'), 'utf8'));
  const files = await collectDistFiles(DIST_DIR);
  if (!files.some((f) => f.name === 'index.html')) {
    throw new Error('dist/index.html not found; run `npm run build` first');
  }

  const zipBuffer = createZipBuffer(files);
  const sha256 = crypto.createHash('sha256').update(zipBuffer).digest('hex');
  const shortSha = getShortGitSha();
  const otaVersion = `${pkg.version}-${shortSha}`;

  await fs.mkdir(OTA_DIR, { recursive: true });
  await fs.writeFile(path.join(OTA_DIR, 'bundle.zip'), zipBuffer);

  const manifest = {
    version: otaVersion,
    appVersion: pkg.version,
    minNativeVersion: MIN_NATIVE_VERSION,
    url: `${PUBLIC_BASE_URL}/bundle.zip?v=${encodeURIComponent(otaVersion)}`,
    sha256,
    sizeBytes: zipBuffer.length,
    builtAt: new Date().toISOString(),
  };

  await fs.writeFile(
    path.join(OTA_DIR, 'manifest.json'),
    `${JSON.stringify(manifest, null, 2)}\n`,
    'utf8'
  );

  console.log(
    `[ota:pack] Built dist/ota/bundle.zip (${(zipBuffer.length / 1024).toFixed(1)} KB, version=${otaVersion}, sha256=${sha256.slice(0, 12)}...)`
  );
}

main().catch((err) => {
  console.error('[ota:pack] Failed:', err);
  process.exit(1);
});
