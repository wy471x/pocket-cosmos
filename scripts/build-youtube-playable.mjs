#!/usr/bin/env node
/**
 * Pocket Cosmos — YouTube Playables Automated Packager & Compliance Auditor
 *
 * Usage:
 *   node scripts/build-youtube-playable.mjs [mirage-cloister]
 *
 * Produces:
 *   dist-youtube/<game>/          (unpacked build for Playables SDK Test Suite)
 *   dist-youtube/<game>.zip       (upload-ready ZIP with index.html at archive root)
 *
 * Compliance guarantees:
 *   1. Injects `<script src="https://www.youtube.com/game_api/v1"></script>` first in <head>
 *   2. Binds firstFrameReady, gameReady, audio mute/unmute, pause/resume, cloud save, sendScore
 *   3. Zero external network calls (replaces Supabase client with offline stub, bundles Three.js locally)
 *   4. Audits external URLs, fetch/XHR usage, file size limits (<30 MiB single, <15 MiB initial)
 */

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const GAME_ID = process.argv[2] || 'mirage-cloister';

const ALLOWED_EXTERNAL_URLS = new Set([
  'https://www.youtube.com/game_api/v1',
  'http://www.w3.org/2000/svg',
]);

const MAX_SINGLE_FILE_BYTES = 30 * 1024 * 1024;
const RECOMMENDED_INITIAL_BYTES = 15 * 1024 * 1024;

const OFFLINE_CLOUD_STUB = `/**
 * Mirage Cloister — Offline Cloud Stub for YouTube Playables Sandbox
 * Zero external network calls. Persistence is handled via ytgame.game.saveData/loadData.
 */
export const AVATARS = [
  { id: 'spire', glyph: '▲', label: 'Spire' },
  { id: 'prism', glyph: '◈', label: 'Prism' },
  { id: 'arch', glyph: '⬡', label: 'Dome' },
  { id: 'compass', glyph: '✦', label: 'Compass' },
  { id: 'moon', glyph: '☾', label: 'Moon' },
  { id: 'crown', glyph: '♛', label: 'Crown' },
];

export function getAvatarMeta(avatarId) {
  return AVATARS.find((a) => a.id === avatarId) || AVATARS[0];
}

export function validateUsername(raw) {
  const name = typeof raw === 'string' ? raw.trim() : '';
  if (name.length < 2 || name.length > 20) return { ok: false, error: 'Invalid username length' };
  return { ok: true, username: name, usernameLower: name.toLowerCase() };
}

export function validatePassword(raw) {
  const pw = typeof raw === 'string' ? raw : '';
  if (pw.length < 6 || pw.length > 72) return { ok: false, error: 'Invalid password length' };
  return { ok: true, password: pw };
}

export async function deriveAuthEmail() {
  return 'offline@youtube-playables.local';
}

export class MirageCloudClient {
  constructor() {
    this.session = null;
    this.profile = null;
    this.records = [];
  }
  isSignedIn() { return false; }
  async restoreSession() { return { signedIn: false, profile: null, records: [] }; }
  async signIn() { return { ok: false, error: 'Disabled in YouTube Playables' }; }
  async register() { return { ok: false, error: 'Disabled in YouTube Playables' }; }
  async signOut() { return { ok: true }; }
  async mergeLocalProgress() { return { ok: false }; }
  async recordChapterClear() { return { ok: false }; }
  async updateAvatar() { return { ok: false }; }
  async fetchLeaderboard() { return { ok: true, rows: [] }; }
}
`;

// ---- Pure-Node ZIP Builder (Deflate + CRC32, zero external CLI dependencies) ----
const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i += 1) {
  let c = i;
  for (let k = 0; k < 8; k += 1) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  CRC_TABLE[i] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function dosDateTime(date = new Date()) {
  const year = Math.max(1980, date.getFullYear()) - 1980;
  const dosDate = ((year & 0x7f) << 9) | (((date.getMonth() + 1) & 0x0f) << 5) | (date.getDate() & 0x1f);
  const dosTime = ((date.getHours() & 0x1f) << 11) | ((date.getMinutes() & 0x3f) << 5) | ((date.getSeconds() >> 1) & 0x1f);
  return { dosTime, dosDate };
}

function createZipBuffer(entries) {
  const { dosTime, dosDate } = dosDateTime();
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const { name, data } of entries) {
    const nameBuf = Buffer.from(name.replace(/\\/g, '/'), 'utf8');
    const crc = crc32(data);
    const compressed = zlib.deflateRawSync(data, { level: 9 });
    const useStore = compressed.length >= data.length;
    const body = useStore ? data : compressed;
    const method = useStore ? 0 : 8;

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8 filename
    localHeader.writeUInt16LE(method, 8);
    localHeader.writeUInt16LE(dosTime, 10);
    localHeader.writeUInt16LE(dosDate, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(body.length, 18);
    localHeader.writeUInt32LE(data.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, nameBuf, body);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0x0800, 8);
    centralHeader.writeUInt16LE(method, 10);
    centralHeader.writeUInt16LE(dosTime, 12);
    centralHeader.writeUInt16LE(dosDate, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(body.length, 20);
    centralHeader.writeUInt32LE(data.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + body.length;
  }

  const centralDir = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDir, eocd]);
}

function walkFiles(dir, base = dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full, base));
    else out.push({ rel: path.relative(base, full).replace(/\\/g, '/'), full });
  }
  return out;
}

