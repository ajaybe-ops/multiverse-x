/* MULTIVERSE X — Studio application controller. */
import {
  MultiverseEngine,
  type AbilityEventInfo,
  type Banner,
  type ResolvedQuality,
  type TransformInfo,
} from '../engine/engine';
import {
  BATTLE_PRESETS,
  BUILTIN_CHARACTERS,
  UNIVERSES,
  UNIVERSE_MAP,
  charactersByUniverse,
} from '../characters';
import { getCharacterHeadThumb } from '../engine/art';
import { matchGestureSpec } from '../engine/gestures';
import { hexToRgb } from '../engine/fx-utils';
import {
  DEFAULT_SETTINGS,
  STORAGE_KEYS,
  type AbilityDef,
  type CharacterDef,
  type EngineSettings,
  type EngineStats,
  type HandSign,
  type MeetConfig,
  type QualityPreset,
  type TrackerStatus,
  type UniverseId,
} from '../engine/types';
import { storageGet, storageOnChanged, storageSet } from '../engine/storage';
import { DemoFeed } from './demo-feed';
import { ForgeController, type ForgeContext } from './forge';

/* ───────────────────────────── Helpers ───────────────────────────── */

type Mode = 'studio' | 'battle' | 'forge' | 'practice';
type UniverseFilter = UniverseId | 'all';

function q<T extends HTMLElement>(selector: string): T {
  const node = document.querySelector(selector);
  if (!node) throw new Error(`MULTIVERSE X: missing element ${selector}`);
  return node as T;
}

function make<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
}

const EFFECT_GLYPHS: Record<string, string> = {
  orb: '◉', beam: '➤', lightning: 'ϟ', portal: '◎', shield: '⬡', domain: '✦', weapon: '⚔', speed: '»',
  web: '#', chaos: '∞', armor: '⛨', blast: '✸', eyes: '◉', summon: '♜', slash: '✧', dragon: '≋', awaken: '▲', clones: '⧉',
};

const UNIVERSE_SHORT: Record<UniverseId, string> = {
  marvel: 'Marvel',
  dc: 'DC',
  dragonball: 'Dragon Ball',
  naruto: 'Naruto',
  jujutsu: 'JJK',
  demonslayer: 'Demon Slayer',
  onepiece: 'One Piece',
  custom: 'Custom',
};

const CODEX_SIGNS: Array<{ sign: HandSign; short: string; label: string }> = [
  { sign: 'open_palm', short: 'PALM', label: 'Open palm' },
  { sign: 'fist', short: 'FIST', label: 'Closed fist' },
  { sign: 'peace', short: 'V', label: 'Peace sign' },
  { sign: 'point', short: '☝', label: 'Pointing finger' },
  { sign: 'rock', short: 'ROCK', label: 'Horn sign' },
  { sign: 'thumb_up', short: '👍', label: 'Thumbs up' },
  { sign: 'pinch', short: 'PINCH', label: 'Pinch / OK' },
  { sign: 'claw', short: 'CLAW', label: 'Clawed hand' },
  { sign: 'three', short: '3', label: 'Three fingers' },
  { sign: 'shaka', short: 'SHAKA', label: 'Hang-loose' },
  { sign: 'finger_cross', short: 'SEAL', label: 'Two-hand seal' },
  { sign: 'two_palms', short: 'PALMS', label: 'Both palms raised' },
];

const QUALITY_LABEL: Record<string, string> = {
  performance: 'PERF',
  balanced: 'BALANCED',
  cinematic: 'CINEMA',
  auto: 'AUTO',
};

/* ───────────────────────────── State ───────────────────────────── */

const state = {
  mode: 'studio' as Mode,
  universe: 'all' as UniverseFilter,
  search: '',
  characterId: 'iron-man',
  customs: [] as CharacterDef[],
  settings: { ...DEFAULT_SETTINGS } as EngineSettings,
  meetEnabled: false,
  meetConfig: null as MeetConfig | null,
  bypass: false,
  battleB: 'doctor-doom',
  sourceKind: 'connecting' as 'connecting' | 'camera' | 'demo',
  scoreA: 0,
  errors: [] as string[],
};

const drill = {
  index: 0,
  cleared: [false, false, false],
  done: 0,
  completedAll: false,
  advanceTimer: 0,
};

let engine: MultiverseEngine;
let forge: ForgeController;
let demo: DemoFeed | null = null;
let demoMode = false;
let currentStream: MediaStream | null = null;
let cameraDeviceId = '';
let cameraDevices: MediaDeviceInfo[] = [];
let secondCamStream: MediaStream | null = null;
let camBOn = false;
let camBKind: 'mirror' | 'second' = 'mirror';
let clashTimer = 0;
let stats: EngineStats | null = null;
let trackerStatus: TrackerStatus | null = null;
let lastErrorToastAt = 0;
let toastTimer = 0;
let lastEventText = '';
let lastEventAt = 0;

const thumbCache = new Map<string, string>();
let wheelCards: Array<{ root: HTMLButtonElement; bar: HTMLElement; cd: HTMLElement; key: HTMLElement }> = [];
const codexEls = new Map<HandSign, HTMLElement>();

/* ───────────────────────────── Character helpers ───────────────────────────── */

function findCharacter(id: string): CharacterDef {
  const builtin = BUILTIN_CHARACTERS.find((c) => c.id === id);
  if (builtin) return builtin;
  const custom = state.customs.find((c) => c.id === id);
  if (custom) return custom;
  return BUILTIN_CHARACTERS[0];
}

function thumbUrl(def: CharacterDef): string {
  const key = `${def.id}|${def.art.head}|${def.colors.primary}|${def.colors.secondary}|${def.colors.glow}|${def.name}`;
  let url = thumbCache.get(key);
  if (!url) {
    const src = getCharacterHeadThumb(def);
    const c = document.createElement('canvas');
    c.width = 192;
    c.height = 192;
    const ctx = c.getContext('2d');
    if (ctx) ctx.drawImage(src, 0, 0, src.width, src.height, 0, 0, 192, 192);
    url = c.toDataURL('image/png');
    thumbCache.set(key, url);
  }
  return url;
}

function applyAccent(def: CharacterDef): void {
  const root = document.documentElement;
  root.style.setProperty('--accent', def.colors.primary);
  const [r, g, b] = hexToRgb(def.colors.glow);
  // Use a vivid blend of primary and glow for interactive accents.
  const [pr, pg, pb] = hexToRgb(def.colors.primary);
  root.style.setProperty('--accent-raw', `${Math.round(pr * 0.55 + r * 0.45)}, ${Math.round(pg * 0.55 + g * 0.45)}, ${Math.round(pb * 0.55 + b * 0.45)}`);
}

function toast(message: string): void {
  const el = q('#stage-toast');
  el.textContent = message;
  el.classList.add('on');
  if (toastTimer) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el.classList.remove('on'), 3200);
}

function noteEvent(text: string): void {
  lastEventText = text;
  lastEventAt = performance.now();
}

/** Rolling activity log exposed on window.__mvx for diagnostics and automated verification. */
export interface ActivityLogEntry {
  t: number;
  kind: 'ability' | 'banner' | 'error' | 'transform' | 'mode' | 'meet' | 'info';
  [key: string]: unknown;
}
const activity: ActivityLogEntry[] = [];
function logActivity(kind: ActivityLogEntry['kind'], data: Record<string, unknown> = {}): void {
  activity.push({ t: Math.round(performance.now()), kind, ...data });
  if (activity.length > 400) activity.splice(0, activity.length - 400);
}

/* ───────────────────────────── Equip / hero ───────────────────────────── */

function equipCharacter(def: CharacterDef, opts: { transform?: boolean; silent?: boolean } = {}): void {
  state.characterId = def.id;
  state.scoreA = 0;
  engine.setCharacter(def, { transform: Boolean(opts.transform) });
  void storageSet(STORAGE_KEYS.selectedCharacter, def.id);
  applyAccent(def);
  updateHero(def);
  updateHud(def);
  renderGallery();
  renderWheel();
  renderGesturesPane();
  renderBattleSelects();
  if (state.mode === 'practice') setupDrill(def);
  if (state.meetEnabled) void syncMeetConfig(false);
  if (opts.transform) noteEvent(`${def.name} transformed — ${def.transformation.name}`);
}

