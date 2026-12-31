#!/usr/bin/env node
/* MULTIVERSE X — Google Meet camera replacement verification (local protocol harness).
 *
 * A real Google Meet call needs an interactive Google sign-in, which cannot be automated here.
 * Instead this harness loads the *real built extension* (manifest content scripts, service worker,
 * hidden iframe engine, chrome.storage config) and navigates Chromium to https://meet.google.com/…
 * where the document response is fulfilled locally by Playwright's route interceptor. Chrome
 * therefore injects the extension's actual content scripts at document_start exactly as it does
 * on Meet. The page then calls navigator.mediaDevices.getUserMedia({video, audio}) like Meet does
 * and we observe the MediaStream it receives:
 *
 *   - raw camera output when the bridge is disabled
 *   - processed (WebGL engine) output when the bridge is enabled
 *   - instant return to raw output when disabled again, with the audio track untouched
 *
 * Results, timings and numeric frame signatures are written to docs/verification/meet.json.
 */
import { chromium } from 'playwright-core';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { cpus, platform, release, tmpdir, totalmem } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const outDir = join(root, 'docs', 'verification');
mkdirSync(outDir, { recursive: true });

const HEADED = process.env.HEADED === '1';

function findChromium() {
  const explicit = process.env.CHROME_PATH;
  if (explicit && existsSync(explicit)) return explicit;
  const candidates = [];
  try {
    candidates.push(chromium.executablePath());
  } catch {
    /* ignore */
  }
  const pwRoot = process.env.PLAYWRIGHT_BROWSERS_PATH || join(process.env.LOCALAPPDATA || '', 'ms-playwright');
  try {
    const dirs = readdirSync(pwRoot)
      .filter((d) => d.startsWith('chromium-'))
      .sort((a, b) => Number(b.split('-')[1] || 0) - Number(a.split('-')[1] || 0));
    for (const d of dirs) {
      candidates.push(join(pwRoot, d, 'chrome-win64', 'chrome.exe'), join(pwRoot, d, 'chrome-win', 'chrome.exe'));
    }
  } catch {
    /* ignore */
  }
  candidates.push(
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  );
  return candidates.find((p) => p && existsSync(p)) || '';
}

const exe = findChromium();
if (!exe) {
  console.error('Chromium executable not found. Set CHROME_PATH to a Chrome/Chromium binary.');
  process.exit(2);
}
if (!existsSync(join(dist, 'manifest.json'))) {
  console.error('dist/manifest.json missing — run `node scripts/build.mjs` first.');
  process.exit(2);
}

const startedAt = new Date();
const results = [];
const diagnostics = { pageErrors: [], consoleErrors: [], consoleBenign: [], hookLog: [] };
const screenshots = [];
let failed = 0;

/** MediaPipe's WASM runtime prints these informational lines to stderr, surfaced by Chrome as console.error. */
function isBenignConsole(text) {
  return /^INFO: Created TensorFlow Lite XNNPACK delegate/.test(text) || /^WARNING: All log messages before absl::InitializeLog/.test(text);
}

function check(name, pass, detail = '') {
  const ok = Boolean(pass);
  results.push({ name, pass: ok, detail: String(detail) });
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
}
const round = (v, d = 2) => Math.round(v * 10 ** d) / 10 ** d;

/** Mean absolute difference (0-255) between two 8x4 luminance grids. */
function gridDiff(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += Math.abs(a[i] - b[i]);
  return sum / a.length;
}
function meanGrid(samples) {
  const n = samples.length;
  return samples[0].grid.map((_, i) => samples.reduce((s, x) => s + x.grid[i], 0) / n);
}
function meanRgb(samples) {
  const n = samples.length;
  return [0, 1, 2].map((c) => round(samples.reduce((s, x) => s + x.mean[c], 0) / n, 1));
}

