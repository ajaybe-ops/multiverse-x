#!/usr/bin/env node
/* MULTIVERSE X — package the built extension into a Load-Unpacked-ready ZIP.
 *
 * Zips the *contents* of dist/ (manifest.json at the archive root, not nested in a folder) into
 * multiverse-x-extension.zip at the repo root, then re-opens the archive to verify its entries and
 * SHA-256. Users unzip it into an empty folder and use chrome://extensions → Load unpacked.
 *
 * Requires `node scripts/build.mjs` first.
 */
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const zipPath = join(root, 'multiverse-x-extension.zip');
const reportPath = join(root, 'docs', 'verification', 'package.json');

if (!existsSync(join(dist, 'manifest.json'))) {
  console.error('dist/manifest.json missing — run `node scripts/build.mjs` first.');
  process.exit(2);
}

/* ───────────── Inventory of dist/ ───────────── */

function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) out.push(...walk(full));
    else out.push({ path: relative(dist, full).replace(/\\/g, '/'), bytes: st.size });
  }
  return out.sort((a, b) => a.path.localeCompare(b.path));
}

const files = walk(dist);
const totalBytes = files.reduce((s, f) => s + f.bytes, 0);
const manifest = JSON.parse(readFileSync(join(dist, 'manifest.json'), 'utf8'));

// Minimal pre-flight: things that must exist for Load Unpacked + Meet to work.
const required = [
  'manifest.json',
  'background.js',
  'studio.html',
  'popup.html',
  'meet-camera.html',
  'meet-hook.js',
  'meet-bridge.js',
  'models/face_landmarker.task',
  'models/hand_landmarker.task',
  'models/pose_landmarker_lite.task',
  'models/selfie_segmenter.tflite',
];
const fileSet = new Set(files.map((f) => f.path));
const missing = required.filter((p) => !fileSet.has(p));
if (missing.length) {
  console.error(`dist/ is incomplete, missing: ${missing.join(', ')} — rebuild with \`node scripts/build.mjs\`.`);
  process.exit(2);
}
// web_accessible_resources globs → make sure concrete paths referenced by the Meet pipeline are present.
for (const war of manifest.web_accessible_resources ?? []) {
  for (const res of war.resources) {
    if (res.includes('*')) {
      const ext = res.slice(res.lastIndexOf('*') + 1);
      const prefix = res.slice(0, res.indexOf('*'));
      const ok = files.some((f) => f.path.startsWith(prefix) && f.path.endsWith(ext));
      if (!ok) {
        console.error(`web_accessible_resources pattern "${res}" matches nothing in dist/.`);
        process.exit(2);
      }
    } else if (!fileSet.has(res)) {
      console.error(`web_accessible_resources entry "${res}" is missing from dist/.`);
      process.exit(2);
    }
  }
}

/* ───────────── Create the ZIP and list its entries ─────────────
 * Windows uses .NET's ZipArchive (fast, no extra tools); Linux/macOS use the standard `zip`/`unzip`
 * command-line tools. The archive always contains the *contents* of dist/ at its root.
 *
 * Entries are added one by one with explicit forward-slash names: ZipFile.CreateFromDirectory on
 * Windows PowerShell (.NET Framework) writes backslash separators, which violates the ZIP spec
 * (APPNOTE 4.4.17.1) and breaks extraction on macOS/Linux.
 */

let entries;