function updateHud(def: CharacterDef): void {
  const u = UNIVERSE_MAP[def.universe] ?? UNIVERSE_MAP.custom;
  q('#hud-universe').textContent = `${(u?.name ?? 'Custom').toUpperCase()} UNIVERSE`;
  q('#hud-name').textContent = def.name;
  q('#hud-title').textContent = def.title;
  const abilities = q('#hud-abilities');
  abilities.replaceChildren();
  def.abilities.forEach((ab, i) => {
    const chip = make('span', 'hud-ab');
    chip.textContent = `${i + 1} · ${ab.name}${ab.holdToCast ? ' ◈' : ''}`;
    chip.title = `${ab.name} — ${ab.gesture.label}${ab.holdToCast ? ' (hold to charge)' : ''}`;
    abilities.append(chip);
  });
}

function updateHero(def: CharacterDef): void {
  const pane = q('#pane-character');
  const u = UNIVERSE_MAP[def.universe] ?? UNIVERSE_MAP.custom;
  pane.replaceChildren();

  const hero = make('div', 'hero');
  hero.style.setProperty('--cc', def.colors.primary);
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 256;
  const cx = cv.getContext('2d');
  if (cx) {
    const src = getCharacterHeadThumb(def);
    cx.drawImage(src, 0, 0, src.width, src.height, 0, 0, 256, 256);
  }
  const sw = make('div', 'hero-swatches');
  for (const c of [def.colors.primary, def.colors.secondary, def.colors.glow, def.colors.dark]) {
    const s = make('div', 'swatch');
    s.style.background = c;
    s.title = c;
    sw.append(s);
  }
  hero.append(
    cv,
    make('div', 'hero-universe', `${(u?.name ?? 'CUSTOM').toUpperCase()} UNIVERSE`),
    make('div', 'hero-name', def.name),
    make('div', 'hero-title', def.title),
    sw,
    make('div', 'hero-quote', `“${def.quote}”`),
  );
  pane.append(hero);

  // Transformation
  const secTf = make('div', 'sec');
  secTf.append(make('div', 'sec-title', 'Transformation'));
  const tf = make('div', 'tf-card');
  const meta = make('div', 'tf-meta');
  meta.append(
    make('span', 'meta-pill', def.transformation.style),
    make('span', 'meta-pill', `${(def.transformation.durationMs / 1000).toFixed(1)}s`),
    make('span', 'meta-pill', `aura: ${def.art.aura.replace('_', ' ')}`),
  );
  const replay = make('button', 'btn btn-accent', '⟳  Play transformation');
  replay.addEventListener('click', replayTransform);
  tf.append(make('div', 'tf-card-name', def.transformation.name), make('div', 'tf-card-tag', def.transformation.tagline), meta, replay);
  secTf.append(tf);
  pane.append(secTf);

  // Abilities
  const secAb = make('div', 'sec');
  secAb.append(make('div', 'sec-title', 'Signature abilities'));
  const list = make('div', 'ab-list');
  def.abilities.forEach((ab, i) => list.append(buildAbilityRow(def, ab, i, true)));
  secAb.append(list);
  pane.append(secAb);

  // Bio
  const secBio = make('div', 'sec');
  secBio.append(make('div', 'sec-title', 'Dossier'), make('p', 'bio', def.bio));
  const kbd = make('div', 'kbd-row');
  kbd.style.marginTop = '10px';
  for (const [k, label] of [['1-3', 'Cast ability'], ['B', 'Bypass FX'], ['T', 'Replay transform'], ['M', 'Meet bridge']] as const) {
    const chip = make('span', 'kbd');
    chip.append(make('kbd', undefined, k), document.createTextNode(label));
    kbd.append(chip);
  }
  secBio.append(kbd);
  pane.append(secBio);
}

function buildAbilityRow(def: CharacterDef, ab: AbilityDef, index: number, withCast: boolean): HTMLElement {
  const row = make('div', 'ab-row');
  row.style.setProperty('--ab-color', ab.color ?? def.colors.glow);
  const icon = make('div', 'ab-row-icon', EFFECT_GLYPHS[ab.effect] ?? '◆');
  const main = make('div', 'ab-row-main');
  const name = make('div', 'ab-row-name');
  name.append(document.createTextNode(ab.name));
  const tag = make('span', 'meta-pill', ab.holdToCast ? 'HOLD' : 'INSTANT');
  tag.style.fontSize = '8px';
  name.append(tag);
  const gest = make('div', 'ab-row-gesture', `✋ ${ab.gesture.label}`);
  const desc = make('div', 'ab-row-desc', ab.description);
  main.append(name, gest, desc);
  row.append(icon, main);
  if (withCast) {
    const btn = make('button', 'btn btn-sm', 'Cast');
    btn.title = `Trigger ${ab.name} manually (key ${index + 1})`;
    btn.addEventListener('click', () => castAbility(index));
    row.append(btn);
  }
  return row;
}

function castAbility(index: number): void {
  const def = engine.getCharacter('A');
  if (!def) return;
  const ab = def.abilities[index];
  if (!ab) return;
  engine.sound.unlock();
  engine.triggerAbility(index);
}

function replayTransform(): void {
  engine.sound.unlock();
  engine.reTransform();
}

/* ───────────────────────────── Rail & gallery ───────────────────────────── */

function renderRail(): void {
  const rail = q('#universe-rail');
  rail.replaceChildren();
  const entries: Array<{ id: UniverseFilter; glyph: string; label: string; color: string; count: number; title: string }> = [
    {
      id: 'all',
      glyph: 'ALL',
      label: 'All',
      color: '#8b5cf6',
      count: BUILTIN_CHARACTERS.length + state.customs.length,
      title: 'All legends',
    },
    ...UNIVERSES.map((u) => ({
      id: u.id as UniverseFilter,
      glyph: u.glyph,
      label: UNIVERSE_SHORT[u.id],
      color: u.color,
      count: charactersByUniverse(u.id, state.customs).length,
      title: `${u.name} — ${u.subtitle}`,
    })),
  ];
  for (const e of entries) {
    const btn = make('button', 'rail-btn');
    btn.style.setProperty('--uc', e.color);
    btn.title = e.title;
    if (state.universe === e.id) btn.classList.add('active');
    btn.append(make('span', 'rcount', String(e.count)), make('span', 'glyph', e.glyph), make('span', 'rlabel', e.label));
    btn.addEventListener('click', () => selectUniverse(e.id));
    rail.append(btn);
  }
}

function selectUniverse(id: UniverseFilter): void {
  state.universe = id;
  if (state.mode === 'forge') setMode('studio');
  state.search = '';
  const search = q<HTMLInputElement>('#gallery-search');
  search.value = '';
  renderRail();
  renderGallery();
}

function renderGallery(): void {
  const grid = q('#gallery-grid');
  grid.replaceChildren();

  let list: CharacterDef[];
  if (state.universe === 'all') list = [...BUILTIN_CHARACTERS, ...state.customs];
  else list = charactersByUniverse(state.universe, state.customs);

  const query = state.search.trim().toLowerCase();
  if (query) {
    list = list.filter(
      (c) => c.name.toLowerCase().includes(query) || c.title.toLowerCase().includes(query) || c.universe.toLowerCase().includes(query),
    );
  }

  // Headings
  const u = state.universe === 'all' ? null : UNIVERSE_MAP[state.universe];
  q('#gallery-eyebrow').textContent = u ? u.subtitle : 'MULTIVERSE';
  q('#gallery-title').textContent = u ? `${UNIVERSE_SHORT[u.id]} Legends` : 'All Legends';
  q('#gallery-count').textContent = `${list.length} ${list.length === 1 ? 'legend' : 'legends'}`;
  q('#gallery-hint').textContent = u && u.id === 'custom'
    ? 'Forge your own legend with custom look, aura, transformation and gesture-mapped abilities.'
    : 'Tap a legend to transform. Their 3 abilities appear in the ability wheel below the stage.';

  // Forge-new card in custom (and as first item when searching nothing)
  if (state.universe === 'custom' || state.universe === 'all') {
    const newCard = make('button', 'char-new');
    newCard.append(make('b', undefined, '＋'), document.createTextNode('Forge new legend'));
    newCard.addEventListener('click', () => {
      setMode('forge');
      forge.open(null);
    });
    grid.append(newCard);
  }

  if (!list.length && state.universe !== 'custom' && state.universe !== 'all') {
    const empty = make('div', 'empty-note', 'No legends found.');
    empty.style.gridColumn = '1 / -1';
    grid.append(empty);
  }

  for (const def of list) {
    const card = make('button', 'char-card');
    card.style.setProperty('--cc', def.colors.primary);
    card.dataset.id = def.id;
    if (def.id === state.characterId) card.classList.add('active');
    const img = new Image();
    img.className = 'char-thumb';
    img.alt = def.name;
    img.draggable = false;
    img.src = thumbUrl(def);
    const badge = make('span', `char-badge${def.custom ? ' custom' : ''}`, def.custom ? 'CUSTOM' : (UNIVERSE_MAP[def.universe]?.glyph ?? ''));
    const meta = make('div', 'char-meta');
    meta.append(make('div', 'char-name', def.name), make('div', 'char-title', def.title));
    card.append(img, badge, meta);
    card.addEventListener('click', () => equipCharacter(def, { transform: true }));
    grid.append(card);
  }
}