const HARNESS_HTML = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>MULTIVERSE X · Meet protocol harness</title>
<style>
  body { background:#0a0c16; color:#cbd5f5; font:14px/1.5 system-ui, sans-serif; margin:24px; }
  h1 { font-size:18px; color:#fff; margin:0 0 6px; }
  p { color:#8f9bc4; margin:0 0 16px; max-width:760px; }
  #preview { width:640px; height:360px; background:#000; border-radius:12px; border:1px solid #2a2f4a; display:block; }
  #meta { margin-top:10px; font:12px ui-monospace, monospace; color:#7de3ff; white-space:pre-wrap; }
</style></head>
<body>
  <h1>MULTIVERSE X — local Google Meet protocol harness</h1>
  <p>This document stands in for a meet.google.com call page. The extension's real content scripts were injected by Chrome because the URL matches the manifest; the page requests the camera exactly like Meet does.</p>
  <video id="preview" autoplay muted playsinline></video>
  <canvas id="probe" width="64" height="36" style="display:none"></canvas>
  <div id="meta">waiting for harness…</div>
</body></html>`;

const userDataDir = mkdtempSync(join(tmpdir(), 'mvx-meet-'));
const ctx = await chromium.launchPersistentContext(userDataDir, {
  executablePath: exe,
  headless: !HEADED,
  viewport: { width: 1440, height: 900 },
  args: [
    `--disable-extensions-except=${dist}`,
    `--load-extension=${dist}`,
    '--use-fake-device-for-media-stream',
    '--use-fake-ui-for-media-stream',
    '--autoplay-policy=no-user-gesture-required',
    '--window-size=1440,900',
    '--no-first-run',
    '--no-default-browser-check',
  ],
});

let extId = '';
const timings = {};
try {
  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker', { timeout: 20000 }).catch(() => null);
  check('extension-service-worker', Boolean(sw && sw.url().endsWith('/background.js')), sw?.url() ?? 'no service worker');
  extId = sw ? new URL(sw.url()).host : '';
  if (!extId) throw new Error('Could not derive extension id');

  /* Helper extension page used only to read/write chrome.storage.local like the popup/studio do. */
  const helper = await ctx.newPage();
  await helper.goto(`chrome-extension://${extId}/popup.html`, { waitUntil: 'domcontentloaded' });
  await helper.waitForFunction(() => document.querySelectorAll('#char-select option').length >= 31, null, { timeout: 15000 });

  const setConfig = (patch) =>
    helper.evaluate(async (p) => {
      const cur = await new Promise((res) => chrome.storage.local.get('mvx_meet_config', (r) => res(r.mvx_meet_config)));
      const base =
        cur && typeof cur === 'object'
          ? cur
          : { enabled: false, characterId: 'iron-man', customCharacter: null, quality: 'auto', mirror: false, backgroundFx: true, segmentationEnabled: true, showSkeleton: false, stamp: 0 };
      const next = { ...base, ...p, stamp: Date.now() };
      await chrome.storage.local.set({ mvx_meet_config: next });
      return next;
    }, patch);

  const BASE_CFG = {
    enabled: false,
    characterId: 'iron-man',
    customCharacter: null,
    quality: 'balanced',
    mirror: true,
    backgroundFx: true,
    segmentationEnabled: true,
    showSkeleton: false,
  };
  await setConfig(BASE_CFG);

  /* Route every meet.google.com request to a local document so the manifest content scripts inject. */
  let documentRequests = 0;
  await ctx.route('https://meet.google.com/**', async (route) => {
    const req = route.request();
    if (req.resourceType() === 'document' && req.frame() === req.frame().page().mainFrame()) {
      documentRequests++;
      await route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: HARNESS_HTML });
    } else {
      await route.abort().catch(() => {});
    }
  });

  const page = await ctx.newPage();
  page.on('pageerror', (e) => diagnostics.pageErrors.push(e.message));
  page.on('console', (m) => {
    const text = m.text();
    if (m.type() === 'error') {
      if (isBenignConsole(text)) diagnostics.consoleBenign.push(text.slice(0, 300));
      else diagnostics.consoleErrors.push(text.slice(0, 300));
    }
    if (m.type() === 'log' && text.startsWith('[MVX-HARNESS]')) diagnostics.hookLog.push(text);
  });

  const tGoto = Date.now();
  await page.goto('https://meet.google.com/mvx-harness', { waitUntil: 'domcontentloaded', timeout: 30000 });
  check('meet-url-served', documentRequests === 1 && page.url() === 'https://meet.google.com/mvx-harness', `url=${page.url()}, fulfilled locally`);

  /* Content scripts must be injected by Chrome from the manifest. */
  await page.waitForFunction(() => window.__mvxHooked === true, null, { timeout: 10000 });
  await page.waitForFunction(() => Boolean(document.getElementById('mvx-meet-camera-frame')), null, { timeout: 10000 });
  const inject = await page.evaluate(() => {
    const f = document.getElementById('mvx-meet-camera-frame');
    const b = f.getBoundingClientRect();
    return {
      hooked: window.__mvxHooked === true,
      iframeSrc: f.src,
      iframeId: f.id,
      // Must stay in the layout (not display:none) yet be invisible and non-interactive.
      rect: [Math.round(b.width), Math.round(b.height)],
      opacity: f.style.opacity,
      pointerEvents: f.style.pointerEvents,
    };
  });
  check('main-world-hook-injected', inject.hooked === true, 'window.__mvxHooked === true (meet-hook.js, world MAIN, document_start)');
  check('isolated-bridge-iframe', inject.iframeSrc === `chrome-extension://${extId}/meet-camera.html` && inject.rect[0] <= 3 && inject.pointerEvents === 'none', `${inject.iframeSrc} · rendered ${inject.rect[0]}×${inject.rect[1]}px, opacity ${inject.opacity}, pointer-events ${inject.pointerEvents}`);

  /* Wait for the hidden extension iframe engine to boot and announce ready. */
  const getFrame = () => page.frames().find((f) => f.url().startsWith(`chrome-extension://${extId}/meet-camera.html`));
  const tFrame0 = Date.now();
  let camFrame = null;
  for (let i = 0; i < 240 && !camFrame; i++) {
    camFrame = getFrame();
    if (!camFrame) await page.waitForTimeout(250);
  }
  check('camera-iframe-present', Boolean(camFrame), camFrame ? camFrame.url() : 'iframe not found');
  if (!camFrame) throw new Error('camera iframe not found');
  await camFrame.waitForFunction(() => Boolean(window.__mvxMeetCamera), null, { timeout: 120000, polling: 250 });
  timings.iframeReadyMs = Date.now() - tGoto;
  const camStats0 = await camFrame.evaluate(() => window.__mvxMeetCamera.getStats());
  const camCfg0 = await camFrame.evaluate(() => window.__mvxMeetCamera.getConfig());
  check('camera-engine-boot', camStats0.initialised === true && camCfg0.enabled === false, `engine initialised in ${timings.iframeReadyMs} ms (iframe boot; MediaPipe keeps loading in the background) · config enabled=${camCfg0.enabled}`);

  /* Ask for the camera exactly like Meet: video + audio. The MAIN-world hook wraps it. */
  const trackInfo = await page.evaluate(async () => {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 } }, audio: true });
    window.__harness = { stream };
    const v = document.getElementById('preview');
    v.srcObject = stream;
    await v.play().catch(() => {});
    const vt = stream.getVideoTracks()[0];
    const at = stream.getAudioTracks()[0];
    return {
      videoTracks: stream.getVideoTracks().length,
      audioTracks: stream.getAudioTracks().length,
      video: vt ? { id: vt.id, label: vt.label, kind: vt.kind, readyState: vt.readyState, muted: vt.muted, enabled: vt.enabled, settings: vt.getSettings(), contentHint: vt.contentHint } : null,
      audio: at ? { id: at.id, label: at.label, kind: at.kind, readyState: at.readyState, muted: at.muted, enabled: at.enabled, settings: at.getSettings() } : null,
    };
  });
  check('getumedia-returns-track', trackInfo.videoTracks === 1 && trackInfo.audioTracks === 1 && trackInfo.video?.readyState === 'live' && trackInfo.audio?.readyState === 'live', `video track "${trackInfo.video?.label}" ${trackInfo.video?.settings?.width ?? '?'}×${trackInfo.video?.settings?.height ?? '?'} (${trackInfo.video?.readyState}) · audio track "${trackInfo.audio?.label}" (${trackInfo.audio?.readyState}), stream has 2 tracks`);

  /* In-page sampling helpers. */
  await page.evaluate(() => {
    const video = document.getElementById('preview');
    const probe = document.getElementById('probe');
    const g = probe.getContext('2d', { willReadFrequently: true });
    const W = 64;
    const H = 36;
    window.__harness.sample = async (n = 3, gapMs = 150) => {
      const out = [];
      for (let i = 0; i < n; i++) {
        if (video.readyState >= 2 && video.videoWidth > 0) {
          g.drawImage(video, 0, 0, W, H);
          const d = g.getImageData(0, 0, W, H).data;
          const px = W * H;
          let r = 0;
          let gg = 0;
          let b = 0;
          let hash = 2166136261 >>> 0;
          for (let p = 0; p < d.length; p += 4) {
            r += d[p];
            gg += d[p + 1];
            b += d[p + 2];
          }
          for (let p = 0; p < d.length; p += 8) {
            hash ^= d[p];
            hash = Math.imul(hash, 16777619) >>> 0;
          }
          const grid = [];
          for (let gy = 0; gy < 4; gy++) {
            for (let gx = 0; gx < 8; gx++) {
              let s = 0;
              for (let y = 0; y < 9; y++) {
                for (let x = 0; x < 8; x++) {
                  const idx = ((gy * 9 + y) * W + (gx * 8 + x)) * 4;
                  s += (d[idx] + d[idx + 1] + d[idx + 2]) / 3;
                }
              }
              grid.push(Math.round(s / 72));
            }
          }
          out.push({ t: Math.round(performance.now()), mean: [r / px, gg / px, b / px], grid, hash, vw: video.videoWidth, vh: video.videoHeight, ready: video.readyState });
        } else {
          out.push({ t: Math.round(performance.now()), mean: [0, 0, 0], grid: new Array(32).fill(0), hash: 0, vw: 0, vh: 0, ready: video.readyState });
        }
        if (i < n - 1) await new Promise((res) => setTimeout(res, gapMs));
      }
      return out;
    };
  });

  async function waitCam(predicate, arg, timeout, label) {
    const start = Date.now();
    for (;;) {
      const stats = await camFrame.evaluate(() => ({ ...window.__mvxMeetCamera.getStats(), enabled: window.__mvxMeetCamera.getConfig().enabled }));
      if (predicate(stats, arg)) return { stats, ms: Date.now() - start };
      if (Date.now() - start > timeout) throw new Error(`Timed out waiting for ${label}; last stats: ${JSON.stringify(stats)}`);
      await page.waitForTimeout(200);
    }
  }

  /* ───────────── Phase A — bridge disabled → raw camera reaches Meet ───────────── */

  await page.waitForFunction(() => document.getElementById('preview').readyState >= 2 && document.getElementById('preview').videoWidth > 0, null, { timeout: 15000 });
  // Let the track processor start pumping raw frames into the sink canvas.
  await page.waitForTimeout(900);
  const rawSamples = await page.evaluate(() => window.__harness.sample(4, 180));
  const rawGrid = meanGrid(rawSamples);
  const rawRgb = meanRgb(rawSamples);
  const rawSelfDiff = round(gridDiff(rawSamples[0].grid, rawSamples[rawSamples.length - 1].grid), 2);
  const rawDistinct = new Set(rawSamples.map((s) => s.hash)).size;
  const rawNotBlank = rawSamples.every((s) => s.mean[0] + s.mean[1] + s.mean[2] > 12);
  check('phase-a-raw-frames', rawNotBlank && rawSamples[0].vw > 0 && rawDistinct >= 2, `preview ${rawSamples[0].vw}×${rawSamples[0].vh} · mean RGB ${JSON.stringify(rawRgb)} · ${rawDistinct}/${rawSamples.length} distinct frames · self-diff ${rawSelfDiff}`);

  /* ───────────── Phase B — bridge enabled → engine-processed frames reach Meet ───────────── */

  const tEnable = Date.now();
  await setConfig({ ...BASE_CFG, enabled: true, characterId: 'iron-man' });
  const processed = await waitCam((s, n) => s.enabled === true && s.processed >= n, 4, 240000, 'processed frames from camera iframe');
  timings.firstProcessedMs = Date.now() - tEnable;
  // Wait for the hook's sink canvas to paint a processed frame (processed count already advanced) and for video to update.
  await page.waitForTimeout(1400);
  // Sample the parent preview: processed frames arrive slower than 30 fps, so sample across 2.2s.
  const procSamples = await page.evaluate(() => window.__harness.sample(8, 300));
  const procGrid = meanGrid(procSamples);
  const procRgb = meanRgb(procSamples);
  const procDistinct = new Set(procSamples.map((s) => s.hash)).size;
  const diffRawProc = round(gridDiff(rawGrid, procGrid), 2);
  const rgbShift = Math.max(...[0, 1, 2].map((c) => Math.abs(rawRgb[c] - procRgb[c])));
  check('phase-b-processed-frames', processed.stats.processed >= 4 && procDistinct >= 2 && diffRawProc > 8, `camera iframe processed ${processed.stats.processed} frames in ${timings.firstProcessedMs} ms · parent preview distinct frames ${procDistinct}/${procSamples.length} · mean RGB ${JSON.stringify(procRgb)} · grid diff vs raw ${diffRawProc} (max channel shift ${round(rgbShift, 1)})`);

  const camStats1 = await camFrame.evaluate(() => ({
    stats: window.__mvxMeetCamera.getStats(),
    config: window.__mvxMeetCamera.getConfig(),
    engine: (() => {
      const e = window.__mvxMeetCamera.getEngine();
      return e ? { running: true, frames: e.stats.frames, fps: e.stats.fps, quality: e.stats.quality, w: e.stats.width, h: e.stats.height, character: e.getCharacter('A')?.id ?? null, bypass: e.isBypass(), tracking: e.tracker ? { ...e.tracker.status } : null, trackRaw: e.getTrackingFrame()?.raw ?? null } : null;
    })(),
  }));
  check('engine-inside-iframe', camStats1.engine?.character === 'iron-man' && camStats1.stats.character.startsWith('iron-man') && camStats1.engine.frames > 0, `character=${camStats1.stats.character} · frames=${camStats1.engine.frames} · quality=${camStats1.engine.quality} ${camStats1.engine.w}×${camStats1.engine.h} · trackers face/hands/pose/seg=${camStats1.engine.tracking?.face}/${camStats1.engine.tracking?.hands}/${camStats1.engine.tracking?.pose}/${camStats1.engine.tracking?.segmentation} (${camStats1.engine.tracking?.delegate})`);

  /* The frames on Meet's video track must match what the engine canvas renders (cover-fit 16:9 → same layout). */
  for (let i = 0; i < 40; i++) {
    const procNow = await camFrame.evaluate(() => window.__mvxMeetCamera.getStats().processed);
    if (procNow > processed.stats.processed) break;
    await page.waitForTimeout(300);
  }
  const engineSig = await camFrame.evaluate(() => {
    const c = document.getElementById('meet-camera-stage');
    const t = document.createElement('canvas');
    t.width = 64;
    t.height = 36;
    const g = t.getContext('2d', { willReadFrequently: true });
    g.drawImage(c, 0, 0, 64, 36);
    const d = g.getImageData(0, 0, 64, 36).data;
    const grid = [];
    let r = 0;
    let gg = 0;
    let b = 0;
    for (let p = 0; p < d.length; p += 4) {
      r += d[p];
      gg += d[p + 1];
      b += d[p + 2];
    }
    for (let gy = 0; gy < 4; gy++) {
      for (let gx = 0; gx < 8; gx++) {
        let s = 0;
        for (let y = 0; y < 9; y++) {
          for (let x = 0; x < 8; x++) {
            const idx = ((gy * 9 + y) * 64 + (gx * 8 + x)) * 4;
            s += (d[idx] + d[idx + 1] + d[idx + 2]) / 3;
          }
        }
        grid.push(Math.round(s / 72));
      }
    }
    const px = 64 * 36;
    return { grid, mean: [r / px, gg / px, b / px], w: c.width, h: c.height, processed: window.__mvxMeetCamera.getStats().processed };
  });
  // Take a fresh parent sample after the engine canvas snapshot was taken (engine keeps rendering).
  const paired = await page.evaluate(() => window.__harness.sample(1, 0));
  const engineVsMeet = round(gridDiff(engineSig.grid, paired[0].grid), 2);
  const engineRgb = engineSig.mean.map((v) => round(v, 1));
  // The preview may lag the engine canvas by one processed frame (they are continuously rendering), so allow a modest tolerance.
  check('meet-stream-matches-engine', engineVsMeet < 14, `engine canvas ${engineSig.w}×${engineSig.h} mean RGB ${JSON.stringify(engineRgb)} vs Meet stream preview ${JSON.stringify(paired[0].mean.map((v) => round(v, 1)))} → grid diff ${engineVsMeet} (threshold < 14, accounts for encoding + one frame of lag)`);

  /* Changing legend while live: config relayed via chrome.storage → hook/bridge → iframe. */
  const beforeGoku = await camFrame.evaluate(() => window.__mvxMeetCamera.getStats());
  await setConfig({ ...BASE_CFG, enabled: true, characterId: 'goku' });
  const goku = await waitCam((s, prevProcessed) => s.character.startsWith('goku') && s.processed >= prevProcessed + 2, beforeGoku.processed, 30000, 'goku character applied in iframe');
  check('live-legend-switch', true, `storage config → iframe character ${goku.stats.character.split(':')[0]} (+${goku.stats.processed - beforeGoku.processed} processed frames in ${goku.ms} ms)`);

  await page.screenshot({ path: join(outDir, '06-meet-harness.png') });
  screenshots.push('06-meet-harness.png');

  /* ───────────── Phase C — toggle OFF → raw camera restored instantly ───────────── */

  const preOff = await waitCam((s) => s.enabled === true, null, 5000, 'enabled before toggle');
  const tOff = Date.now();
  await setConfig({ ...BASE_CFG, enabled: false, characterId: 'goku' });
  const offState = await waitCam((s) => s.enabled === false, null, 5000, 'disabled config in iframe');
  timings.toggleOffRelayMs = Date.now() - tOff;
  // Give the hook a moment to draw fresh raw frames, then confirm the engine stops receiving work.
  await page.waitForTimeout(700);
  const pA = await camFrame.evaluate(() => window.__mvxMeetCamera.getStats().processed);
  const offSamples = await page.evaluate(() => window.__harness.sample(6, 220));
  const pB = await camFrame.evaluate(() => window.__mvxMeetCamera.getStats().processed);
  const offGrid = meanGrid(offSamples);
  const offRgb = meanRgb(offSamples);
  const offDistinct = new Set(offSamples.map((s) => s.hash)).size;
  const diffOffRaw = round(gridDiff(offGrid, rawGrid), 2);
  const diffOffProc = round(gridDiff(offGrid, procGrid), 2);
  const stalled = pB - pA;
  check('phase-c-toggle-off-restores-raw', offState.stats.enabled === false && stalled <= 1 && diffOffRaw < 8 && diffOffRaw < diffOffProc / 2 && offDistinct >= 2, `toggle relayed in ${timings.toggleOffRelayMs} ms · engine processed ${stalled} more frame(s) after toggle · preview mean RGB ${JSON.stringify(offRgb)} · grid diff vs raw ${diffOffRaw} · vs processed ${diffOffProc} · distinct frames ${offDistinct}/${offSamples.length}`);

  /* ───────────── Phase D — audio passthrough & track stability ───────────── */

  const trackInfo2 = await page.evaluate(() => {
    const stream = window.__harness.stream;
    const vt = stream.getVideoTracks()[0];
    const at = stream.getAudioTracks()[0];
    return {
      tracks: stream.getTracks().length,
      video: vt ? { id: vt.id, readyState: vt.readyState, muted: vt.muted, enabled: vt.enabled, label: vt.label } : null,
      audio: at ? { id: at.id, readyState: at.readyState, muted: at.muted, enabled: at.enabled, label: at.label, settings: at.getSettings() } : null,
    };
  });
  check('audio-track-preserved', trackInfo2.tracks === 2 && trackInfo2.audio?.id === trackInfo.audio?.id && trackInfo2.audio?.readyState === 'live' && trackInfo2.audio?.muted === false && trackInfo2.audio?.enabled === true, `audio track id unchanged (${trackInfo2.audio?.id?.slice(0, 8)}…), live=${trackInfo2.audio?.readyState === 'live'}, muted=${trackInfo2.audio?.muted}, label "${trackInfo2.audio?.label}"`);
  check('video-track-stable', trackInfo2.video?.id === trackInfo.video?.id && trackInfo2.video?.readyState === 'live', `same canvas-captured video track "${trackInfo2.video?.label}" still live after 2 toggles`);

  /* ───────────── Diagnostics & report ───────────── */

  const engineErrors = await camFrame.evaluate(() => {
    const e = window.__mvxMeetCamera.getEngine();
    const stats = window.__mvxMeetCamera.getStats();
    return { errors: stats.errors, trackerErrors: e?.tracker?.status?.errors ?? [], frames: stats.frames, processed: stats.processed, engineFrames: e?.stats.frames ?? 0 };
  });
  check('no-runtime-errors', diagnostics.pageErrors.length === 0 && diagnostics.consoleErrors.length === 0 && !engineErrors.errors, `pageErrors=${diagnostics.pageErrors.length}, console errors=${diagnostics.consoleErrors.length} (${diagnostics.consoleBenign.length} benign MediaPipe "INFO: Created TensorFlow Lite XNNPACK delegate" notices), lastEngineError="${engineErrors.errors || ''}", trackerErrors=${engineErrors.trackerErrors.length}`);

  const finishedAt = new Date();
  const report = {
    kind: 'meet-protocol-harness',
    startedAt: startedAt.toISOString(),
    finishedAt: finishedAt.toISOString(),
    durationMs: finishedAt - startedAt,
    environment: {
      chrome: ctx.browser()?.version() ?? '',
      headless: !HEADED,
      platform: `${platform()} ${release()}`,
      cpu: cpus()[0]?.model ?? 'unknown',
      cores: cpus().length,
      totalMemGb: round(totalmem() / 1024 ** 3, 1),
      node: process.version,
      camera: 'Chromium fake capture device (--use-fake-device-for-media-stream)',
      page: 'https://meet.google.com/mvx-harness (document fulfilled locally via Playwright route; real manifest content scripts injected by Chrome)',
    },
    passed: results.filter((r) => r.pass).length,
    failed,
    results,
    timings: { ...timings, totalMs: finishedAt - startedAt },
    phases: {
      raw: { rgb: rawRgb, selfDiff: rawSelfDiff, distinct: rawDistinct, samples: rawSamples.length, resolution: [rawSamples[0].vw, rawSamples[0].vh] },
      processed: { rgb: procRgb, diffVsRaw: diffRawProc, distinct: procDistinct, samples: procSamples.length, engineCanvas: [engineSig.w, engineSig.h], engineRgb, engineVsMeetGridDiff: engineVsMeet, processedFrames: processed.stats.processed, framesSeen: processed.stats.frames },
      disabledAgain: { rgb: offRgb, diffVsRaw: diffOffRaw, diffVsProcessed: diffOffProc, distinct: offDistinct, engineProcessedAfterToggle: stalled },
    },
    cameraIframe: { stats: camStats1.stats, engine: camStats1.engine, diagnostics: engineErrors },
    trackInfo,
    trackInfoAfter: trackInfo2,
    diagnostics,
    screenshots,
  };
  writeFileSync(join(outDir, 'meet.json'), JSON.stringify(report, null, 2));
  console.log(`\n${report.passed}/${results.length} checks passed · report: docs/verification/meet.json`);
  console.log('timings:', JSON.stringify(report.timings));
  console.log('phases:', JSON.stringify(report.phases));
} catch (err) {
  failed++;
  console.error('MEET VERIFY ERROR:', err?.stack || err);
  try {
    writeFileSync(
      join(outDir, 'meet.json'),
      JSON.stringify({ kind: 'meet-protocol-harness', startedAt: startedAt.toISOString(), failed: true, error: String(err?.stack || err), results, timings, diagnostics, screenshots }, null, 2),
    );
  } catch {
    /* ignore */
  }
} finally {
  await ctx.close().catch(() => {});
  try {
    rmSync(userDataDir, { recursive: true, force: true });
  } catch {
    /* ignore */
  }
}

if (failed > 0) {
  console.error(`\nMeet harness verification failed: ${failed} problem(s).`);
  process.exit(1);
}
console.log('Meet protocol harness verification passed.');