function buildMirageCloister() {
  const srcDir = path.join(ROOT, 'games', 'mirage-cloister');
  const distRoot = path.join(ROOT, 'dist-youtube');
  const stageDir = path.join(distRoot, 'mirage-cloister');
  const zipPath = path.join(distRoot, 'mirage-cloister.zip');

  fs.rmSync(stageDir, { recursive: true, force: true });
  fs.mkdirSync(stageDir, { recursive: true });

  // 1. Transform index.html for YouTube Playables
  let html = fs.readFileSync(path.join(srcDir, 'index.html'), 'utf8');

  // Inject YouTube Playables SDK script FIRST in <head> before any other script
  const sdkInject = [
    '  <script src="https://www.youtube.com/game_api/v1"></script>',
    '  <script src="./src/youtube-bridge.js"></script>',
  ].join('\n');

  html = html.replace(
    /<title>Mirage Cloister<\/title>/,
    `<title>Mirage Cloister</title>\n${sdkInject}`,
  );

  // Remove external hub link (`← COSMOS`) and update copy that mentions external leaderboards
  html = html.replace(/\s*<a class="cosmos-back-link"[^>]*>.*?<\/a>\r?\n?/, '\n');
  html = html.replace(
    '<h3><span>◷</span> Speedrun &amp; Leaderboards</h3>\n            <p>Live timers, pentatonic audio, and global cloud rankings.</p>',
    '<h3><span>◷</span> Speedrun &amp; Cloud Save</h3>\n            <p>Live chapter timers, pentatonic audio, and automatic cloud saves.</p>',
  );

  fs.writeFileSync(path.join(stageDir, 'index.html'), html, 'utf8');

  // 2. Copy minimal runtime files (no unused vendor bloat)
  const copyList = [
    'src/main.js',
    'src/puzzle.js',
    'src/renderer.js',
    'src/audio.js',
    'src/youtube-bridge.js',
    'kits/SafeAudioKit.js',
    'vendor/three.module.min.js',
    'vendor/LICENSE-three.txt',
  ];

  for (const rel of copyList) {
    const from = path.join(srcDir, rel);
    const to = path.join(stageDir, rel);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.copyFileSync(from, to);
  }

  // 3. Write zero-network offline stub for src/cloud.js
  fs.writeFileSync(path.join(stageDir, 'src', 'cloud.js'), OFFLINE_CLOUD_STUB, 'utf8');

  // 4. Compliance Audit
  const files = walkFiles(stageDir).sort((a, b) => a.rel.localeCompare(b.rel));
  const violations = [];
  let totalUncompressed = 0;

  if (!files.some((f) => f.rel === 'index.html')) {
    violations.push('Missing root index.html');
  }

  const scriptTags = [...html.matchAll(/<script\b([^>]*)>/gi)].map((m) => m[1]);
  if (!scriptTags[0] || !scriptTags[0].includes('https://www.youtube.com/game_api/v1')) {
    violations.push('First <script> tag must be https://www.youtube.com/game_api/v1');
  }

  for (const file of files) {
    const buf = fs.readFileSync(file.full);
    totalUncompressed += buf.length;
    if (buf.length > MAX_SINGLE_FILE_BYTES) {
      violations.push(`File exceeds 30 MiB limit: ${file.rel} (${(buf.length / 1048576).toFixed(2)} MiB)`);
    }

    const isText = /\.(html|js|css|json)$/i.test(file.rel);
    if (!isText) continue;
    const text = buf.toString('utf8');

    // Check external URLs (skip LICENSE files & three.module.min.js comments)
    if (!file.rel.startsWith('vendor/')) {
      const urls = text.match(/https?:\/\/[^\s'"`)<>]+/gi) || [];
      for (const u of urls) {
        if (!ALLOWED_EXTERNAL_URLS.has(u)) {
          violations.push(`Forbidden external URL in ${file.rel}: ${u}`);
        }
      }
      if (/\bfetch\s*\(|XMLHttpRequest|new\s+WebSocket|supabase\.co/i.test(text)) {
        violations.push(`Forbidden network call pattern in ${file.rel}`);
      }
    }
  }

  if (totalUncompressed > RECOMMENDED_INITIAL_BYTES) {
    violations.push(`Total bundle size ${(totalUncompressed / 1048576).toFixed(2)} MiB exceeds 15 MiB initial recommendation`);
  }

  if (violations.length > 0) {
    console.error('❌ YouTube Playables compliance audit FAILED:');
    for (const v of violations) console.error('  -', v);
    process.exit(1);
  }

  // 5. Build upload-ready ZIP (index.html at archive root)
  const zipEntries = files.map((f) => ({
    name: f.rel,
    data: fs.readFileSync(f.full),
  }));
  const zipBuf = createZipBuffer(zipEntries);
  fs.writeFileSync(zipPath, zipBuf);

  console.log('✅ YouTube Playables build succeeded: mirage-cloister');
  console.log(`   Files bundled      : ${files.length}`);
  console.log(`   Uncompressed size  : ${(totalUncompressed / 1024).toFixed(1)} KiB (limit: 15,360 KiB)`);
  console.log(`   ZIP archive size   : ${(zipBuf.length / 1024).toFixed(1)} KiB`);
  console.log(`   Unpacked folder    : ${stageDir}`);
  console.log(`   Upload-ready ZIP   : ${zipPath}`);
  console.log('   Compliance checks  : SDK-first ✓ · Zero external network ✓ · Root index.html ✓');
}

if (GAME_ID !== 'mirage-cloister') {
  console.error(`Unsupported game "${GAME_ID}". Currently configured: mirage-cloister`);
  process.exit(1);
}

buildMirageCloister();