/* ───────────────────────────── Ability wheel / gestures UI ───────────────────────────── */

function renderWheel(): void {
  const wrap = q('#ov-wheel');
  wrap.replaceChildren();
  wheelCards = [];
  const def = engine.getCharacter('A');
  if (!def) return;
  def.abilities.forEach((ab, i) => {
    const color = ab.color ?? def.colors.glow;
    const card = make('button', 'ab-card');
    card.style.setProperty('--ab-color', color);
    card.title = `${ab.name} — ${ab.description}`;
    const icon = make('div', 'ab-icon', EFFECT_GLYPHS[ab.effect] ?? '◆');
    const text = make('div', 'ab-text');
    const name = make('div', 'ab-name');
    name.append(document.createTextNode(ab.name));
    const mode = make('span', 'ab-tag', ab.holdToCast ? 'HOLD' : 'INSTANT');
    name.append(mode);
    const gest = make('div', 'ab-gesture');
    gest.append(document.createTextNode('✋ '));
    const gb = make('b', undefined, ab.gesture.label);
    gest.append(gb);
    text.append(name, gest);
    const key = make('span', 'ab-key', String(i + 1));
    const cd = make('div', 'ab-cd');
    const bar = make('div', 'ab-progress');
    card.append(icon, text, key, cd, bar);
    card.addEventListener('click', () => castAbility(i));
    wrap.append(card);
    wheelCards.push({ root: card, bar, cd, key });
  });
}

function renderGesturesPane(): void {
  const pane = q('#pane-gestures');
  pane.replaceChildren();
  codexEls.clear();
  const def = engine.getCharacter('A');
  if (!def) return;

  const secAb = make('div', 'sec');
  secAb.append(make('div', 'sec-title', 'Your gesture map'));
  const list = make('div', 'ab-list');
  def.abilities.forEach((ab, i) => list.append(buildAbilityRow(def, ab, i, true)));
  secAb.append(list);
  const how = make('div', 'note');
  how.style.marginTop = '10px';
  how.innerHTML =
    '<b>How it works:</b> hold the hand sign steady for ~0.15s to trigger an instant ability. ' +
    'For <b>HOLD</b> abilities, keep holding to charge (the wheel fills up), then drop the gesture to fire — the longer the hold, the stronger the cast. One ability is active at a time.';
  secAb.append(how);
  pane.append(secAb);

  const secCodex = make('div', 'sec');
  secCodex.append(make('div', 'sec-title', 'Gesture codex'));
  const codex = make('div', 'codex');
  for (const s of CODEX_SIGNS) {
    const item = make('div', 'codex-item');
    item.title = s.label;
    item.append(make('span', 'codex-sign', s.short), document.createTextNode(s.label));
    codex.append(item);
    codexEls.set(s.sign, item);
  }
  secCodex.append(codex);
  pane.append(secCodex);
}

/* ───────────────────────────── Right pane: FX & camera ───────────────────────────── */

function updateSetting(patch: Partial<EngineSettings>): void {
  state.settings = { ...state.settings, ...patch };
  engine.updateSettings(patch);
  void storageSet(STORAGE_KEYS.settings, state.settings);
  q('#stage-wrap').classList.toggle('no-hud', !state.settings.showHud);
  if (state.meetEnabled && ('quality' in patch || 'backgroundFx' in patch || 'segmentationEnabled' in patch || 'showSkeleton' in patch || 'mirrorMeet' in patch)) {
    void syncMeetConfig(false);
  }
  if ('mirrorMeet' in patch) renderMeetPane();
}

function segControl<T extends string>(options: Array<{ value: T; label: string }>, current: T, onPick: (v: T) => void): HTMLElement {
  const seg = make('div', 'seg');
  for (const o of options) {
    const b = make('button', o.value === current ? 'active' : '', o.label);
    b.type = 'button';
    b.addEventListener('click', () => {
      seg.querySelectorAll('button').forEach((x) => x.classList.remove('active'));
      b.classList.add('active');
      onPick(o.value);
    });
    seg.append(b);
  }
  return seg;
}

function toggleRow(label: string, hint: string, checked: boolean, onChange: (v: boolean) => void): HTMLElement {
  const row = make('label', 'toggle');
  const text = make('span', undefined, label);
  if (hint) text.append(make('small', undefined, hint));
  const input = make('input', 'switch');
  input.type = 'checkbox';
  input.checked = checked;
  input.addEventListener('change', () => onChange(input.checked));
  row.append(text, input);
  return row;
}

function sliderRow(label: string, value: number, onChange: (v: number) => void): HTMLElement {
  const ctl = make('div', 'ctl');
  const lab = make('div', 'ctl-label');
  lab.append(make('span', undefined, label), make('small', undefined, `${Math.round(value * 100)}%`));
  const input = make('input');
  input.type = 'range';
  input.min = '0';
  input.max = '1';
  input.step = '0.01';
  input.value = String(value);
  const paint = () => input.style.setProperty('--val', `${Math.round(Number(input.value) * 100)}%`);
  paint();
  input.addEventListener('input', () => {
    paint();
    const small = lab.querySelector('small');
    if (small) small.textContent = `${Math.round(Number(input.value) * 100)}%`;
    onChange(Number(input.value));
  });
  ctl.append(lab, input);
  return ctl;
}

