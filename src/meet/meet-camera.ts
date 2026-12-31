/* Hidden extension-page engine that turns raw Meet camera frames into transformed frames.
 * Runs inside an extension iframe (chrome-extension://…/meet-camera.html), so it has full
 * access to chrome.storage, MediaPipe WASM/models and WebGL. Frames arrive from the MAIN-world
 * hook as transferred ImageBitmaps; processed ImageBitmaps are transferred straight back.
 */
import { MultiverseEngine } from '../engine/engine';
import { BUILTIN_CHARACTERS, getCharacterById } from '../characters';
import { STORAGE_KEYS, type CharacterDef, type MeetConfig } from '../engine/types';
import { storageGet, storageOnChanged } from '../engine/storage';

const canvas = document.getElementById('meet-camera-stage') as HTMLCanvasElement;
const statusEl = document.getElementById('meet-camera-status');

const DEFAULT_MEET: MeetConfig = {
  enabled: false,
  characterId: 'iron-man',
  quality: 'balanced',
  mirror: true,
  backgroundFx: true,
  segmentationEnabled: true,
  showSkeleton: false,
  stamp: 0,
};

const scratch = document.createElement('canvas');
scratch.width = 1280;
scratch.height = 720;
const sctx = scratch.getContext('2d', { alpha: false })!;

let config: MeetConfig = { ...DEFAULT_MEET };
let engine: MultiverseEngine | null = null;
let currentCharKey = '';
let currentScratchW = 1280;
let currentScratchH = 720;
let frameCount = 0;
let processedCount = 0;
let lastError = '';
let initialised = false;

function log(message: string): void {
  lastError = message;
  if (statusEl) statusEl.textContent = `MVX · ${message}`.slice(0, 120);
}

async function resolveCharacter(): Promise<CharacterDef> {
  const custom = config.customCharacter ?? null;
  if (custom && custom.id === config.characterId) return custom;
  const customs = (await storageGet<CharacterDef[]>(STORAGE_KEYS.customCharacters, [])) ?? [];
  if (custom && custom.universe === 'custom') return custom;
  return getCharacterById(config.characterId, customs.length ? customs : BUILTIN_CHARACTERS.filter((c) => c.custom));
}

function applyConfigToEngine(transformOnChange: boolean): void {
  if (!engine) return;
  engine.updateSettings({
    quality: config.quality ?? 'balanced',
    mirror: config.mirror ?? true,
    backgroundFx: config.backgroundFx ?? true,
    segmentationEnabled: config.segmentationEnabled ?? true,
    showSkeleton: config.showSkeleton ?? false,
    trackingEnabled: true,
    soundEnabled: false,
    targetFps: 30,
  });
  void resolveCharacter().then((def) => {
    const key = `${def.id}:${def.art.head}:${def.colors.primary}${def.colors.secondary}${def.colors.glow}`;
    if (!engine || key === currentCharKey) return;
    const first = currentCharKey === '';
    currentCharKey = key;
    engine.setCharacter(def, { transform: transformOnChange && !first });
  });
}

function ensureEngine(): MultiverseEngine {
  if (engine) return engine;
  engine = new MultiverseEngine(canvas, {
    onError: (msg) => {
      lastError = msg;
      if (statusEl) statusEl.textContent = `MVX · ${msg}`.slice(0, 120);
    },
    onQuality: (q) => {
      if (statusEl) statusEl.textContent = `MVX · ${q}`;
    },
  });
  engine.attachExternalCanvas(scratch, scratch.width / scratch.height, 'A');
  engine.updateSettings({
    quality: config.quality ?? 'balanced',
    mirror: config.mirror ?? true,
    backgroundFx: config.backgroundFx ?? true,
    segmentationEnabled: config.segmentationEnabled ?? true,
    showSkeleton: config.showSkeleton ?? false,
    trackingEnabled: true,
    soundEnabled: false,
    targetFps: 30,
  });
  engine.startManual();
  applyConfigToEngine(false);
  initialised = true;
  return engine;
}

function drawCover(ctx: CanvasRenderingContext2D, src: CanvasImageSource, sw: number, sh: number, cw: number, ch: number): void {
  const scale = Math.max(cw / sw, ch / sh);
  const dw = sw * scale;
  const dh = sh * scale;
  ctx.drawImage(src, (cw - dw) / 2, (ch - dh) / 2, dw, dh);
}

