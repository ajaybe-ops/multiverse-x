#!/usr/bin/env node
/* MULTIVERSE X — end-to-end verification in real Chromium.
 *
 * Loads the built `dist/` folder as an unpacked MV3 extension, opens the Studio and the popup,
 * drives them through plausible user interactions (clicks, key presses, form input) and records
 * honest pass/fail evidence, benchmark samples and screenshots into docs/verification/.
 *
 * Requirements: `node scripts/build.mjs` first. Uses the Playwright Chromium binary (override with
 * CHROME_PATH) and Chromium's fake camera/microphone devices. MediaPipe models load from disk, so
 * cold starts can take 20-60s on slow machines; waits are condition-based, never fixed sleeps.
 */
import { chromium } from 'playwright-core';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { cpus, platform, release, totalmem } from 'node:os';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const outDir = join(root, 'docs', 'verification');
mkdirSync(outDir, { recursive: true });

const HEADED = process.env.HEADED === '1';

/** Locate a Chromium/Chrome binary: CHROME_PATH → Playwright's own → newest Playwright cache → system Chrome. */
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
const diagnostics = { consoleErrors: [], consoleBenign: [], pageErrors: [], engineErrors: [], trackerErrors: [] };
const screenshots = [];
let failed = 0;

/** MediaPipe's WASM runtime prints these informational lines to stderr, which Chrome surfaces as console.error. */
function isBenignConsole(text) {
  return /^INFO: Created TensorFlow Lite XNNPACK delegate/.test(text) || /^WARNING: All log messages before absl::InitializeLog/.test(text);
}
function recordConsole(type, text) {
  if (type !== 'error') return;
  const t = text.slice(0, 300);
  if (isBenignConsole(t)) diagnostics.consoleBenign.push(t);
  else diagnostics.consoleErrors.push(t);
}

function check(name, pass, detail = '') {
  const ok = Boolean(pass);
  results.push({ name, pass: ok, detail: String(detail) });
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
}

/** Record every activation of the transformation overlay without relying on frame timing. */
async function armTransformOverlayRecorder(page) {
  await page.evaluate(() => {
    const el = document.querySelector('#ov-transform');
    window.__mvxTfObs?.disconnect();
    window.__mvxTfSeen = [];
    window.__mvxTfObs = new MutationObserver(() => {
      if (el.classList.contains('on')) {
        window.__mvxTfSeen.push({ name: document.querySelector('#tf-name').textContent, fill: document.querySelector('#tf-fill').style.width });
      }
    });
    window.__mvxTfObs.observe(el, { attributes: true, attributeFilter: ['class'] });
  });
}

/**
 * Wait until the overlay has been shown for `name` and return the state captured at that moment.
 * The overlay is painted by a 100 ms UI interval and can be missed by a polling + round-trip race on
 * slow (software-rendered) CI machines, so the activation itself is recorded by the observer.
 */
async function waitForTransformOverlay(page, name, timeout = 6000) {
  await page
    .waitForFunction((n) => (window.__mvxTfSeen || []).some((s) => s.name === n), name, { timeout, polling: 50 })
    .catch(() => {});
  return page.evaluate(() => {
    window.__mvxTfObs?.disconnect();
    const seen = window.__mvxTfSeen || [];
    const last = seen[seen.length - 1];
    return { on: seen.length > 0, count: seen.length, name: last?.name ?? '', fill: last?.fill ?? '0%' };
  });
}

function percentile(values, p) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.round((sorted.length - 1) * p)));
  return sorted[idx];
}
const round = (v, d = 2) => Math.round(v * 10 ** d) / 10 ** d;

const userDataDir = mkdtempSync(join(tmpdir(), 'mvx-verify-'));
const ctx = await chromium.launchPersistentContext(userDataDir, {
  executablePath: exe,
  headless: !HEADED,
  viewport: { width: 1600, height: 1000 },
  acceptDownloads: false,
  args: [
    `--disable-extensions-except=${dist}`,
    `--load-extension=${dist}`,
    '--use-fake-device-for-media-stream',
    '--use-fake-ui-for-media-stream',
    '--autoplay-policy=no-user-gesture-required',
    '--window-size=1600,1000',
    '--no-first-run',
    '--no-default-browser-check',
  ],
});