function buildFxPane(): void {
  const pane = q('#pane-fx');
  pane.replaceChildren();
  const s = state.settings;

  // Performance
  pane.append(make('div', 'sec-title', 'Performance'));
  const qCtl = make('div', 'ctl');
  const qLabel = make('div', 'ctl-label', 'Quality preset');
  qLabel.append(make('small', undefined, 'auto adapts live'));
  qCtl.append(qLabel);
  qCtl.append(
    segControl<QualityPreset>(
      [
        { value: 'auto', label: 'Auto' },
        { value: 'performance', label: 'Perf' },
        { value: 'balanced', label: 'Balanced' },
        { value: 'cinematic', label: 'Cinema' },
      ],
      s.quality,
      (v) => updateSetting({ quality: v }),
    ),
  );
  pane.append(qCtl);

  const fpsField = make('div', 'field');
  fpsField.append(make('label', undefined, 'Target frame rate'));
  const fpsSel = make('select');
  for (const v of [24, 30, 60]) fpsSel.append(new Option(`${v} fps`, String(v)));
  fpsSel.value = String(s.targetFps);
  fpsSel.addEventListener('change', () => updateSetting({ targetFps: Number(fpsSel.value) }));
  fpsField.append(fpsSel);
  pane.append(fpsField);

  // Tracking & visuals
  const secVis = make('div', 'sec');
  secVis.append(make('div', 'sec-title', 'Tracking & visuals'));
  secVis.append(
    toggleRow('Mirror my camera', 'Mirror the local preview horizontally', s.mirror, (v) => updateSetting({ mirror: v })),
    toggleRow('Face, hand & pose tracking', 'MediaPipe landmarks drive the character overlay', s.trackingEnabled, (v) => updateSetting({ trackingEnabled: v })),
    toggleRow('Background segmentation', 'Replaces the background behind you', s.segmentationEnabled, (v) => updateSetting({ segmentationEnabled: v })),
    toggleRow('Background FX', 'Arena backdrops, domains and speed fields', s.backgroundFx, (v) => updateSetting({ backgroundFx: v })),
    toggleRow('Show tracking skeleton', 'Debug overlay of face / pose / hand landmarks', s.showSkeleton, (v) => updateSetting({ showSkeleton: v })),
    toggleRow('Show studio HUD', 'Name plate and gesture readout on the stage', s.showHud, (v) => updateSetting({ showHud: v })),
  );
  pane.append(secVis);

  // Audio
  const secAudio = make('div', 'sec');
  secAudio.append(make('div', 'sec-title', 'Sound'));
  secAudio.append(toggleRow('Sound effects', 'Synthesised locally with Web Audio — no audio files', s.soundEnabled, (v) => updateSetting({ soundEnabled: v })));
  secAudio.append(
    sliderRow('Master volume', s.volume, (v) => updateSetting({ volume: v })),
    sliderRow('SFX volume', s.sfxVolume, (v) => updateSetting({ sfxVolume: v })),
  );
  const test = make('div', 'test-grid');
  for (let i = 0; i < 3; i++) {
    const b = make('button', 'btn btn-sm', `▶ SFX ${i + 1}`);
    b.addEventListener('click', () => {
      const def = engine.getCharacter('A');
      const ab = def?.abilities[i];
      if (!ab) return;
      engine.sound.unlock();
      engine.sound.playAbility(ab, 'cast', 1, 0);
    });
    test.append(b);
  }
  secAudio.append(test);
  pane.append(secAudio);

  // Camera
  const secCam = make('div', 'sec');
  secCam.append(make('div', 'sec-title', 'Camera source'));
  const camField = make('div', 'field');
  camField.append(make('label', undefined, 'Input device'));
  const camSel = make('select');
  camSel.id = 'cam-select';
  camSel.addEventListener('change', () => {
    const v = camSel.value;
    if (v === 'demo') startDemoFeed();
    else void startCamera(v);
  });
  camField.append(camSel);
  secCam.append(camField);
  const camBtns = make('div', 'field-row');
  const restart = make('button', 'btn btn-sm', '↻ Restart camera');
  restart.addEventListener('click', () => void startCamera(cameraDeviceId || undefined));
  const demoBtn = make('button', 'btn btn-sm', '▷ Use demo feed');
  demoBtn.addEventListener('click', () => startDemoFeed());
  camBtns.append(restart, demoBtn);
  secCam.append(camBtns);
  const camNote = make('div', 'note');
  camNote.style.marginTop = '10px';
  camNote.textContent = 'Everything runs on this device: video never leaves your browser. If no camera is available, the animated demo feed keeps every studio feature usable.';
  secCam.append(camNote);
  pane.append(secCam);

  populateCameraSelect();
}

function populateCameraSelect(): void {
  const sel = document.getElementById('cam-select') as HTMLSelectElement | null;
  if (!sel) return;
  sel.replaceChildren();
  cameraDevices.forEach((d, i) => {
    sel.append(new Option(d.label || `Camera ${i + 1}`, d.deviceId));
  });
  sel.append(new Option('▷ Animated demo feed (no camera)', 'demo'));
  if (state.sourceKind === 'demo') sel.value = 'demo';
  else if (cameraDeviceId && cameraDevices.some((d) => d.deviceId === cameraDeviceId)) sel.value = cameraDeviceId;
  else if (cameraDevices[0]) sel.value = cameraDevices[0].deviceId;
}

/* ───────────────────────────── Right pane: Meet ───────────────────────────── */

async function syncMeetConfig(announce = true): Promise<void> {
  const def = findCharacter(state.characterId);
  const cfg: MeetConfig = {
    enabled: state.meetEnabled,
    characterId: def.id,
    customCharacter: def.custom ? def : null,
    quality: state.settings.quality,
    mirror: state.settings.mirrorMeet,
    backgroundFx: state.settings.backgroundFx,
    segmentationEnabled: state.settings.segmentationEnabled,
    showSkeleton: state.settings.showSkeleton,
    stamp: Date.now(),
  };
  state.meetConfig = cfg;
  await storageSet(STORAGE_KEYS.meetConfig, cfg);
  updateMeetTopButton();
  renderMeetPane();
  if (announce) {
    toast(
      state.meetEnabled
        ? `Meet bridge ON — broadcasting as ${def.name}. Reload any open Meet tab once.`
        : 'Meet bridge OFF — Meet receives your original camera again.',
    );
  }
  try {
    if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) chrome.runtime.sendMessage({ type: 'mvx-refresh-badge' });
  } catch {
    // plain web / no service worker
  }
}

function setMeetEnabled(on: boolean): void {
  state.meetEnabled = on;
  void syncMeetConfig(true);
}

function updateMeetTopButton(): void {
  const btn = q('#btn-meet-live');
  btn.classList.toggle('on', state.meetEnabled);
  q('#btn-meet-label').textContent = state.meetEnabled ? 'MEET: LIVE' : 'MEET: OFF';
}

function renderMeetPane(): void {
  const pane = q('#pane-meet');
  pane.replaceChildren();
  const def = findCharacter(state.characterId);
  const on = state.meetEnabled;

  const hero = make('div', `meet-hero${on ? '' : ' off'}`);
  hero.append(make('div', 'meet-icon', 'M'));
  const txt = make('div');
  txt.append(
    make('div', 'meet-state', on ? 'Meet camera bridge is LIVE' : 'Meet camera bridge is OFF'),
    make('div', 'meet-sub', on ? `Meet receives "${def.name}" at ${state.settings.quality} quality${state.settings.mirrorMeet ? ' · mirrored' : ''}.` : 'Meet receives your raw camera. Flip the switch to go live.'),
  );
  hero.append(txt);
  pane.append(hero);

  const secT = make('div', 'sec');
  secT.append(make('div', 'sec-title', 'Bridge'));
  secT.append(
    toggleRow('Use transformed camera in Google Meet', 'Instantly swaps between raw camera and your legend in every open Meet tab', on, (v) => setMeetEnabled(v)),
  );
  secT.append(
    toggleRow('Mirror the Meet output', 'Leave off if your Meet self-view already mirrors', state.settings.mirrorMeet, (v) => updateSetting({ mirrorMeet: v })),
  );
  const prof = make('div', 'field');
  prof.append(make('label', undefined, 'Meet profile (follows the equipped legend)'));
  const profSel = make('select');
  const groups: Array<[string, CharacterDef[]]> = [
    ...UNIVERSES.filter((u) => u.id !== 'custom').map((u) => [u.name, charactersByUniverse(u.id, state.customs)] as [string, CharacterDef[]]),
    ['Custom', state.customs] as [string, CharacterDef[]],
  ];
  for (const [label, list] of groups) {
    if (!list.length) continue;
    const og = document.createElement('optgroup');
    og.label = label;
    for (const c of list) og.append(new Option(c.name, c.id));
    profSel.append(og);
  }
  profSel.value = def.id;
  profSel.addEventListener('change', () => {
    equipCharacter(findCharacter(profSel.value), { transform: false });
  });
  prof.append(profSel);
  secT.append(prof);
  pane.append(secT);

  const secHow = make('div', 'sec');
  secHow.append(make('div', 'sec-title', 'How to use it in Meet'));
  const steps = make('ol', 'steps');
  for (const html of [
    'Flip the bridge <b>ON</b> here or from the extension popup, then choose your legend above.',
    'Open <code>https://meet.google.com</code> and join a meeting (reload the tab once if it was already open before installing).',
    'In Meet, keep your normal camera selected. The extension patches <code>getUserMedia</code>, so Meet receives the transformed canvas feed — your microphone audio passes through untouched.',
    'To go back to your original camera instantly, flip the bridge <b>OFF</b> (or press <code>B</code> in the studio while live).',
  ]) {
    const li = make('li');
    li.innerHTML = html;
    steps.append(li);
  }
  secHow.append(steps);
  pane.append(secHow);

  const secCfg = make('div', 'sec');
  secCfg.append(make('div', 'sec-title', 'Current bridge config'));
  const cfgNote = make('div', 'note');
  const cfg = state.meetConfig;
  if (cfg) {
    cfgNote.innerHTML =
      `<b>${cfg.enabled ? 'enabled' : 'disabled'}</b> · character <span class="inline-code">${cfg.characterId}</span> · quality <span class="inline-code">${cfg.quality}</span> · mirror <span class="inline-code">${cfg.mirror}</span> · bgFx <span class="inline-code">${cfg.backgroundFx}</span> · mask <span class="inline-code">${cfg.segmentationEnabled}</span>`;
  } else {
    cfgNote.textContent = 'The bridge config is written the first time you flip the switch.';
  }
  secCfg.append(cfgNote);
  const btns = make('div', 'field-row');
  btns.style.marginTop = '10px';
  const copy = make('button', 'btn btn-sm', '⧉ Copy config JSON');
  copy.addEventListener('click', () => {
    const text = JSON.stringify(state.meetConfig ?? { enabled: state.meetEnabled, characterId: state.characterId }, null, 2);
    navigator.clipboard?.writeText(text).then(
      () => toast('Meet bridge config copied to clipboard.'),
      () => toast('Clipboard blocked — config is shown above.'),
    );
  });
  const openMeet = make('button', 'btn btn-sm', '↗ Open Google Meet');
  openMeet.addEventListener('click', () => window.open('https://meet.google.com/', '_blank', 'noopener'));
  btns.append(copy, openMeet);
  secCfg.append(btns);
  pane.append(secCfg);

  const hint = make('div', 'note');
  hint.style.marginTop = '12px';
  hint.innerHTML = '<b>Honest note:</b> a hidden extension iframe runs the WebGL engine and hands processed frames back to Meet\'s page. Live sign-in to Meet cannot be automated from this build, so end-to-end behaviour is verified with a local Meet-protocol harness (see <span class="inline-code">docs/MEET.md</span>).';
  pane.append(hint);
}

