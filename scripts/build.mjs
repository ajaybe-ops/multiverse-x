/* Production build:
 *   1. Vite multi-page build (studio.html, popup.html, meet-camera.html, background.ts)
 *   2. esbuild bundles the MAIN-world Meet hook and the ISOLATED-world bridge as standalone IIFEs
 *   3. sanity-checks the manifest references so a broken dist never ships
 */
import { build as viteBuild } from 'vite';
import { build as esbuild } from 'esbuild';
import { existsSync, readFileSync, readdirSync, statSync, rmSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = resolve(root, 'dist');
const t0 = Date.now();

if (existsSync(dist)) rmSync(dist, { recursive: true, force: true });

console.log('▸ Vite build (pages + background worker)…');
await viteBuild({ root, configFile: resolve(root, 'vite.config.ts'), logLevel: 'warn' });

console.log('▸ esbuild (Meet hook + bridge content scripts)…');
for (const name of ['meet-hook', 'meet-bridge']) {
  await esbuild({
    entryPoints: [resolve(root, 'src/meet', `${name}.ts`)],
    outfile: resolve(dist, `${name}.js`),
    bundle: true,
    format: 'iife',
    target: 'chrome116',
    minify: true,
    legalComments: 'none',
    logLevel: 'warning',
  });
}

// The manifest lives in public/ so Vite copies it automatically; verify everything it points to.
const manifestPath = resolve(dist, 'manifest.json');
if (!existsSync(manifestPath)) throw new Error('dist/manifest.json missing — public/manifest.json was not copied');
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
const required = [
  manifest.background?.service_worker,
  manifest.action?.default_popup,
  manifest.options_ui?.page,
  ...(manifest.content_scripts ?? []).flatMap((cs) => cs.js ?? []),
  ...Object.values(manifest.icons ?? {}),
  ...(manifest.web_accessible_resources ?? []).flatMap((r) => (r.resources ?? []).filter((x) => !x.includes('*'))),
].filter(Boolean);

const missing = required.filter((rel) => !existsSync(resolve(dist, rel)));
if (missing.length) throw new Error(`dist is missing manifest resources: ${missing.join(', ')}`);
for (const dir of ['assets', 'models', 'mediapipe/wasm', 'icons']) {
  if (!existsSync(resolve(dist, dir))) throw new Error(`dist/${dir} missing`);
}

// Guard against inline scripts in extension pages (MV3 CSP forbids them).
for (const page of ['studio.html', 'popup.html', 'meet-camera.html']) {
  const html = readFileSync(resolve(dist, page), 'utf8');
  const inline = /<script(?![^>]*\bsrc=)[^>]*>[\s\S]*?<\/script>/i.test(html);
  if (inline) throw new Error(`${page} contains an inline <script> which violates the MV3 CSP`);
}

let fileCount = 0;
let totalBytes = 0;
function walk(dir) {
  for (const name of readdirSync(dir)) {
    const full = resolve(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) walk(full);
    else {
      fileCount++;
      totalBytes += st.size;
    }
  }
}
walk(dist);
console.log(`✓ Built ${fileCount} files (${(totalBytes / 1024 / 1024).toFixed(1)} MB) in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
console.log('  manifest resources verified:');
for (const rel of required) console.log(`   · ${rel}`);