function setConfig(next: Partial<MeetConfig> | undefined | null, announce = true): void {
  if (!next || typeof next !== 'object') return;
  const prevChar = config.characterId;
  const prevCustomStamp = config.customCharacter?.name;
  config = { ...DEFAULT_MEET, ...config, ...next };
  if (engine) applyConfigToEngine(announce && (prevChar !== config.characterId || prevCustomStamp !== config.customCharacter?.name));
  if (announce) {
    try {
      window.postMessage({ source: 'mvx-camera', type: 'config-ack', characterId: config.characterId, enabled: config.enabled }, '*');
    } catch {
      // ignore
    }
  }
}

window.addEventListener('message', (ev: MessageEvent) => {
  const data = ev.data as
    | { source?: string; type?: string; config?: Partial<MeetConfig>; id?: number; epoch?: number; bitmap?: ImageBitmap; width?: number; height?: number }
    | null;
  if (!data || typeof data !== 'object') return;

  if (data.source === 'mvx-bridge' && data.type === 'config' && data.config) {
    setConfig(data.config, true);
    return;
  }

  if (data.source !== 'mvx-hook') return;

  if (data.type === 'config' && data.config) {
    // The hook echoes the config resent by the bridge; keep local state in sync silently.
    setConfig(data.config as Partial<MeetConfig>, false);
    return;
  }

  if (data.type === 'frame') {
    const bmp = data.bitmap;
    const id = data.id ?? 0;
    const epoch = data.epoch ?? 0;
    if (!bmp) return;
    void handleFrame(bmp, id, epoch);
  }
});

async function handleFrame(bmp: ImageBitmap, id: number, epoch: number): Promise<void> {
  try {
    frameCount++;
    const eng = ensureEngine();
    // Fit the raw frame into the processing scratch canvas at up to 1280px wide.
    const bw = bmp.width || 1280;
    const bh = bmp.height || 720;
    const aspect = bw / bh;
    const targetW = Math.max(320, Math.min(1280, Math.round(bw / 2) * 2));
    const targetH = Math.max(240, Math.round(targetW / aspect / 2) * 2);
    if (targetW !== currentScratchW || targetH !== currentScratchH) {
      currentScratchW = targetW;
      currentScratchH = targetH;
      scratch.width = targetW;
      scratch.height = targetH;
      eng.attachExternalCanvas(scratch, aspect, 'A');
    }
    drawCover(sctx, bmp, bw, bh, scratch.width, scratch.height);
    bmp.close?.();
    // Drive exactly one synchronous engine frame so the response matches this request.
    eng.renderOnce();
    const out = await createImageBitmap(canvas);
    processedCount++;
    window.parent.postMessage({ source: 'mvx-camera', type: 'processed', id, epoch, bitmap: out }, '*', [out]);
  } catch (err) {
    log(String(err).split('\n')[0]);
    try {
      window.parent.postMessage({ source: 'mvx-camera', type: 'processed-error', id, epoch }, '*');
    } catch {
      // ignore
    }
  }
}

async function boot(): Promise<void> {
  try {
    const stored = await storageGet<MeetConfig | null>(STORAGE_KEYS.meetConfig, null);
    if (stored) config = { ...DEFAULT_MEET, ...stored };
  } catch {
    // ignore
  }
  // Pre-create the engine so WebGL + model loading starts before the first frame arrives.
  try {
    ensureEngine();
  } catch (err) {
    log(`engine init: ${String(err)}`);
  }
  setConfig({}, false);
  // Announce readiness to the parent Meet page (MAIN-world hook + ISOLATED bridge).
  try {
    window.parent.postMessage({ source: 'mvx-camera', type: 'ready' }, '*');
  } catch {
    // ignore
  }

  storageOnChanged((changes) => {
    const ch = changes[STORAGE_KEYS.meetConfig];
    if (ch && ch.newValue) setConfig(ch.newValue as Partial<MeetConfig>, true);
  });

  // Expose diagnostics for local verification harnesses (not used by Meet itself).
  (window as unknown as { __mvxMeetCamera?: unknown }).__mvxMeetCamera = {
    getEngine: () => engine,
    getConfig: () => config,
    getStats: () => ({
      initialised,
      frames: frameCount,
      processed: processedCount,
      character: currentCharKey,
      enabled: config.enabled,
      quality: engine?.stats.quality ?? 'n/a',
      fps: engine?.stats.fps ?? 0,
      tracking: engine?.getTrackingFrame()?.raw ?? null,
      errors: lastError,
    }),
  };
}

window.addEventListener('pagehide', () => {
  try {
    window.parent.postMessage({ source: 'mvx-camera', type: 'bye' }, '*');
  } catch {
    // ignore
  }
});

void boot();