/* ───────────────────────────── Camera management ───────────────────────────── */

function setSourceBadge(kind: 'live' | 'demo' | 'connecting', label: string): void {
  const badge = q('#source-badge');
  badge.classList.toggle('live', kind === 'live');
  badge.classList.toggle('demo', kind === 'demo');
  q('#source-label').textContent = label;
}

async function startCamera(deviceId?: string): Promise<void> {
  if (!navigator.mediaDevices?.getUserMedia) {
    startDemoFeed('Camera API unavailable');
    return;
  }
  stopDemo();
  setSourceBadge('connecting', 'REQUESTING CAMERA…');
  const video: MediaTrackConstraints = deviceId
    ? { deviceId: { exact: deviceId }, width: { ideal: 1280 }, height: { ideal: 720 } }
    : { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' };
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video, audio: false });
    cameraDeviceId = stream.getVideoTracks()[0]?.getSettings().deviceId ?? deviceId ?? '';
    currentStream = stream;
    state.sourceKind = 'camera';
    await engine.attachCamera(stream, 'A');
    setSourceBadge('live', 'LIVE CAMERA');
    if (state.mode === 'battle') await syncFighterB();
    void refreshDevices();
    noteEvent(`Camera live — ${stream.getVideoTracks()[0]?.label || 'default camera'}`);
  } catch (err) {
    const name = err instanceof Error ? err.name : 'Error';
    const reason =
      name === 'NotAllowedError' || name === 'SecurityError'
        ? 'Camera permission was denied'
        : name === 'NotFoundError' || name === 'OverconstrainedError'
          ? 'No camera device found'
          : `Camera unavailable (${name})`;
    startDemoFeed(reason);
  }
}

function startDemoFeed(reason?: string): void {
  if (!demo) return;
  stopDemo();
  demoMode = true;
  state.sourceKind = 'demo';
  engine.attachExternalCanvas(demo.canvas, 16 / 9, 'A');
  demo.start();
  setSourceBadge('demo', 'DEMO FEED');
  if (state.mode === 'battle') void syncFighterB();
  populateCameraSelect();
  if (reason) toast(`${reason} — switched to the animated demo feed.`);
  else noteEvent('Animated demo feed active');
}

function stopDemo(): void {
  if (!demoMode) return;
  demoMode = false;
  demo?.stop();
}

async function refreshDevices(): Promise<void> {
  try {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    const all = await navigator.mediaDevices.enumerateDevices();
    cameraDevices = all.filter((d) => d.kind === 'videoinput');
    populateCameraSelect();
  } catch {
    // ignore
  }
}

/* ───────────────────────────── Battle mode ───────────────────────────── */

async function enterBattle(): Promise<void> {
  engine.setBattle(true);
  engine.resetBattleScores();
  state.scoreA = 0;
  const b = engine.getCharacter('B');
  if (!b) {
    setFighterB(state.battleB || 'doctor-doom', true);
  } else {
    // Replay an entrance for the second fighter when re-entering battle mode.
    engine.setCharacter(b, { which: 'B', transform: true });
  }
  await syncFighterB();
  renderBattleSelects();
  updateBattleButtons();
  noteEvent('Battle mode — automatic abilities and cinematic clashes are live');
}

function leaveBattle(): void {
  engine.setBattle(false);
  if (clashTimer) {
    window.clearTimeout(clashTimer);
    clashTimer = 0;
  }
  if (camBKind === 'second' || state.sourceKind !== 'camera') engine.detachCamera('B');
  if (camBKind === 'second') {
    secondCamStream = null;
    camBOn = false;
    camBKind = 'mirror';
  }
  updateBattleButtons();
}

async function syncFighterB(): Promise<void> {
  if (state.mode !== 'battle') return;
  if (camBKind === 'second' && secondCamStream) {
    await engine.attachCamera(secondCamStream, 'B');
    return;
  }
  if (state.sourceKind === 'demo' || !currentStream) {
    if (demo) engine.attachExternalCanvas(demo.canvas, 16 / 9, 'B');
    return;
  }
  await engine.attachCamera(currentStream, 'B');
}

async function toggleSecondCamera(): Promise<void> {
  if (camBOn) {
    camBOn = false;
    camBKind = 'mirror';
    await syncFighterB();
    secondCamStream = null;
    updateBattleButtons();
    toast('Fighter 2 is using the mirrored main feed again.');
    return;
  }
  let other: MediaDeviceInfo | undefined;
  try {
    const all = await navigator.mediaDevices.enumerateDevices();
    cameraDevices = all.filter((d) => d.kind === 'videoinput');
    other = cameraDevices.find((d) => d.deviceId && d.deviceId !== 'default' && d.deviceId !== cameraDeviceId);
  } catch {
    other = undefined;
  }
  if (!other) {
    toast('Only one camera detected — Fighter 2 mirrors your main feed. Plug in a second camera to go head-to-head.');
    return;
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { deviceId: { exact: other.deviceId }, width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: false,
    });
    secondCamStream = stream;
    camBOn = true;
    camBKind = 'second';
    await engine.attachCamera(stream, 'B');
    updateBattleButtons();
    toast(`Fighter 2 is live from "${other.label || 'second camera'}".`);
  } catch {
    toast('Could not open the second camera — mirroring the main feed instead.');
    camBOn = false;
    camBKind = 'mirror';
    await syncFighterB();
  }
}

function updateBattleButtons(): void {
  const btn = q('#btn-cam-b');
  btn.classList.toggle('btn-accent', camBOn);
  btn.textContent = camBOn ? '◉ 2nd Camera: ON' : '◉ 2nd Camera';
}

function setFighterB(id: string, transform = true): void {
  const def = findCharacter(id);
  state.battleB = def.id;
  engine.setCharacter(def, { which: 'B', transform });
  renderBattleSelects();
}