let chromeVersion = '';
try {
  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker', { timeout: 20000 }).catch(() => null);
  check('extension-service-worker', Boolean(sw && sw.url().endsWith('/background.js')), sw?.url() ?? 'no service worker');
  const extId = sw ? new URL(sw.url()).host : null;
  if (!extId) throw new Error('Could not derive extension id from service worker');

  const page = await ctx.newPage();
  page.on('pageerror', (e) => diagnostics.pageErrors.push(e.message));
  page.on('console', (m) => recordConsole(m.type(), m.text()));
  chromeVersion = await page.evaluate(() => navigator.userAgent.match(/Chrome\/[\d.]+/)?.[0] ?? '').catch(() => '');
  if (!chromeVersion) chromeVersion = ctx.browser()?.version() ?? '';

  /* ───────────────────────────── 1. Boot & benchmark ───────────────────────────── */

  const t0 = Date.now();
  await page.goto(`chrome-extension://${extId}/studio.html`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => Boolean(window.__mvx && window.__mvx.engine && window.__mvx.engine.tracker), null, {
    timeout: 120000,
    polling: 100,
  });
  const tApi = Date.now() - t0;
  await page.waitForFunction(
    () => {
      const e = window.__mvx.engine;
      const t = e.tracker;
      return Boolean(t && t.isReady && t.status.face === 'ready' && t.status.hands === 'ready' && t.status.pose === 'ready' && t.status.segmentation === 'ready');
    },
    null,
    { timeout: 300000, polling: 250 },
  );
  const tReady = Date.now() - t0;
  check('studio-boots', true, `api exposed after ${tApi} ms, all 4 MediaPipe models ready after ${round(tReady / 1000, 1)} s (cold start, includes WASM/model init)`);

  // Let the loop settle, quality adapt, and stats windows fill before sampling.
  await page.waitForFunction(() => window.__mvx.engine.stats.frames > 60 && window.__mvx.engine.stats.fps > 0, null, { timeout: 90000, polling: 250 });
  await page.waitForTimeout(5000);

  const sample = () =>
    page.evaluate(() => {
      const e = window.__mvx.engine;
      const tr = e.tracker;
      return {
        t: Math.round(performance.now()),
        stats: { ...e.stats },
        quality: e.stats.quality,
        settingsQuality: e.settings.quality,
        heavyTracking: e.heavyTracking,
        bypass: e.isBypass(),
        tracker: tr ? { ...tr.status } : null,
        sourceKind: window.__mvx.state.sourceKind,
        webglRenderer: (() => {
          try {
            const gl = e.renderer.getContext();
            const ext = gl.getExtension('WEBGL_debug_renderer_info');
            return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
          } catch {
            return 'n/a';
          }
        })(),
      };
    });

  const samples = [];
  for (let i = 0; i < 7; i++) {
    samples.push(await sample());
    await page.waitForTimeout(1000);
  }
  const lastSample = samples[samples.length - 1];
  const fpsVals = samples.map((s) => s.stats.fps);
  const renderVals = samples.map((s) => s.stats.renderMs);
  const trackVals = samples.map((s) => s.stats.trackingMs);
  const processVals = samples.map((s) => s.stats.processMs);
  const benchmark = {
    source: 'studio.html, fake camera device, headless=' + !HEADED,
    note: 'Auto quality starts at balanced (1280x720) and may downgrade to performance (854x480) + staggered heavy tracking when measured FPS stays below 24. FPS uses real wall-clock frame time.',
    coldBootMs: tReady,
    apiExposedMs: tApi,
    quality: lastSample.quality,
    settingsQuality: lastSample.settingsQuality,
    heavyTracking: lastSample.heavyTracking,
    resolution: `${lastSample.stats.width}x${lastSample.stats.height}`,
    delegate: lastSample.tracker?.delegate ?? 'unknown',
    trackersRunning: {
      face: lastSample.tracker?.face,
      hands: lastSample.tracker?.hands,
      pose: lastSample.tracker?.pose,
      segmentation: lastSample.tracker?.segmentation,
    },
    samples: samples.map((s) => ({
      t: s.t,
      fps: s.stats.fps,
      renderMs: s.stats.renderMs,
      trackingMs: s.stats.trackingMs,
      processMs: s.stats.processMs,
      frames: s.stats.frames,
      dropped: s.stats.dropped,
      quality: s.stats.quality,
      heavyTracking: s.heavyTracking,
      resolution: `${s.stats.width}x${s.stats.height}`,
    })),
    summary: {
      fps: { min: Math.min(...fpsVals), median: percentile(fpsVals, 0.5), max: Math.max(...fpsVals) },
      renderMs: { min: Math.min(...renderVals), median: percentile(renderVals, 0.5), max: Math.max(...renderVals) },
      trackingMsPerFrame: { min: Math.min(...trackVals), median: percentile(trackVals, 0.5), max: Math.max(...trackVals) },
      processMsPerFrame: { min: Math.min(...processVals), median: percentile(processVals, 0.5), max: Math.max(...processVals) },
    },
  };
  console.log('benchmark:', JSON.stringify({ quality: benchmark.quality, resolution: benchmark.resolution, delegate: benchmark.delegate, summary: benchmark.summary }));

  check('trackers-ready', lastSample.tracker?.face === 'ready' && lastSample.tracker?.hands === 'ready' && lastSample.tracker?.pose === 'ready' && lastSample.tracker?.segmentation === 'ready', `delegate=${lastSample.tracker?.delegate}`);
  check('ticker-truthful-fps', benchmark.summary.fps.median < 60 && benchmark.summary.fps.median > 0, `median ${benchmark.summary.fps.median} fps at ${benchmark.resolution} (${benchmark.quality})`);
  const sourceInfo = await page.evaluate(() => ({ kind: window.__mvx.state.sourceKind, badge: document.querySelector('#source-label').textContent }));
  check('camera-source-live', sourceInfo.kind === 'camera' && sourceInfo.badge === 'LIVE CAMERA', `kind=${sourceInfo.kind}, badge="${sourceInfo.badge}"`);
  await page.screenshot({ path: join(outDir, '01-studio.png') });
  screenshots.push('01-studio.png');

  /* ───────────────────────────── 2. Gallery & universes ───────────────────────────── */

  const cardCount = () => page.locator('#gallery-grid .char-card').count();
  const clickRail = async (label) => {
    const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    await page.locator('.rail-btn').filter({ has: page.locator('.rlabel', { hasText: new RegExp(`^${escaped}$`) }) }).click();
  };
  check('gallery-all-31', (await cardCount()) === 31, `${await cardCount()} builtin cards shown in "All Legends" (${await page.locator('#gallery-count').textContent()})`);
  const universeExpect = [
    ['Marvel', 8],
    ['DC', 6],
    ['Dragon Ball', 4],
    ['Naruto', 4],
    ['JJK', 3],
    ['Demon Slayer', 3],
    ['One Piece', 3],
  ];
  let universeOk = true;
  const universeCounts = {};
  for (const [label, expected] of universeExpect) {
    await clickRail(label);
    await page.waitForFunction((n) => document.querySelectorAll('#gallery-grid .char-card').length === n, expected, { timeout: 5000 });
    universeCounts[label] = await cardCount();
    if (universeCounts[label] !== expected) universeOk = false;
  }
  check('universe-filters', universeOk, JSON.stringify(universeCounts));
  await clickRail('All');
  await page.waitForFunction(() => document.querySelectorAll('#gallery-grid .char-card').length === 31, null, { timeout: 5000 });

  // Search
  await page.fill('#gallery-search', 'spider');
  await page.waitForFunction(() => document.querySelectorAll('#gallery-grid .char-card').length === 1, null, { timeout: 5000 }).catch(() => {});
  const searchCount = await cardCount();
  const searchId = searchCount === 1 ? await page.locator('#gallery-grid .char-card').first().getAttribute('data-id') : null;
  check('gallery-search', searchCount === 1 && searchId === 'spider-man', `"spider" → ${searchCount} result (${searchId})`);
  await page.fill('#gallery-search', '');
  await page.waitForFunction(() => document.querySelectorAll('#gallery-grid .char-card').length === 31, null, { timeout: 5000 });

  // Click Doctor Strange → transformation cinematic plays, HUD + wheel update.
  await armTransformOverlayRecorder(page);
  await page.locator('#gallery-grid .char-card[data-id="doctor-strange"]').click();
  await page.waitForFunction(() => window.__mvx.state.characterId === 'doctor-strange' && window.__mvx.engine.getCharacter('A')?.id === 'doctor-strange', null, { timeout: 5000 });
  const equipInfo = await page.evaluate(() => {
    const m = window.__mvx;
    const def = m.engine.getCharacter('A');
    return {
      transformActive: Boolean(m.engine.getTransformInfo()?.active),
      transformName: def.transformation.name,
      hudName: document.querySelector('#hud-name').textContent,
      hudTitle: document.querySelector('#hud-title').textContent,
      wheel: [...document.querySelectorAll('#ov-wheel .ab-card .ab-name')].map((e) => e.firstChild.textContent.trim()),
      abilities: def.abilities.map((a) => a.name),
      heroName: document.querySelector('#pane-character .hero-name')?.textContent ?? '',
    };
  });
  check('equip-card-click', equipInfo.hudName === 'Doctor Strange' && equipInfo.heroName === 'Doctor Strange' && JSON.stringify(equipInfo.wheel) === JSON.stringify(equipInfo.abilities), `HUD="${equipInfo.hudName}", wheel=${JSON.stringify(equipInfo.wheel)}`);
  check('transform-cinematic', equipInfo.transformActive === true, `"${equipInfo.transformName}" active immediately after equipping`);
  // The overlay is painted by the UI interval (slow in headless/software-rendered mode) — wait for it to switch on.
  const tfOverlayOn = await waitForTransformOverlay(page, equipInfo.transformName);
  check('transform-overlay', tfOverlayOn.on && tfOverlayOn.name === equipInfo.transformName, `overlay "${tfOverlayOn.name}" shown at ${tfOverlayOn.fill} progress (${tfOverlayOn.count} activation(s) recorded)`);

  // One legend from every universe: card click → engine + wheel stay consistent.
  const perUniverse = {};
  let perUniverseOk = true;
  for (const [label] of universeExpect) {
    await clickRail(label);
    const first = page.locator('#gallery-grid .char-card').first();
    const id = await first.getAttribute('data-id');
    await first.click();
    await page.waitForFunction((wanted) => window.__mvx.state.characterId === wanted && window.__mvx.engine.getCharacter('A')?.id === wanted, id, { timeout: 5000 });
    const r = await page.evaluate(() => {
      const def = window.__mvx.engine.getCharacter('A');
      const wheel = [...document.querySelectorAll('#ov-wheel .ab-card .ab-name')].map((e) => e.firstChild.textContent.trim());
      return { id: def.id, universe: def.universe, ok: JSON.stringify(wheel) === JSON.stringify(def.abilities.map((a) => a.name)) && wheel.length === 3 };
    });
    perUniverse[label] = `${r.id} (${r.ok ? 'wheel ok' : 'wheel MISMATCH'})`;
    if (!r.ok) perUniverseOk = false;
  }
  check('equip-each-universe', perUniverseOk, JSON.stringify(perUniverse));

  /* ───────────────────────────── 3. Abilities, keyboard, bypass, transform ───────────────────────────── */

  await clickRail('All');
  await page.locator('#gallery-grid .char-card[data-id="iron-man"]').click();
  await page.waitForFunction(() => window.__mvx.engine.getCharacter('A')?.id === 'iron-man', null, { timeout: 5000 });
  const tCast = Date.now();
  await page.keyboard.press('1');
  await page.waitForFunction(() => window.__mvx.activity.some((a) => a.kind === 'ability' && a.phase === 'cast' && a.index === 0 && a.source === 'manual'), null, { timeout: 3000 });
  const cast1 = await page.evaluate(() => {
    const m = window.__mvx;
    const w = m.engine.getWheelState();
    return {
      phases: w.abilities.map((a) => a.phase),
      cooldown: w.abilities[0].cooldown,
      ev: m.activity.filter((a) => a.kind === 'ability' && a.phase === 'cast').slice(-1)[0],
      names: m.engine.getCharacter('A').abilities.map((a) => a.name),
    };
  });
  check('ability-key-1', cast1.phases[0] === 'active' && cast1.ev.name === cast1.names[0] && cast1.ev.source === 'manual', `"${cast1.ev.name}" cast, cooldown ${Math.round(cast1.cooldown)} ms (${Date.now() - tCast} ms after key)`);
  // The wheel classes are refreshed by the UI interval, which can be slow in headless CPU mode.
  // Poll inside the page and snapshot the classes in the same turn that the active class is seen,
  // so a slow round-trip can never observe the state after the ability has already ended.
  const cardStates = await page.evaluate(async () => {
    const active = /(^|\s)active(\s|$)/;
    const read = () => [...document.querySelectorAll('#ov-wheel .ab-card')].map((c) => c.className);
    const deadline = performance.now() + 4000;
    let states = read();
    while (performance.now() < deadline) {
      if (states.some((c) => active.test(c))) break;
      await new Promise((r) => setTimeout(r, 25));
      states = read();
    }
    return states;
  });
  const activeRe = /(^|\s)active(\s|$)/;
  check('ability-wheel-active-class', cardStates.length === 3 && activeRe.test(cardStates[0]) && cardStates.filter((c) => activeRe.test(c)).length === 1, JSON.stringify(cardStates));

  // Re-casting ability 1 during cooldown must be blocked and toast the remaining time.
  await page.keyboard.press('1');
  await page.waitForFunction(() => window.__mvx.activity.some((a) => a.kind === 'ability' && a.phase === 'blocked' && a.index === 0), null, { timeout: 3000 });
  const blocked = await page.evaluate(() => ({
    toast: document.querySelector('#stage-toast').textContent,
    toastOn: document.querySelector('#stage-toast').classList.contains('on'),
    ev: window.__mvx.activity.filter((a) => a.kind === 'ability' && a.phase === 'blocked').slice(-1)[0],
  }));
  check('ability-cooldown-blocked', blocked.toast.includes('recharging'), `toast: "${blocked.toast}"`);

  // Click ability card #2 → switches the single active ability.
  await page.locator('#ov-wheel .ab-card').nth(1).click();
  await page.waitForFunction(() => window.__mvx.activity.some((a) => a.kind === 'ability' && a.phase === 'cast' && a.index === 1 && a.source === 'manual'), null, { timeout: 3000 });
  const cast2 = await page.evaluate(() => {
    const w = window.__mvx.engine.getWheelState();
    const def = window.__mvx.engine.getCharacter('A');
    return { phases: w.abilities.map((a) => a.phase), ev: window.__mvx.activity.filter((a) => a.kind === 'ability' && a.phase === 'cast').slice(-1)[0], endEv: window.__mvx.activity.filter((a) => a.kind === 'ability' && a.phase === 'end').slice(-1)[0], expected: def.abilities[1].name };
  });
  check('ability-wheel-click', cast2.ev.name === cast2.expected && cast2.phases[1] === 'active' && cast2.phases[0] !== 'active', `"${cast2.ev.name}" active; previous ended=${cast2.endEv ? cast2.endEv.index === 0 : 'n/a'}`);

  // Key 3 casts the third ability (after ending #2).
  await page.keyboard.press('3');
  await page.waitForFunction(() => window.__mvx.activity.some((a) => a.kind === 'ability' && a.phase === 'cast' && a.index === 2 && a.source === 'manual'), null, { timeout: 3000 });
  check('ability-key-3', true, 'third ability cast from keyboard');

  // Right panel "Cast" button for the first ability once its cooldown has elapsed.
  await page.waitForFunction(() => window.__mvx.engine.getWheelState().abilities[0].cooldown <= 0, null, { timeout: 15000 });
  const before = await page.evaluate(() => window.__mvx.activity.filter((a) => a.kind === 'ability' && a.phase === 'cast' && a.index === 0).length);
  await page.locator('#pane-character .ab-row').nth(0).locator('button').click();
  await page.waitForFunction((n) => window.__mvx.activity.filter((a) => a.kind === 'ability' && a.phase === 'cast' && a.index === 0).length > n, before, { timeout: 3000 });
  check('ability-panel-cast-button', true, 'right-panel Cast button fires the ability after cooldown');

  // Bypass toggle (button + B key).
  await page.locator('#btn-bypass').click();
  const by1 = await page.evaluate(() => ({ on: window.__mvx.engine.isBypass(), label: document.querySelector('#btn-bypass-label').textContent, cls: document.querySelector('#btn-bypass').classList.contains('on') }));
  await page.keyboard.press('b');
  const by2 = await page.evaluate(() => ({ on: window.__mvx.engine.isBypass(), label: document.querySelector('#btn-bypass-label').textContent }));
  check('bypass-toggle', by1.on === true && by1.label === 'ORIGINAL CAM' && by1.cls && by2.on === false && by2.label === 'TRANSFORMED', `click → "${by1.label}", key B → "${by2.label}"`);

  // Replay transformation with T key and wait for it to finish.
  await armTransformOverlayRecorder(page);
  await page.keyboard.press('t');
  await page.waitForFunction(() => window.__mvx.engine.getTransformInfo()?.active === true, null, { timeout: 3000, polling: 50 });
  const tfInfo = await page.evaluate(() => window.__mvx.engine.getTransformInfo());
  const tfDur = tfInfo.durationMs;
  const tfOn = await waitForTransformOverlay(page, tfInfo.name);
  await page.waitForFunction(() => window.__mvx.engine.getTransformInfo()?.active === false, null, { timeout: tfDur + 4000, polling: 100 });
  await page.waitForFunction(() => document.querySelector('#ov-transform').classList.contains('on') === false, null, { timeout: 4000, polling: 100 }).catch(() => {});
  const tfOff = await page.evaluate(() => ({ on: document.querySelector('#ov-transform').classList.contains('on'), infoActive: window.__mvx.engine.getTransformInfo()?.active, cls: document.querySelector('.mode-tab.active').dataset.mode }));
  check('transform-replay-key-T', tfOn.on && tfOn.name === tfInfo.name && tfOff.on === false && tfOff.infoActive === false, `overlay "${tfOn.name}" shown at ${tfOn.fill} progress → cleared after ${tfDur} ms`);

  /* ───────────────────────────── 4. FX pane & settings persistence ───────────────────────────── */

  await page.locator('#right-tabs .rtab[data-tab="fx"]').click();
  const fxVis = await page.evaluate(() => ({ active: document.querySelector('#pane-fx').classList.contains('active'), rows: document.querySelectorAll('#pane-fx .toggle').length, sliders: document.querySelectorAll('#pane-fx input[type=range]').length }));
  const qBtn = (text) => page.locator('#pane-fx .seg button').filter({ hasText: new RegExp(`^${text}$`) });
  await qBtn('Perf').click();
  await page.waitForFunction(() => window.__mvx.engine.stats.quality === 'performance', null, { timeout: 8000 });
  const perfRes = await page.evaluate(() => ({ w: window.__mvx.engine.stats.width, h: window.__mvx.engine.stats.height }));
  const storedSettings = await page.evaluate(() => new Promise((res) => chrome.storage.local.get('mvx_settings', (r) => res(r.mvx_settings))));
  check('fx-quality-preset', fxVis.active && perfRes.w === 854 && perfRes.h === 480 && storedSettings?.quality === 'performance', `Perf → ${perfRes.w}×${perfRes.h}, persisted quality=${storedSettings?.quality}`);
  // Toggle the studio HUD off and back on (should hide overlays via .no-hud).
  const hudToggle = page.locator('#pane-fx .toggle').filter({ hasText: 'Show studio HUD' }).locator('input');
  await hudToggle.click();
  await page.waitForFunction(() => document.querySelector('#stage-wrap').classList.contains('no-hud'), null, { timeout: 3000 });
  const hudOff = await page.evaluate(() => getComputedStyle(document.querySelector('#ov-hud')).display);
  await hudToggle.click();
  await page.waitForFunction(() => !document.querySelector('#stage-wrap').classList.contains('no-hud'), null, { timeout: 3000 });
  check('fx-hud-toggle', hudOff === 'none', `HUD display when disabled: ${hudOff}`);
  await qBtn('Auto').click();
  await page.waitForFunction(() => window.__mvx.engine.settings.quality === 'auto', null, { timeout: 5000 });
  await page.locator('#right-tabs .rtab[data-tab="character"]').click();

  /* ───────────────────────────── 5. Battle mode ───────────────────────────── */

  await page.locator('#mode-tabs .mode-tab[data-mode="battle"]').click();
  await page.waitForFunction(() => window.__mvx.engine.isBattle() && document.querySelector('#main').classList.contains('mode-battle'), null, { timeout: 5000 });
  const battleInit = await page.evaluate(() => ({
    optionsA: document.querySelectorAll('#battle-a option').length,
    optionsB: document.querySelectorAll('#battle-b option').length,
    b: window.__mvx.engine.getCharacter('B')?.id,
    presets: [...document.querySelectorAll('#battle-presets .pchip')].map((c) => c.textContent),
  }));
  check('battle-enter', battleInit.optionsA >= 31 && battleInit.optionsB >= 31 && Boolean(battleInit.b) && battleInit.presets.length === 6, `A options=${battleInit.optionsA}, B="${battleInit.b}", presets=${battleInit.presets.length}`);

  await page.locator('#battle-presets .pchip').nth(1).click();
  await page.waitForFunction(() => window.__mvx.engine.getCharacter('A')?.id === 'goku' && window.__mvx.engine.getCharacter('B')?.id === 'superman', null, { timeout: 5000 });
  const presetState = await page.evaluate(() => ({ a: window.__mvx.engine.getCharacter('A').id, b: window.__mvx.engine.getCharacter('B').id, selA: document.querySelector('#battle-a').value, selB: document.querySelector('#battle-b').value }));
  check('battle-preset', presetState.a === 'goku' && presetState.b === 'superman' && presetState.selA === 'goku' && presetState.selB === 'superman', `preset "Goku vs Superman" → A=${presetState.selA}, B=${presetState.selB}`);

  await page.locator('#btn-clash').click();
  // Snapshot the clash in the same page turn that observes it active (no polling round-trip race).
  const clash1 = await page.evaluate(async () => {
    const deadline = performance.now() + 2500;
    let info = window.__mvx.engine.getClashInfo();
    while (!info.active && performance.now() < deadline) {
      await new Promise((r) => setTimeout(r, 25));
      info = window.__mvx.engine.getClashInfo();
    }
    return info;
  });
  await page.waitForTimeout(450);
  await page.screenshot({ path: join(outDir, '02-battle.png') });
  screenshots.push('02-battle.png');
  // Wait for manual clash (2.5s) and the preset's scheduled clash (1.9s + 2.5s) to finish.
  await page.waitForFunction(() => window.__mvx.engine.getClashInfo().active === false, null, { timeout: 9000 });
  const clashInfo = await page.evaluate(() => {
    const m = window.__mvx;
    return {
      clashCasts: m.activity.filter((a) => a.kind === 'ability' && a.source === 'clash').map((a) => `${a.fighter}:${a.name}`),
      banners: m.activity.filter((a) => a.kind === 'banner').map((a) => `${a.bannerKind}:${a.title}:${a.subtitle}`),
      score: m.engine.getBattleScore(),
      stateScore: m.state.scoreA,
      next: m.engine.getNextClashAt() > performance.now(),
      timers: m.engine.getClashInfo(),
      timerText: document.querySelector('#clash-timer').textContent,
    };
  });
  check('battle-clash', clash1.active && clashInfo.clashCasts.length >= 4 && clashInfo.banners.some((b) => b.startsWith('clash:CLASH!')), `"${clash1.title}" · casts=${JSON.stringify(clashInfo.clashCasts)} · score=${JSON.stringify(clashInfo.score)}`);
  check('battle-next-clash-scheduled', clashInfo.next === true, `clash timer HUD: "${clashInfo.timerText}"`);
  // Fighter B's autopilot fires periodically; wait for it to register at least one auto cast.
  await page.waitForFunction(() => window.__mvx.activity.some((a) => a.kind === 'ability' && a.fighter === 'B' && a.phase === 'cast' && a.source === 'auto'), null, { timeout: 20000 });
  const afterAuto = await page.evaluate(() => ({
    score: window.__mvx.engine.getBattleScore(),
    stateScoreA: window.__mvx.state.scoreA,
    scoreAEl: document.querySelector('#score-a').textContent,
    scoreBEl: document.querySelector('#score-b').textContent,
    autoCasts: window.__mvx.activity.filter((a) => a.kind === 'ability' && a.fighter === 'B' && a.source === 'auto' && a.phase === 'cast').map((a) => a.name),
  }));
  check('battle-auto-abilities', afterAuto.score.a >= 2 && afterAuto.score.b >= 1 && afterAuto.autoCasts.length >= 1 && afterAuto.scoreBEl === String(afterAuto.score.b), `B auto casts=${JSON.stringify(afterAuto.autoCasts)} · score A=${afterAuto.score.a} (HUD ${afterAuto.scoreAEl}) B=${afterAuto.score.b} (HUD ${afterAuto.scoreBEl})`);

  await page.locator('#btn-swap').click();
  await page.waitForFunction(() => window.__mvx.engine.getCharacter('A')?.id === 'superman' && window.__mvx.engine.getCharacter('B')?.id === 'goku', null, { timeout: 5000 });
  const swapped = await page.evaluate(() => ({ a: window.__mvx.engine.getCharacter('A').id, b: window.__mvx.engine.getCharacter('B').id, toast: document.querySelector('#stage-toast').textContent }));
  check('battle-swap', swapped.a === 'superman' && swapped.b === 'goku', `A=${swapped.a}, B=${swapped.b}, toast="${swapped.toast}"`);

  await page.locator('#btn-cam-b').click();
  await page.waitForTimeout(900);
  const camB = await page.evaluate(() => ({ btn: document.querySelector('#btn-cam-b').textContent, toast: document.querySelector('#stage-toast').textContent }));
  console.log('info  second-camera:', JSON.stringify(camB));

  /* ───────────────────────────── 6. Practice lab ───────────────────────────── */

  await page.locator('#mode-tabs .mode-tab[data-mode="practice"]').click();
  await page.waitForFunction(() => document.querySelector('#main').classList.contains('mode-practice'), null, { timeout: 5000 });
  await page.waitForTimeout(250);
  const practice1 = await page.evaluate(() => {
    const m = window.__mvx;
    const def = m.engine.getCharacter('A');
    const box = document.querySelector('#ov-practice').getBoundingClientRect();
    return {
      title: document.querySelector('#drill-title').textContent,
      gesture: document.querySelector('#drill-gesture').textContent,
      status: document.querySelector('#drill-status').textContent,
      score: document.querySelector('#drill-score').textContent,
      visible: box.width > 100 && box.height > 40,
      expectedGesture: def.abilities[0].gesture.label,
      expectedTitle: `Drill 1 of 3 · ${def.abilities[0].name}`,
    };
  });
  check('practice-overlay', practice1.visible && practice1.title === practice1.expectedTitle && practice1.gesture === practice1.expectedGesture, `"${practice1.title}" · gesture "${practice1.gesture}" · status "${practice1.status}" · ${practice1.score}`);
  await page.locator('#btn-next-drill').click();
  const practice2 = await page.evaluate(() => ({
    title: document.querySelector('#drill-title').textContent,
    expected: `Drill 2 of 3 · ${window.__mvx.engine.getCharacter('A').abilities[1].name}`,
  }));
  check('practice-next-drill', practice2.title === practice2.expected, `"${practice2.title}"`);
  await page.screenshot({ path: join(outDir, '04-practice.png') });
  screenshots.push('04-practice.png');
  console.log('info  practice gesture drills require a real hand in front of the camera; headless fake camera has none, so gesture-sourced drill clearing is covered by unit tests (synthetic landmarks), not here.');

  /* ───────────────────────────── 7. Forge (custom character) ───────────────────────────── */

  await page.locator('#mode-tabs .mode-tab[data-mode="forge"]').click();
  await page.waitForFunction(() => document.querySelector('#main').classList.contains('mode-forge') && window.__mvx.forge?.getPreview(), null, { timeout: 5000 });
  const forge0 = await page.evaluate(() => {
    const m = window.__mvx;
    const box = document.querySelector('#forge-panel').getBoundingClientRect();
    const prev = m.forge.getPreview();
    return { visible: box.width > 200 && box.height > 200, previewId: prev.id, previewName: prev.name, engineId: m.engine.getCharacter('A').id, engineCustom: Boolean(m.engine.getCharacter('A').custom), textInputs: document.querySelectorAll('#forge-panel input[type=text]').length, selects: document.querySelectorAll('#forge-panel select').length };
  });
  check('forge-open-live-preview', forge0.visible && forge0.previewId === forge0.engineId && forge0.engineCustom === true, `preview "${forge0.previewName}" (${forge0.previewId}) is on stage; ${forge0.textInputs} text inputs, ${forge0.selects} selects`);

  const nameInput = page.locator('#forge-panel input[type="text"]').first();
  await nameInput.fill('Test Sentinel');
  await page.locator('#forge-panel select').nth(0).selectOption('crown'); // mask
  await page.locator('#forge-panel select').nth(4).selectOption('katana'); // weapon
  await page.locator('#forge-panel select').nth(6).selectOption('shield'); // ability 1 effect (selects: 0 mask, 1 hair, 2 aura, 3 armor, 4 weapon, 5 transform style, 6.. ability 1)
  await page.waitForFunction(() => {
    const p = window.__mvx.forge.getPreview();
    return p.name === 'Test Sentinel' && p.art.head.includes('crown') && p.art.weapon === 'katana' && p.abilities[0].effect === 'shield';
  }, null, { timeout: 4000 });
  const forgeEdit = await page.evaluate(() => {
    const p = window.__mvx.forge.getPreview();
    const staged = window.__mvx.engine.getCharacter('A');
    return { name: staged.name, id: staged.id, custom: Boolean(staged.custom), abilities: staged.abilities.map((a) => `${a.name} [${a.effect} · ${a.gesture.sign} · ${a.gesture.zone}${a.holdToCast ? ' · hold' : ''}]`), head: p.art.head, weapon: p.art.weapon };
  });
  check('forge-edit-preview', forgeEdit.name === 'Test Sentinel' && forgeEdit.custom === true && forgeEdit.abilities.length === 3, `${JSON.stringify(forgeEdit)}`);
  await page.waitForTimeout(200);
  await page.screenshot({ path: join(outDir, '03-forge.png') });
  screenshots.push('03-forge.png');

  await page.locator('#forge-panel .forge-actions button').filter({ hasText: 'Save & Equip' }).click();
  await page.waitForFunction(() => window.__mvx.state.customs.length === 1 && window.__mvx.state.characterId === window.__mvx.state.customs[0].id, null, { timeout: 5000 });
  const saved = await page.evaluate(async () => {
    const m = window.__mvx;
    const stored = await new Promise((res) => chrome.storage.local.get('mvx_custom_characters', (r) => res(r.mvx_custom_characters)));
    const customRail = [...document.querySelectorAll('.rail-btn')].find((b) => b.querySelector('.rlabel')?.textContent === 'Custom');
    return {
      id: m.state.customs[0].id,
      storedCount: Array.isArray(stored) ? stored.length : 0,
      storedName: stored?.[0]?.name,
      storedAbilities: stored?.[0]?.abilities?.length,
      equippedId: m.engine.getCharacter('A').id,
      equippedCustom: Boolean(m.engine.getCharacter('A').custom),
      savedCards: document.querySelectorAll('#forge-side .saved-card').length,
      railCount: customRail?.querySelector('.rcount')?.textContent,
      transformActive: Boolean(m.engine.getTransformInfo()?.active),
    };
  });
  check('forge-save-equip', saved.storedCount === 1 && saved.storedName === 'Test Sentinel' && saved.storedAbilities === 3 && saved.equippedId === saved.id && saved.equippedCustom && saved.savedCards === 1 && saved.railCount === '1', `stored=${saved.storedCount} ("${saved.storedName}", ${saved.storedAbilities} abilities) · equipped=${saved.equippedId} · custom rail count=${saved.railCount} · saved cards=${saved.savedCards}`);

  // Custom universe in the gallery shows the new legend; clicking equips it.
  await clickRail('Custom');
  await page.waitForFunction((id) => Boolean(document.querySelector(`#gallery-grid .char-card[data-id="${id}"]`)), saved.id, { timeout: 5000 });
  const customCard = await page.evaluate(() => ({ mode: window.__mvx.state.mode, cards: document.querySelectorAll('#gallery-grid .char-card').length }));
  await page.locator(`#gallery-grid .char-card[data-id="${saved.id}"]`).click();
  await page.waitForFunction((id) => window.__mvx.state.characterId === id && window.__mvx.engine.getCharacter('A')?.id === id, saved.id, { timeout: 5000 });
  const customEquipped = await page.evaluate(() => ({
    mode: window.__mvx.state.mode,
    hud: document.querySelector('#hud-name').textContent,
    wheel: [...document.querySelectorAll('#ov-wheel .ab-card .ab-name')].map((e) => e.firstChild.textContent.trim()),
    abilities: window.__mvx.engine.getCharacter('A').abilities.map((a) => a.name),
  }));
  check('custom-in-gallery', customCard.mode === 'studio' && customCard.cards === 1 && customEquipped.hud === 'Test Sentinel' && JSON.stringify(customEquipped.wheel) === JSON.stringify(customEquipped.abilities), `universe=Custom, card+wheel ok: ${JSON.stringify(customEquipped.wheel)}`);

  // Re-open in Forge from saved list, edit round-trip, then delete.
  await page.locator('#mode-tabs .mode-tab[data-mode="forge"]').click();
  await page.locator('#forge-side .saved-card').first().click();
  const reopened = await page.evaluate(() => ({
    name: document.querySelector('#forge-panel input[type="text"]')?.value,
    deleteVisible: getComputedStyle(document.querySelector('#forge-delete')).display !== 'none',
    previewId: window.__mvx.forge.getPreview()?.id,
  }));
  check('forge-reopen-saved', reopened.name === 'Test Sentinel' && reopened.deleteVisible && reopened.previewId === saved.id, `restored input "${reopened.name}", delete button visible`);
  await page.locator('#forge-delete').click();
  await page.waitForFunction(() => window.__mvx.state.customs.length === 0, null, { timeout: 5000 });
  const deleted = await page.evaluate(async () => {
    const m = window.__mvx;
    const stored = await new Promise((res) => chrome.storage.local.get('mvx_custom_characters', (r) => res(r.mvx_custom_characters)));
    const customRail = [...document.querySelectorAll('.rail-btn')].find((b) => b.querySelector('.rlabel')?.textContent === 'Custom');
    return { storedCount: Array.isArray(stored) ? stored.length : 0, customRail: customRail?.querySelector('.rcount')?.textContent, stateChar: m.state.characterId, toast: document.querySelector('#stage-toast').textContent };
  });
  await page.locator('#mode-tabs .mode-tab[data-mode="studio"]').click();
  await page.waitForFunction(() => window.__mvx.engine.getCharacter('A')?.id === 'iron-man' && window.__mvx.state.mode === 'studio', null, { timeout: 5000 });
  check('forge-delete', deleted.storedCount === 0 && deleted.customRail === '0' && deleted.stateChar === 'iron-man', `storage empty, custom rail=0, restored equipped legend=${(await page.evaluate(() => window.__mvx.engine.getCharacter('A').id))}, toast "${deleted.toast}"`);

  /* ───────────────────────────── 8. Popup & Meet bridge config ───────────────────────────── */

  // Open the popup as a normal extension page (same origin/storage as the action popup).
  const popup = await ctx.newPage();
  popup.on('pageerror', (e) => diagnostics.pageErrors.push(`popup: ${e.message}`));
  popup.on('console', (m) => recordConsole(m.type(), m.text()));
  await popup.goto(`chrome-extension://${extId}/popup.html`, { waitUntil: 'domcontentloaded' });
  await popup.waitForFunction(() => document.querySelectorAll('#char-select option').length >= 31, null, { timeout: 10000 });
  const popup0 = await popup.evaluate(() => ({
    options: document.querySelectorAll('#char-select option').length,
    groups: document.querySelectorAll('#char-select optgroup').length,
    name: document.querySelector('#char-name').textContent,
    meetState: document.querySelector('#meet-state').textContent,
    toggle: document.querySelector('#meet-toggle').checked,
  }));
  check('popup-loads', popup0.options === 31 && popup0.groups === 7 && popup0.name === 'Iron Man' && popup0.toggle === false, `${popup0.options} legends in ${popup0.groups} universe groups · selected "${popup0.name}" · "${popup0.meetState}"`);

  // The real checkbox is visually hidden inside the switch label; click the switch like a user would.
  await popup.locator('#meet-card .p-switch').click();
  await popup.waitForFunction(() => document.querySelector('#meet-state').textContent.startsWith('ON — live as'), null, { timeout: 5000 });
  await popup.locator('#char-select').selectOption('goku');
  await popup.waitForFunction(() => document.querySelector('#meet-state').textContent.includes('Goku'), null, { timeout: 5000 });
  const meetStored = await popup.evaluate(() => new Promise((res) => chrome.storage.local.get('mvx_meet_config', (r) => res(r.mvx_meet_config))));
  check('popup-meet-toggle', meetStored?.enabled === true && meetStored?.characterId === 'goku' && typeof meetStored?.stamp === 'number', `mvx_meet_config: enabled=${meetStored?.enabled}, characterId=${meetStored?.characterId}, quality=${meetStored?.quality}, stamp=${Boolean(meetStored?.stamp)}`);
  await popup.locator('#char-preview').screenshot({ path: join(outDir, '05-popup.png') }).catch(async () => {
    await popup.screenshot({ path: join(outDir, '05-popup.png') });
  });
  screenshots.push('05-popup.png');

  // Studio reacts to that external config change through chrome.storage.onChanged.
  await page.waitForFunction(() => window.__mvx.state.meetEnabled === true && document.querySelector('#btn-meet-label').textContent === 'MEET: LIVE', null, { timeout: 5000 });
  check('studio-follows-storage', true, 'popup toggle ON was mirrored into the already-open studio tab');

  await popup.locator('#meet-card .p-switch').click();
  await popup.waitForFunction(() => document.querySelector('#meet-state').textContent.startsWith('OFF'), null, { timeout: 5000 });
  await page.waitForFunction(() => window.__mvx.state.meetEnabled === false && document.querySelector('#btn-meet-label').textContent === 'MEET: OFF', null, { timeout: 5000 });
  const meetOff = await popup.evaluate(() => new Promise((res) => chrome.storage.local.get('mvx_meet_config', (r) => res(r.mvx_meet_config))));
  check('meet-toggle-off-sync', meetOff?.enabled === false, 'popup OFF → storage enabled=false → studio label "MEET: OFF"');

  // Flip Meet ON from the studio top-bar button, then OFF again.
  await page.locator('#btn-meet-live').click();
  await page.waitForFunction(() => window.__mvx.state.meetEnabled === true && document.querySelector('#btn-meet-label').textContent === 'MEET: LIVE', null, { timeout: 5000 });
  const onCfg = await page.evaluate(() => new Promise((res) => chrome.storage.local.get('mvx_meet_config', (r) => res(r.mvx_meet_config))));
  await page.locator('#btn-meet-live').click();
  await page.waitForFunction(() => window.__mvx.state.meetEnabled === false && document.querySelector('#btn-meet-label').textContent === 'MEET: OFF', null, { timeout: 5000 });
  check('studio-meet-button', onCfg?.enabled === true && onCfg?.characterId === 'iron-man', `ON → config written for "${onCfg?.characterId}" (quality ${onCfg?.quality}); OFF again`);

  // Gestures tab: codex of 12 signs + mapping list of 3 abilities.
  await page.locator('#right-tabs .rtab[data-tab="gestures"]').click();
  const gPane = await page.evaluate(() => ({
    active: document.querySelector('#pane-gestures').classList.contains('active'),
    codex: document.querySelectorAll('#pane-gestures .codex-item').length,
    rows: document.querySelectorAll('#pane-gestures .ab-row').length,
  }));
  check('gesture-pane', gPane.active && gPane.codex === 12 && gPane.rows === 3, `codex items=${gPane.codex}, mapped abilities=${gPane.rows}`);

  /* ───────────────────────────── Diagnostics & report ───────────────────────────── */

  const engineDiag = await page.evaluate(() => {
    const m = window.__mvx;
    const errs = [...new Set([...(m.state.errors || []), ...(m.engine.tracker?.status?.errors || [])])];
    return { stateErrors: m.state.errors, trackerErrors: m.engine.tracker?.status?.errors ?? [], frames: m.engine.stats.frames, dropped: m.engine.stats.dropped, activityErrors: m.activity.filter((a) => a.kind === 'error').map((a) => a.message) };
  });
  diagnostics.engineErrors = engineDiag.stateErrors;
  diagnostics.trackerErrors = engineDiag.trackerErrors;
  const detectErrors = diagnostics.engineErrors.filter((e) => /Detect error|Frame error|Tracker init failed|Boot error/i.test(e));
  check('no-runtime-errors', diagnostics.pageErrors.length === 0 && diagnostics.consoleErrors.length === 0 && detectErrors.length === 0, `pageErrors=${diagnostics.pageErrors.length}, console errors=${diagnostics.consoleErrors.length} (${diagnostics.consoleBenign.length} benign MediaPipe "INFO: Created TensorFlow Lite XNNPACK delegate" notices), engine detect/frame errors=${detectErrors.length}, trackerErrors=${diagnostics.trackerErrors.length}`);

  const finishedAt = new Date();
  const report = {
    kind: 'studio-and-popup',
    startedAt: startedAt.toISOString(),
    finishedAt: finishedAt.toISOString(),
    durationMs: finishedAt - startedAt,
    environment: {
      chrome: chromeVersion,
      headless: !HEADED,
      platform: `${platform()} ${release()}`,
      cpu: cpus()[0]?.model ?? 'unknown',
      cores: cpus().length,
      totalMemGb: round(totalmem() / 1024 ** 3, 1),
      node: process.version,
      webglRenderer: lastSample.webglRenderer,
      camera: 'Chromium fake capture device (--use-fake-device-for-media-stream)',
    },
    passed: results.filter((r) => r.pass).length,
    failed,
    results,
    benchmark,
    diagnostics,
    info: { secondCamera: camB, practiceStatus: practice1.status, practiceScore: practice1.score },
    screenshots,
  };
  writeFileSync(join(outDir, 'studio.json'), JSON.stringify(report, null, 2));
  writeFileSync(join(outDir, 'benchmark-studio.json'), JSON.stringify({ environment: report.environment, benchmark }, null, 2));
  console.log(`\n${report.passed}/${results.length} checks passed · report: docs/verification/studio.json`);
} catch (err) {
  failed++;
  console.error('VERIFY ERROR:', err?.stack || err);
  try {
    writeFileSync(
      join(outDir, 'studio.json'),
      JSON.stringify({ kind: 'studio-and-popup', startedAt: startedAt.toISOString(), failed: true, error: String(err?.stack || err), results, diagnostics, screenshots }, null, 2),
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
  console.error(`\nVerification failed: ${failed} problem(s).`);
  process.exit(1);
}
console.log('Studio + popup verification passed.');