if (process.platform === 'win32') {
  const psQuote = (s) => `'${String(s).replace(/'/g, "''")}'`;
  const psScript = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
if (Test-Path -LiteralPath ${psQuote(zipPath)}) { Remove-Item -LiteralPath ${psQuote(zipPath)} -Force }
$distRoot = (Resolve-Path -LiteralPath ${psQuote(dist)}).Path
$zip = [System.IO.Compression.ZipFile]::Open(${psQuote(zipPath)}, [System.IO.Compression.ZipArchiveMode]::Create)
try {
  $distFiles = Get-ChildItem -LiteralPath $distRoot -Recurse -File | Sort-Object FullName
  foreach ($f in $distFiles) {
    $rel = $f.FullName.Substring($distRoot.Length + 1).Replace('\\', '/')
    [void][System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $f.FullName, $rel, [System.IO.Compression.CompressionLevel]::Optimal)
  }
} finally {
  $zip.Dispose()
}
$zip = [System.IO.Compression.ZipFile]::OpenRead(${psQuote(zipPath)})
$entries = @($zip.Entries | ForEach-Object { @{ path = $_.FullName; bytes = $_.Length; compressed = $_.CompressedLength } })
$zip.Dispose()
$entries | ConvertTo-Json -Depth 3 -Compress
`;
  const run = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', psScript], { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
  if (run.status !== 0) {
    console.error('PowerShell ZIP creation failed:\n' + (run.stderr || run.stdout));
    process.exit(1);
  }
  const stdout = run.stdout.trim();
  const jsonStart = stdout.indexOf('[');
  entries = jsonStart >= 0 ? JSON.parse(stdout.slice(jsonStart)) : JSON.parse(stdout);
} else {
  if (existsSync(zipPath)) rmSync(zipPath, { force: true });
  // Explicit file list relative to dist/ so hidden files are included and paths stay at the ZIP root.
  const zipRun = spawnSync('zip', ['-q', '-X', zipPath, ...files.map((f) => f.path)], {
    cwd: dist,
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
  });
  if (zipRun.error || zipRun.status !== 0) {
    console.error('ZIP creation failed (is the `zip` command installed?):\n' + (zipRun.error?.message || zipRun.stderr || zipRun.stdout));
    process.exit(1);
  }
  const listRun = spawnSync('unzip', ['-Z1', zipPath], { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
  if (listRun.error || listRun.status !== 0) {
    console.error('Could not list ZIP entries (is the `unzip` command installed?):\n' + (listRun.error?.message || listRun.stderr || listRun.stdout));
    process.exit(1);
  }
  entries = listRun.stdout
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((p) => ({ path: p }));
}
const entryPaths = new Set(entries.map((e) => e.path.replace(/\\/g, '/')));

/* ───────────── Verify the archive ───────────── */

const zipBytes = statSync(zipPath).size;
const zipBuffer = readFileSync(zipPath);
const sha256 = createHash('sha256').update(zipBuffer).digest('hex');
const problems = [];
if (!entryPaths.has('manifest.json')) problems.push('manifest.json is not at the archive root');
if (entryPaths.has('dist/manifest.json')) problems.push('archive nests files under dist/');
for (const f of files) {
  if (!entryPaths.has(f.path)) problems.push(`missing from ZIP: ${f.path}`);
}
for (const e of entries) {
  const raw = String(e.path);
  if (raw.includes('\\') || raw.startsWith('/') || raw.startsWith('./')) {
    problems.push(`non-portable entry name (must be relative with forward slashes): ${raw}`);
  }
}
for (const p of entryPaths) {
  if (!fileSet.has(p)) problems.push(`unexpected file in ZIP: ${p}`);
}
if (entries.length !== files.length) problems.push(`ZIP has ${entries.length} entries but dist/ has ${files.length} files`);
if (problems.length) {
  console.error('ZIP verification failed:\n  ' + problems.slice(0, 20).join('\n  '));
  process.exit(1);
}

const topLevelDirs = {};
for (const f of files) {
  const dir = f.path.includes('/') ? f.path.split('/')[0] + '/' : '(root)';
  topLevelDirs[dir] = topLevelDirs[dir] ?? { files: 0, bytes: 0 };
  topLevelDirs[dir].files++;
  topLevelDirs[dir].bytes += f.bytes;
}

const report = {
  kind: 'package',
  createdAt: new Date().toISOString(),
  archive: 'multiverse-x-extension.zip',
  bytes: zipBytes,
  sha256,
  fileCount: files.length,
  uncompressedBytes: totalBytes,
  manifestAtRoot: entryPaths.has('manifest.json'),
  manifest: { name: manifest.name, version: manifest.version, manifest_version: manifest.manifest_version },
  topLevel: topLevelDirs,
  largestFiles: [...files].sort((a, b) => b.bytes - a.bytes).slice(0, 12),
  requiredFilesPresent: required.every((p) => entryPaths.has(p)),
};
writeFileSync(reportPath, JSON.stringify(report, null, 2));

console.log(`MULTIVERSE X packaged: ${relative(root, zipPath)}`);
console.log(`  ${entries.length} files · ${(totalBytes / 1024 / 1024).toFixed(2)} MB raw → ${(zipBytes / 1024 / 1024).toFixed(2)} MB zipped`);
console.log(`  manifest.json at ZIP root: yes · sha256 ${sha256.slice(0, 16)}…`);
console.log(`  report: ${relative(root, reportPath)}`);