function renderBattleSelects(): void {
  const selA = q<HTMLSelectElement>('#battle-a');
  const selB = q<HTMLSelectElement>('#battle-b');
  const fill = (sel: HTMLSelectElement) => {
    sel.replaceChildren();
    const groups: Array<[string, CharacterDef[]]> = [
      ...UNIVERSES.filter((u) => u.id !== 'custom').map((u) => [u.name, charactersByUniverse(u.id, state.customs)] as [string, CharacterDef[]]),
      ['Custom', state.customs] as [string, CharacterDef[]],
    ];
    for (const [label, list] of groups) {
      if (!list.length) continue;
      const og = document.createElement('optgroup');
      og.label = label;
      for (const c of list) og.append(new Option(c.name, c.id));
      sel.append(og);
    }
  };
  fill(selA);
  fill(selB);
  selA.value = state.characterId;
  const bDef = engine.getCharacter('B');
  selB.value = bDef?.id ?? state.battleB;
}

function renderBattlePresets(): void {
  const wrap = q('#battle-presets');
  wrap.replaceChildren();
  for (const [a, b, label] of BATTLE_PRESETS) {
    const chip = make('button', 'pchip', label);
    chip.addEventListener('click', () => applyBattlePreset(a, b, chip));
    wrap.append(chip);
  }
}

function applyBattlePreset(aId: string, bId: string, chip?: HTMLElement): void {
  if (chip && chip.parentElement) chip.parentElement.querySelectorAll('.pchip').forEach((c) => c.classList.remove('active'));
  chip?.classList.add('active');
  equipCharacter(findCharacter(aId), { transform: true });
  setFighterB(bId, true);
  engine.resetBattleScores();
  state.scoreA = 0;
  if (clashTimer) window.clearTimeout(clashTimer);
  clashTimer = window.setTimeout(() => {
    clashTimer = 0;
    if (state.mode === 'battle') engine.triggerClashNow();
  }, 1900);
}

/* ───────────────────────────── Practice lab ───────────────────────────── */

function setupDrill(def: CharacterDef): void {
  drill.index = 0;
  drill.cleared = [false, false, false];
  drill.done = 0;
  drill.completedAll = false;
  if (drill.advanceTimer) window.clearTimeout(drill.advanceTimer);
  drill.advanceTimer = 0;
  updateDrillStatic(def);
}

function updateDrillStatic(def: CharacterDef): void {
  const ab = def.abilities[drill.index];
  if (!ab) return;
  q('#drill-title').textContent = `Drill ${drill.index + 1} of ${Math.min(3, def.abilities.length)} · ${ab.name}`;
  q('#drill-gesture').textContent = ab.gesture.label;
  q('#drill-desc').textContent = `${ab.description} ${ab.holdToCast ? 'Hold the gesture to charge, then release to fire.' : 'Hold the gesture briefly to cast.'}`;
  q('#drill-score').textContent = `${drill.done} / ${Math.min(3, def.abilities.length)} cleared`;
  q<HTMLElement>('#drill-fill').style.width = drill.cleared[drill.index] ? '100%' : '0%';
  q('#drill-status').textContent = drill.cleared[drill.index] ? '✓ Cleared!' : 'Show the gesture to the camera';
}

function nextDrill(): void {
  const def = engine.getCharacter('A');
  if (!def) return;
  const n = Math.min(3, def.abilities.length);
  if (!n) return;
  if (drill.advanceTimer) window.clearTimeout(drill.advanceTimer);
  drill.advanceTimer = 0;
  // Prefer the next uncleared ability, wrapping around.
  for (let step = 1; step <= n; step++) {
    const idx = (drill.index + step) % n;
    if (!drill.cleared[idx]) {
      drill.index = idx;
      updateDrillStatic(def);
      return;
    }
  }
  drill.index = (drill.index + 1) % n;
  updateDrillStatic(def);
}

function markDrill(info: AbilityEventInfo): void {
  if (state.mode !== 'practice') return;
  if (info.fighter !== 'A' || info.phase !== 'cast' || info.source !== 'gesture') return;
  if (info.index !== drill.index || drill.cleared[drill.index]) return;
  const def = engine.getCharacter('A');
  if (!def) return;
  drill.cleared[drill.index] = true;
  drill.done = drill.cleared.filter(Boolean).length;
  const n = Math.min(3, def.abilities.length);
  drill.completedAll = drill.done >= n;
  noteEvent(`✓ ${info.name} cast by gesture — drill cleared`);
  if (drill.advanceTimer) window.clearTimeout(drill.advanceTimer);
  drill.advanceTimer = window.setTimeout(() => {
    drill.advanceTimer = 0;
    if (state.mode !== 'practice') return;
    const cur = engine.getCharacter('A');
    if (!cur) return;
    if (!drill.completedAll) nextDrill();
    else updateDrillStatic(cur);
  }, 1700);
  updateDrillStatic(def);
  if (drill.completedAll) {
    q('#drill-status').textContent = '★ ALL GESTURES CLEARED — free practice';
  } else {
    q('#drill-status').textContent = '✓ Cleared! Loading next drill…';
  }
}

/* ───────────────────────────── Engine callbacks ───────────────────────────── */

function onStatus(status: TrackerStatus): void {
  trackerStatus = status;
  const map: Array<[keyof Pick<TrackerStatus, 'face' | 'hands' | 'pose' | 'segmentation'>, string]> = [
    ['face', '#trk-face'],
    ['hands', '#trk-hands'],
    ['pose', '#trk-pose'],
    ['segmentation', '#trk-seg'],
  ];
  for (const [key, sel] of map) {
    const el = q(sel);
    el.classList.remove('ready', 'loading', 'error');
    const s = status[key];
    if (s === 'ready') el.classList.add('ready');
    else if (s === 'loading') el.classList.add('loading');
    else if (s === 'error') el.classList.add('error');
  }
  const del = q('#trk-delegate');
  del.classList.remove('ready', 'loading', 'error');
  const label = del.querySelector('span');
  if (status.delegate === 'unknown') {
    del.classList.add('loading');
    if (label) label.textContent = 'LOADING…';
  } else {
    del.classList.add('ready');
    if (label) label.textContent = `MEDIAPIPE ${status.delegate}`;
  }
  if (status.face === 'error' && status.hands === 'error' && !engine.getTrackingFrame()) {
    noteEvent('Tracking models failed to load — overlays fall back to fixed anchors');
  }
}

function onStats(st: EngineStats): void {
  stats = st;
  q('#chip-fps').querySelector('b')!.textContent = st.fps.toFixed(0);
  q('#chip-quality').querySelector('b')!.textContent = QUALITY_LABEL[st.quality] ?? st.quality.toUpperCase();
  q('#chip-res').querySelector('b')!.textContent = `${st.width}×${st.height}`;
}

function onQuality(_q: ResolvedQuality): void {
  // Resolved quality is reflected through onStats; nothing extra to do.
}

function onBanner(banner: Banner | null): void {
  const el = q('#ov-banner');
  if (!banner || banner.kind === 'transform') {
    el.classList.remove('on');
    return;
  }
  logActivity('banner', { bannerKind: banner.kind, title: banner.title, subtitle: banner.subtitle });
  el.style.setProperty('--banner-color', banner.color);
  q('#banner-kicker').textContent = banner.kind === 'domain' ? 'DOMAIN EXPANSION' : banner.kind === 'clash' ? 'CINEMATIC CLASH' : 'SYSTEM';
  q('#banner-title').textContent = banner.title;
  q('#banner-sub').textContent = banner.subtitle;
  el.classList.remove('on');
  // Force a reflow so the entrance transition replays for back-to-back banners.
  void el.offsetWidth;
  el.classList.add('on');
  noteEvent(`${banner.title}${banner.subtitle ? ' — ' + banner.subtitle : ''}`);
}

let lastBannerId = 0;
function onTransform(info: TransformInfo | null): void {
  if (info && info.active) lastBannerId = 0;
  updateTransformOverlay(info);
}

function onError(message: string): void {
  state.errors.push(message);
  if (state.errors.length > 8) state.errors.shift();
  logActivity('error', { message });
  noteEvent(message);
  const now = performance.now();
  if (now - lastErrorToastAt > 12000) {
    lastErrorToastAt = now;
    toast(message.length > 140 ? message.slice(0, 137) + '…' : message);
  }
}

