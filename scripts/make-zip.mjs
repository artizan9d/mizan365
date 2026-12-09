#!/usr/bin/env node
/**
 * Packs the project sources into public/my_code.zip so the app can offer a
 * one-click "download source" button. node_modules and dist are skipped.
 * Never fails the build: any error is reported and the exit code stays 0.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const frontendDir = path.resolve(here, '..');
const projectDir = path.resolve(frontendDir, '..');
const outFile = path.join(frontendDir, 'public', 'my_code.zip');

const SKIP_DIRS = new Set([
  'node_modules',
  'dist',
  '__pycache__',
  '.git',
  '.vite',
  'logs',
  '.pytest_cache',
  '.mypy_cache',
  'venv',
  '.venv',
]);
const SKIP_FILES = new Set(['my_code.zip', '.DS_Store']);

const TARGETS = [
  'frontend/src',
  'frontend/public',
  'backend',
  'frontend/package.json',
  'frontend/pnpm-lock.yaml',
  'frontend/index.html',
  'frontend/vite.config.ts',
  'frontend/tsconfig.json',
  'frontend/tsconfig.app.json',
  'frontend/tsconfig.node.json',
  'frontend/tailwind.config.ts',
  'frontend/postcss.config.js',
  'frontend/components.json',
  'frontend/eslint.config.js',
  'frontend/site.config.json',
  'frontend/playwright.config.ts',
  'frontend/README.md',
  'frontend/DESIGN.md',
  'frontend/template_config.json',
  'frontend/scripts',
  'start_app_v2.sh',
];

const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[i] = c;
  }
  return table;
})();

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function collect(relPath, files) {
  const abs = path.join(projectDir, relPath);
  if (!fs.existsSync(abs)) return;
  const stat = fs.statSync(abs);
  if (stat.isFile()) {
    files.push({ name: relPath, abs });
    return;
  }
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (SKIP_DIRS.has(entry.name)) continue;
        walk(full);
      } else if (entry.isFile() && !SKIP_FILES.has(entry.name)) {
        files.push({ name: path.relative(projectDir, full).split(path.sep).join('/'), abs: full });
      }
    }
  };
  walk(abs);
}

function buildZip(files) {
  const chunks = [];
  const central = [];
  let offset = 0;
  const now = new Date();
  const time =
    ((now.getHours() & 0x1f) << 11) |
    ((now.getMinutes() & 0x3f) << 5) |
    (Math.floor(now.getSeconds() / 2) & 0x1f);
  const date =
    (((now.getFullYear() - 1980) & 0x7f) << 9) |
    (((now.getMonth() + 1) & 0x0f) << 5) |
    (now.getDate() & 0x1f);

  for (const file of files) {
    const data = fs.readFileSync(file.abs);
    const name = Buffer.from(file.name, 'utf8');
    const crc = crc32(data);

    const header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50, 0);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(0x0800, 6);
    header.writeUInt16LE(0, 8);
    header.writeUInt16LE(time, 10);
    header.writeUInt16LE(date, 12);
    header.writeUInt32LE(crc, 14);
    header.writeUInt32LE(data.length, 18);
    header.writeUInt32LE(data.length, 22);
    header.writeUInt16LE(name.length, 26);
    header.writeUInt16LE(0, 28);

    chunks.push(header, name, data);

    const record = Buffer.alloc(46);
    record.writeUInt32LE(0x02014b50, 0);
    record.writeUInt16LE(20, 4);
    record.writeUInt16LE(20, 6);
    record.writeUInt16LE(0x0800, 8);
    record.writeUInt16LE(0, 10);
    record.writeUInt16LE(time, 12);
    record.writeUInt16LE(date, 14);
    record.writeUInt32LE(crc, 16);
    record.writeUInt32LE(data.length, 20);
    record.writeUInt32LE(data.length, 24);
    record.writeUInt16LE(name.length, 28);
    record.writeUInt32LE(offset, 42);
    central.push(record, name);

    offset += header.length + name.length + data.length;
  }

  const centralStart = offset;
  const centralBuf = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(centralBuf.length, 12);
  end.writeUInt32LE(centralStart, 16);

  return Buffer.concat([...chunks, centralBuf, end]);
}

try {
  const files = [];
  for (const target of TARGETS) collect(target, files);
  const zip = buildZip(files);
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, zip);
  console.log(`[make-zip] ${files.length} files → ${path.relative(projectDir, outFile)}`);
} catch (error) {
  console.warn('[make-zip] skipped:', error?.message ?? error);
}