function onAbility(info: AbilityEventInfo): void {
  logActivity('ability', {
    fighter: info.fighter,
    index: info.index,
    name: info.name,
    phase: info.phase,
    source: info.source,
    power: Math.round(info.power * 100) / 100,
  });
  if (info.fighter !== 'A') return;
  if (info.phase === 'cast') {
    pulseWheel(info.index);
    if (state.mode === 'battle') state.scoreA++;
    markDrill(info);
    noteEvent(`${info.name} · ${info.source === 'gesture' ? 'gesture cast' : 'manual cast'} · power ${Math.round(info.power * 100)}%`);
  } else if (info.phase === 'charge') {
    noteEvent(`${info.name} charging — release the gesture to fire`);
  } else if (info.phase === 'blocked') {
    toast(`${info.name} is recharging — ${(info.cooldownMs / 1000).toFixed(1)}s left`);
  }
}

function pulseWheel(index: number): void {
  const card = wheelCards[index]?.root;
  if (!card) return;
  card.classList.remove('fired');
  void card.offsetWidth;
  card.classList.add('fired');
  window.setTimeout(() => card.classList.remove('fired'), 520);
}

/* ───────────────────────────── Live UI loop ───────────────────────────── */

function updateTransformOverlay(info: TransformInfo | null): void {
  const el = q('#ov-transform');
  if (!info || !info.active) {
    el.classList.remove('on');
    return;
  }
  const nameEl = q('#tf-name');
  const tagEl = q('#tf-tagline');
  if (nameEl.textContent !== info.name) nameEl.textContent = info.name;
  if (tagEl.textContent !== info.tagline) tagEl.textContent = info.tagline;
  q('#tf-fill').style.width = `${Math.round(info.progress * 100)}%`;
  el.classList.add('on');
}

function liveTick(): void {
  if (!engine) return;
  const now = performance.now();
  const def = engine.getCharacter('A');

  // 1) Ability wheel
  const wheel = engine.getWheelState('A');
  wheel.abilities.forEach((a, i) => {
    const c = wheelCards[i];
    if (!c) return;
    c.root.classList.toggle('cool', a.cooldown > 0 && a.phase === 'idle');
    c.root.classList.toggle('charging', a.phase === 'charge');
    c.root.classList.toggle('active', a.phase === 'active');
    if (a.phase === 'charge' || a.phase === 'active') {
      c.bar.style.width = `${Math.round(a.progress * 100)}%`;
    } else {
      c.bar.style.width = '0%';
    }
    const cdFrac = a.phase === 'idle' && a.cooldown > 0 ? Math.min(1, a.cooldown / 5000) : 0;
    c.cd.style.setProperty('--cd', `${Math.round(cdFrac * 100)}%`);
    c.key.textContent = a.phase === 'idle' && a.cooldown > 0 ? `${(a.cooldown / 1000).toFixed(1)}s` : String(i + 1);
    c.root.title = a.phase === 'idle' && a.cooldown > 0 ? `${def?.abilities[i]?.name ?? ''} — recharging ${(a.cooldown / 1000).toFixed(1)}s` : `${def?.abilities[i]?.name ?? ''}`;
  });

  // 2) Gesture readout
  const frame = engine.getTrackingFrame();
  const hands = frame?.hands ?? [];
  const top = hands[0];
  const sign = top && top.sign !== 'none' ? top.sign : null;
  const signEl = q('#gesture-sign');
  signEl.textContent = sign ? sign.replace(/_/g, ' ') : hands.length ? 'no match' : '—';
  signEl.style.color = sign ? 'var(--accent-2)' : 'var(--dim)';
  const infoParts: string[] = [];
  if (hands.length) {
    infoParts.push(`${hands.length} hand${hands.length > 1 ? 's' : ''}`);
    if (top?.raised) infoParts.push('raised');
    if (top?.nearFace) infoParts.push('near face');
  } else if (frame && !frame.raw.face && !frame.raw.pose) {
    infoParts.push('show a hand to the camera');
  } else {
    infoParts.push('no hand detected');
  }
  q('#gesture-info').textContent = infoParts.join(' · ');
  codexEls.forEach((el, s) => el.classList.toggle('on', s === sign));

  // 3) Tracker chips activity
  const active = (sel: string, on: boolean) => q(sel).classList.toggle('active', on);
  active('#trk-face', Boolean(frame?.raw.face));
  active('#trk-hands', Boolean(frame && frame.raw.hands > 0));
  active('#trk-pose', Boolean(frame?.raw.pose));
  active('#trk-seg', Boolean(frame?.raw.segmentation));

  // 4) Transform overlay
  updateTransformOverlay(engine.getTransformInfo());

  // 5) Battle HUD
  if (state.mode === 'battle') {
    q('#score-a').textContent = String(state.scoreA);
    q('#score-b').textContent = String(engine.getBattleScore().b);
    const clash = engine.getClashInfo();
    const timer = q('#clash-timer');
    if (clash.active) timer.textContent = '⚡ CLASH!!';
    else {
      const next = engine.getNextClashAt();
      timer.textContent = next ? `CLASH IN ${Math.max(0, (next - now) / 1000).toFixed(1)}s` : 'CLASH READY';
    }
  }

  // 6) Practice lab
  if (state.mode === 'practice' && def) {
    const ab = def.abilities[drill.index];
    const fill = q<HTMLElement>('#drill-fill');
    const status = q('#drill-status');
    if (ab && !drill.cleared[drill.index] && !drill.completedAll) {
      const ws = wheel.abilities[drill.index];
      const matched = frame ? matchGestureSpec(ab.gesture, { hands: frame.hands, face: frame.face, pose: frame.pose }).matched : false;
      let pct = 0;
      if (ws?.phase === 'charge') {
        pct = Math.max(12, Math.round(ws.progress * 100));
        status.textContent = '⚡ Charging — drop the gesture to fire!';
      } else if (ws?.phase === 'active') {
        pct = 100;
        status.textContent = '✓ Cast! Great form.';
      } else if (matched) {
        pct = 8;
        status.textContent = ab.holdToCast ? 'Gesture locked — keep holding to charge' : 'Gesture locked — hold steady…';
      } else if (ws && ws.cooldown > 0) {
        status.textContent = `Recharging (${(ws.cooldown / 1000).toFixed(1)}s) — get ready…`;
      } else if (hands.length) {
        status.textContent = `Detected "${top && top.sign !== 'none' ? top.sign.replace(/_/g, ' ') : 'unknown'}" — adjust to "${ab.gesture.label}"`;
      } else {
        status.textContent = 'Show the gesture to the camera';
      }
      fill.style.width = `${pct}%`;
    } else if (drill.completedAll) {
      fill.style.width = '100%';
      status.textContent = '★ ALL GESTURES CLEARED — free practice';
    } else if (drill.cleared[drill.index]) {
      fill.style.width = '100%';
    }
  }

  // 7) Ticker: recent event first, otherwise live stats
  if (lastEventText && now - lastEventAt < 3600) {
    q('#stage-ticker').textContent = lastEventText;
  } else if (stats) {
    const qLabel = QUALITY_LABEL[stats.quality] ?? stats.quality;
    q('#stage-ticker').textContent = `${stats.fps.toFixed(1)} fps · render ${stats.renderMs.toFixed(1)}ms · track ${stats.trackingMs.toFixed(1)}ms · ${qLabel} ${stats.width}×${stats.height} · frames ${stats.frames}`;
  }
}

/* ───────────────────────────── Mode switching ───────────────────────────── */

function setMode(next: Mode): void {
  const prev = state.mode;
  if (prev === next) {
    if (next === 'forge' && !forge.getPreview()) forge.open(null);
    return;
  }
  if (prev === 'forge' && next !== 'forge') {
    // Leaving the forge discards unsaved preview and restores the equipped legend.
    const def = findCharacter(state.characterId);
    engine.setCharacter(def, { transform: false });
    applyAccent(def);
    updateHero(def);
    updateHud(def);
    renderGallery();
    renderWheel();
    renderGesturesPane();
  }
  if (prev === 'battle' && next !== 'battle') leaveBattle();
  state.mode = next;
  logActivity('mode', { mode: next });
  q('#main').className = `main mode-${next}`;
  q('#mode-tabs').querySelectorAll<HTMLButtonElement>('.mode-tab').forEach((b) => b.classList.toggle('active', b.dataset.mode === next));

  if (next === 'battle') void enterBattle();
  if (next === 'forge' && !forge.getPreview()) forge.open(null);
  if (next === 'practice') setupDrill(findCharacter(state.characterId));
  if (next === 'studio') {
    renderWheel();
  }
  renderBattleSelects();
  liveTick();
}

/* ───────────────────────────── Static UI wiring ───────────────────────────── */

function switchRightTab(tab: string): void {
  q('#right-tabs').querySelectorAll<HTMLButtonElement>('.rtab').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
  document.querySelectorAll<HTMLElement>('.rpane').forEach((p) => p.classList.toggle('active', p.id === `pane-${tab}`));
}

function toggleBypass(): void {
  state.bypass = engine.toggleBypass();
  updateBypassButton();
  toast(state.bypass ? 'Bypassed — showing your original camera.' : 'Transformed feed restored.');
}

function updateBypassButton(): void {
  const btn = q('#btn-bypass');
  btn.classList.toggle('on', state.bypass);
  q('#btn-bypass-label').textContent = state.bypass ? 'ORIGINAL CAM' : 'TRANSFORMED';
}

function wireStaticUi(): void {
  q('#mode-tabs').addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('.mode-tab');
    if (btn?.dataset.mode) setMode(btn.dataset.mode as Mode);
  });
  q('#right-tabs').addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('.rtab');
    if (btn?.dataset.tab) switchRightTab(btn.dataset.tab);
  });
  q('#btn-bypass').addEventListener('click', toggleBypass);
  q('#btn-meet-live').addEventListener('click', () => setMeetEnabled(!state.meetEnabled));
  q<HTMLInputElement>('#gallery-search').addEventListener('input', (e) => {
    state.search = (e.target as HTMLInputElement).value;
    renderGallery();
  });

  // Battle controls
  q<HTMLSelectElement>('#battle-a').addEventListener('change', (e) => {
    equipCharacter(findCharacter((e.target as HTMLSelectElement).value), { transform: true });
  });
  q<HTMLSelectElement>('#battle-b').addEventListener('change', (e) => {
    setFighterB((e.target as HTMLSelectElement).value, true);
  });
  q('#btn-swap').addEventListener('click', () => {
    const a = state.characterId;
    const b = engine.getCharacter('B')?.id ?? state.battleB;
    equipCharacter(findCharacter(b), { transform: true });
    setFighterB(a, true);
    engine.resetBattleScores();
    state.scoreA = 0;
    toast('Fighters swapped.');
  });
  q('#btn-cam-b').addEventListener('click', () => void toggleSecondCamera());
  q('#btn-clash').addEventListener('click', () => {
    engine.triggerClashNow();
    noteEvent('Clash triggered!');
  });
  q('#btn-next-drill').addEventListener('click', nextDrill);

  window.addEventListener('keydown', (e) => {
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === '1' || e.key === '2' || e.key === '3') {
      castAbility(Number(e.key) - 1);
    } else if (e.key === 'b' || e.key === 'B') {
      toggleBypass();
    } else if (e.key === 't' || e.key === 'T') {
      replayTransform();
    } else if (e.key === 'm' || e.key === 'M') {
      setMeetEnabled(!state.meetEnabled);
    }
  });
}

/* ───────────────────────────── Forge integration ───────────────────────────── */

function makeForgeContext(): ForgeContext {
  return {
    getCustoms: () => state.customs,
    saveCustom: async (def) => {
      const idx = state.customs.findIndex((c) => c.id === def.id);
      if (idx >= 0) state.customs[idx] = def;
      else state.customs.push(def);
      await storageSet(STORAGE_KEYS.customCharacters, state.customs);
      renderRail();
      renderGallery();
      renderBattleSelects();
    },
    deleteCustom: async (id) => {
      const removed = state.customs.find((c) => c.id === id);
      state.customs = state.customs.filter((c) => c.id !== id);
      await storageSet(STORAGE_KEYS.customCharacters, state.customs);
      if (state.characterId === id) {
        state.characterId = 'iron-man';
        if (state.mode !== 'forge') equipCharacter(findCharacter('iron-man'), { transform: false });
      }
      if (state.battleB === id) state.battleB = 'doctor-doom';
      if (removed && state.meetEnabled) void syncMeetConfig(false);
      renderRail();
      renderGallery();
      renderBattleSelects();
      toast(`Deleted "${removed?.name ?? 'legend'}".`);
    },
    equip: (def, opts) => {
      equipCharacter(def, { transform: Boolean(opts?.transform) });
    },
    testTransform: (def) => {
      engine.sound.unlock();
      engine.setCharacter(def, { transform: true });
    },
    toast,
    onPreview: (def) => {
      engine.setCharacter(def, { transform: false });
    },
  };
}

/* ───────────────────────────── Boot ───────────────────────────── */

async function boot(): Promise<void> {
  const [savedSettings, savedCustoms, selectedId, meetRaw] = await Promise.all([
    storageGet<Partial<EngineSettings>>(STORAGE_KEYS.settings, {}),
    storageGet<CharacterDef[]>(STORAGE_KEYS.customCharacters, []),
    storageGet<string>(STORAGE_KEYS.selectedCharacter, 'iron-man'),
    storageGet<MeetConfig | null>(STORAGE_KEYS.meetConfig, null),
  ]);
  state.settings = { ...DEFAULT_SETTINGS, ...(savedSettings ?? {}) };
  state.customs = Array.isArray(savedCustoms)
    ? savedCustoms.filter((c): c is CharacterDef => Boolean(c) && typeof c === 'object' && c.universe === 'custom' && Array.isArray(c.abilities))
    : [];
  state.characterId = typeof selectedId === 'string' && selectedId ? selectedId : 'iron-man';
  state.meetEnabled = Boolean(meetRaw?.enabled);
  state.meetConfig = meetRaw ?? null;
  demo = new DemoFeed(1280, 720);

  engine = new MultiverseEngine(q<HTMLCanvasElement>('#stage'), {
    onStatus,
    onStats,
    onAbility,
    onBanner,
    onTransform,
    onError,
    onQuality,
  });
  engine.updateSettings(state.settings);
  q('#stage-wrap').classList.toggle('no-hud', !state.settings.showHud);

  forge = new ForgeController(q('#forge-panel'), q('#forge-side'), makeForgeContext());

  wireStaticUi();
  buildFxPane();
  renderRail();
  renderBattlePresets();
  renderMeetPane();
  updateMeetTopButton();
  updateBypassButton();

  // Debug / verification hook (also used by scripts/verify-extension.mjs).
  (window as unknown as { __mvx?: Record<string, unknown> }).__mvx = {
    engine,
    state,
    forge,
    findCharacter,
    equipCharacter,
    castAbility,
    replayTransform,
    toggleBypass,
    activity,
    logActivity,
    setMode,
    setMeetEnabled,
    startDemoFeed,
    startCamera,
    setFighterB,
    triggerClash: () => engine.triggerClashNow(),
    applyBattlePreset,
    toast,
    nextDrill,
  };

  const initial = findCharacter(state.characterId);
  equipCharacter(initial, { transform: false });
  await engine.start();
  await startCamera();
  // Opening cinematic for the equipped legend.
  window.setTimeout(() => engine.reTransform(), 550);
  window.setInterval(liveTick, 100);

  // React to Meet bridge changes coming from the popup or another studio tab.
  storageOnChanged((changes) => {
    const ch = changes[STORAGE_KEYS.meetConfig];
    if (!ch) return;
    const next = ch.newValue as MeetConfig | undefined;
    const nextEnabled = Boolean(next?.enabled);
    if (nextEnabled !== state.meetEnabled) {
      state.meetEnabled = nextEnabled;
      state.meetConfig = next ?? null;
      updateMeetTopButton();
      renderMeetPane();
    }
  });
}

void boot().catch((err) => {
  // If boot fails before the engine exists we can only surface the error on the page.
  const ticker = document.getElementById('stage-ticker');
  if (ticker) ticker.textContent = `Boot error: ${String(err)}`;
  console.error('[MULTIVERSE X] boot failed', err);
});
