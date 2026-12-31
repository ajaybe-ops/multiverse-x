/* MULTIVERSE X runtime engine.
 * Owns camera slots, MediaPipe tracking cadence, the WebGL compositor + overlay scenes,
 * gesture driven abilities, transformation cinematics, battle mode and adaptive quality.
 */
import * as THREE from 'three';
import type {
  AbilityDef,
  AbilityRuntimeState,
  AbilityWheelState,
  CharacterDef,
  DomainStyle,
  EngineSettings,
  EngineStats,
  MeetConfig,
  QualityPreset,
  TrackerStatus,
  TrackingFrame,
  TransformationDef,
} from './types';
import { DEFAULT_SETTINGS } from './types';
import { BaseCompositor, BG_INDEX, type BaseRenderState } from './compositor';
import { FxScene, type SceneMods } from './fx-scene';
import { GestureController } from './gestures';
import { TrackingService } from './tracking';
import { SoundEngine } from './audio';
import { hexToRgb } from './fx-utils';

export type FighterId = 'A' | 'B';
export type ResolvedQuality = 'performance' | 'balanced' | 'cinematic';

export interface Banner {
  id: number;
  kind: 'transform' | 'domain' | 'clash' | 'info';
  title: string;
  subtitle: string;
  color: string;
  until: number;
}

export interface AbilityEventInfo {
  fighter: FighterId;
  index: number;
  id: string;
  name: string;
  phase: 'charge' | 'cast' | 'release' | 'end' | 'blocked';
  power: number;
  cooldownMs: number;
  source: 'gesture' | 'manual' | 'clash' | 'auto';
}

export interface TransformInfo {
  name: string;
  tagline: string;
  active: boolean;
  progress: number;
  durationMs: number;
}

export interface ClashInfo {
  active: boolean;
  title: string;
  until: number;
}

export interface EngineCallbacks {
  onStatus?: (status: TrackerStatus) => void;
  onStats?: (stats: EngineStats) => void;
  onAbility?: (info: AbilityEventInfo) => void;
  onBanner?: (banner: Banner | null) => void;
  onTransform?: (info: TransformInfo | null) => void;
  onError?: (message: string) => void;
  onQuality?: (quality: ResolvedQuality) => void;
}

interface SourceSlot {
  kind: 'none' | 'camera' | 'external';
  video: HTMLVideoElement | null;
  videoTexture: THREE.VideoTexture | null;
  external: HTMLCanvasElement | null;
  externalTexture: THREE.CanvasTexture | null;
  aspect: number;
  stream: MediaStream | null;
}

interface AbilityRuntime {
  index: number;
  phase: 'idle' | 'charge' | 'active';
  chargeStart: number;
  startedAt: number;
  activeUntil: number;
  cooldownUntil: number;
  power: number;
  ability?: AbilityDef;
  lastSource?: 'gesture' | 'manual' | 'clash' | 'auto';
}

interface Fighter {
  id: FighterId;
  scene: FxScene;
  slot: SourceSlot;
  def: CharacterDef | null;
  runtimes: AbilityRuntime[];
  transformStart: number;
  transformDuration: number;
  transformDef: TransformationDef | null;
  flash: number;
  flashColor: [number, number, number];
  autoAt: number;
  autoCycle: number;
  activeIndex: number;
  score: number;
}

const QUALITY_HEIGHT: Record<ResolvedQuality, number> = {
  performance: 480,
  balanced: 540,
  cinematic: 720,
};

const PAN: Record<FighterId, number> = { A: -0.65, B: 0.65 };

function clamp(v: number, a: number, b: number): number {
  return Math.max(a, Math.min(b, v));
}

function smooth(t: number): number {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
}

function emptySlot(): SourceSlot {
  return { kind: 'none', video: null, videoTexture: null, external: null, externalTexture: null, aspect: 16 / 9, stream: null };
}

function makeRuntimes(def: CharacterDef | null): AbilityRuntime[] {
  const n = def?.abilities.length ?? 0;
  const arr: AbilityRuntime[] = [];
  for (let i = 0; i < n; i++) {
    arr.push({ index: i, phase: 'idle', chargeStart: 0, startedAt: 0, activeUntil: 0, cooldownUntil: 0, power: 0 });
  }
  return arr;
}

/** Pick the domain look (shader) for an ability. */
export function domainStyleFor(def: CharacterDef | null, ability: AbilityDef | null): DomainStyle {
  const s = `${ability?.style ?? ''} ${ability?.id ?? ''} ${ability?.name ?? ''}`.toLowerCase();
  if (s.includes('hollow') || s.includes('void') || s.includes('infinity') || s.includes('unlimited')) return 'void';
  if (s.includes('shrine') || s.includes('malevolent') || s.includes('cleave') || s.includes('dismantle')) return 'shrine';
  if (s.includes('detective') || s.includes('enforcer')) return 'detective';
  if (s.includes('acid') || s.includes('chaos') || s.includes('carnival') || s.includes('warp')) return 'chaos';
  if (s.includes('flame') || s.includes('fire') || s.includes('entei') || s.includes('inferno')) return 'inferno';
  if (s.includes('purgatory') || s.includes('holy') || s.includes('heaven')) return 'purgatory';
  if (s.includes('susanoo') || s.includes('cosmic') || s.includes('star') || s.includes('rinnegan')) return 'cosmic';
  const bg = def?.art.background;
  if (bg === 'void') return 'void';
  if (bg === 'cosmic') return 'cosmic';
  if (bg === 'inferno') return 'inferno';
  if (bg === 'detective') return 'detective';
  if (bg === 'storm') return 'purgatory';
  if (def?.art.grade === 'cursed') return 'shrine';
  return 'cosmic';
}

export class MultiverseEngine {
  readonly canvas: HTMLCanvasElement;
  readonly sound = new SoundEngine();
  readonly gestures = new GestureController();
  settings: EngineSettings = { ...DEFAULT_SETTINGS };
  stats: EngineStats = {
    fps: 0,
    processMs: 0,
    trackingMs: 0,
    renderMs: 0,
    width: 0,
    height: 0,
    quality: 'balanced',
    frames: 0,
    dropped: 0,
  };

  private callbacks: EngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private compositor: BaseCompositor;
  private tracker: TrackingService | null = null;
  private trackerInitStarted = false;
  private trackerErrorsReported = new Set<string>();
  private raf = 0;
  private running = false;
  private lastTick = 0;
  private startTime = 0;
  private A: Fighter;
  private B: Fighter;
  private clashScene: FxScene;
  private battle = false;
  private bypass = false;
  private quality: ResolvedQuality = 'balanced';
  private autoLevel = 1;
  private heavyTracking = false;
  private downgradeStreak = 0;
  private upgradeStreak = 0;
  private heavyStreak = 0;
  private lightStreak = 0;
  private qualityHoldUntil = 0;
  private resizeNeeded = true;
  private desiredAspect = 16 / 9;
  private lastWidth = 0;
  private lastHeight = 0;

  private lastFrame: TrackingFrame | null = null;
  private maskReady = false;
  private detectCount = 0;
  private hasMaskData = false;

  private fpsFrames = 0;
  private fpsAccumMs = 0;
  private lastRawDtMs = 16.7;
  private lastDetectAt = 0;
  private heavyPass = 0;
  private trackAccumMs = 0;
  private processAccumMs = 0;
  private renderAccumMs = 0;
  private sampleCount = 0;

  private banner: Banner | null = null;
  private bannerSeq = 0;
  private lastTransformInfo: TransformInfo | null = null;
  private lastEvent = '';
  private clashAt = 0;
  private clashTitle = '';
  private clashUntil = 0;
  private lastNow = 0;
  private lastAbilityCheck = 0;

  constructor(canvas: HTMLCanvasElement, callbacks: EngineCallbacks = {}) {
    this.canvas = canvas;
    this.callbacks = callbacks;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(1);
    this.renderer.autoClear = false;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setClearColor(0x05060a, 1);
    this.compositor = new BaseCompositor();

    const mkFighter = (id: FighterId, particles: number): Fighter => ({
      id,
      scene: new FxScene(particles),
      slot: emptySlot(),
      def: null,
      runtimes: [],
      transformStart: 0,
      transformDuration: 0,
      transformDef: null,
      flash: 0,
      flashColor: [1, 1, 1],
      autoAt: 0,
      autoCycle: 0,
      activeIndex: -1,
      score: 0,
    });
    this.A = mkFighter('A', 520);
    this.B = mkFighter('B', 360);
    this.clashScene = new FxScene(300);
    this.gestures.setAbilities([]);
  }

  /* ───────────────────────────── Lifecycle ───────────────────────────── */

  updateSettings(next: Partial<EngineSettings>): void {
    const prevQ = this.settings.quality;
    this.settings = { ...this.settings, ...next };
    this.sound.setEnabled(this.settings.soundEnabled);
    this.sound.setVolumes(this.settings.volume, this.settings.sfxVolume);
    if (prevQ !== this.settings.quality) {
      this.autoLevel = 1;
      this.heavyTracking = false;
      this.downgradeStreak = 0;
      this.upgradeStreak = 0;
      this.resolveQuality(true);
    }
    if (!this.settings.segmentationEnabled) {
      // keep last mask texture; engine stops refreshing it and the compositor ignores it
      this.compositor.useMask(false);
    }
  }

  async start(): Promise<void> {
    if (this.running) return;
    this.running = true;
    this.startTime = performance.now();
    this.lastTick = this.startTime;
    this.resolveQuality(true);
    this.resizeIfNeeded();
    this.ensureTracking();
    this.raf = requestAnimationFrame(this.frame);
  }

  /** Start without an internal rAF loop: the caller drives frames via renderOnce(). */
  startManual(): void {
    if (this.running) return;
    this.running = true;
    this.startTime = performance.now();
    this.lastTick = this.startTime;
    this.resolveQuality(true);
    this.resizeIfNeeded();
    this.ensureTracking();
  }

  /** Process exactly one frame synchronously (used by the Meet camera iframe). */
  renderOnce(now: number = performance.now()): void {
    if (!this.running) return;
    const rawDt = now - (this.lastTick || now - 16.7);
    const dtMs = clamp(rawDt, 1, 120);
    this.lastTick = now;
    this.lastRawDtMs = Math.max(0.1, rawDt);
    this.stats.frames++;
    try {
      this.process(now, dtMs);
    } catch (err) {
      this.callbacks.onError?.(`Frame error: ${String(err)}`);
    }
  }

  stop(): void {
    this.running = false;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  async dispose(): Promise<void> {
    this.stop();
    this.detachCamera('A');
    this.detachCamera('B');
    this.tracker?.close();
    this.tracker = null;
    this.A.scene.dispose();
    this.B.scene.dispose();
    this.clashScene.dispose();
    this.compositor.dispose();
    this.renderer.dispose();
    this.sound.close();
  }

  private ensureTracking(): void {
    if (this.trackerInitStarted) return;
    this.trackerInitStarted = true;
    // Backend selection: `?mp=cpu` / `?mp=gpu` force a delegate. Automated browsers
    // (navigator.webdriver) default to CPU because the GPU delegate's first-call warm-up
    // can stall for tens of seconds in headless ANGLE/D3D environments.
    let preferGpu = true;
    if (typeof location !== 'undefined') {
      if (location.search.includes('mp=cpu')) preferGpu = false;
      else if (location.search.includes('mp=gpu')) preferGpu = true;
      else if (typeof navigator !== 'undefined' && navigator.webdriver) preferGpu = false;
    }
    const tracker = new TrackingService({
      preferGpu,
      onStatus: (status) => {
        this.callbacks.onStatus?.(status);
        for (const err of status.errors) {
          if (!this.trackerErrorsReported.has(err)) {
            this.trackerErrorsReported.add(err);
            this.callbacks.onError?.(err);
          }
        }
      },
    });
    this.tracker = tracker;
    tracker
      .init()
      .then(() => {
        if (this.tracker === tracker) this.callbacks.onStatus?.({ ...tracker.status });
      })
      .catch((err) => {
        this.callbacks.onError?.(`Tracker init failed: ${String(err)}`);
      });
  }

  /* ───────────────────────────── Camera / frame sources ───────────────────────────── */

  private ensureVideo(slot: SourceSlot): HTMLVideoElement {
    if (!slot.video) {
      const v = document.createElement('video');
      v.muted = true;
      v.playsInline = true;
      v.autoplay = true;
      v.setAttribute('playsinline', '');
      slot.video = v;
    }
    return slot.video;
  }

  async attachCamera(stream: MediaStream | null, which: FighterId = 'A'): Promise<void> {
    const f = which === 'A' ? this.A : this.B;
    const slot = f.slot;
    if (!stream) {
      this.detachCamera(which);
      return;
    }
    // Stop previous internal stream, if any.
    if (slot.stream && slot.stream !== stream) {
      for (const t of slot.stream.getTracks()) t.stop();
    }
    slot.external = null;
    slot.externalTexture?.dispose();
    slot.externalTexture = null;
    slot.videoTexture?.dispose();
    slot.videoTexture = null;
    slot.kind = 'camera';
    slot.stream = stream;
    const video = this.ensureVideo(slot);
    video.srcObject = stream;
    slot.videoTexture = new THREE.VideoTexture(video);
    slot.videoTexture.minFilter = THREE.LinearFilter;
    slot.videoTexture.magFilter = THREE.LinearFilter;
    slot.videoTexture.generateMipmaps = false;
    try {
      await video.play();
    } catch {
      // Autoplay can reject before a user gesture; frames start once playback begins.
    }
    if (video.videoWidth > 0 && video.videoHeight > 0) {
      slot.aspect = video.videoWidth / video.videoHeight;
    }
    this.resizeNeeded = true;
  }

  /** Feed the engine from a canvas that is updated externally (Meet camera hook iframe). */
  attachExternalCanvas(canvas: HTMLCanvasElement, aspect = 16 / 9, which: FighterId = 'A'): void {
    const f = which === 'A' ? this.A : this.B;
    const slot = f.slot;
    if (slot.stream) {
      for (const t of slot.stream.getTracks()) t.stop();
      slot.stream = null;
    }
    if (slot.video) slot.video.srcObject = null;
    slot.videoTexture?.dispose();
    slot.videoTexture = null;
    slot.external = canvas;
    slot.externalTexture?.dispose();
    slot.externalTexture = new THREE.CanvasTexture(canvas);
    slot.externalTexture.minFilter = THREE.LinearFilter;
    slot.externalTexture.magFilter = THREE.LinearFilter;
    slot.externalTexture.generateMipmaps = false;
    slot.aspect = aspect;
    slot.kind = 'external';
    this.resizeNeeded = true;
  }

  detachCamera(which: FighterId = 'A'): void {
    const f = which === 'A' ? this.A : this.B;
    const slot = f.slot;
    if (slot.stream) for (const t of slot.stream.getTracks()) t.stop();
    if (slot.video) {
      slot.video.pause();
      slot.video.srcObject = null;
    }
    slot.videoTexture?.dispose();
    slot.videoTexture = null;
    slot.externalTexture?.dispose();
    slot.externalTexture = null;
    slot.external = null;
    slot.stream = null;
    slot.kind = 'none';
    this.maskReady = false;
    this.hasMaskData = false;
    this.compositor.clearMask();
    if (which === 'A') this.lastFrame = null;
    this.resizeNeeded = true;
  }

  private slotReady(slot: SourceSlot): boolean {
    if (slot.kind === 'external') return Boolean(slot.external);
    if (slot.kind === 'camera' && slot.video) return slot.video.readyState >= 2 && slot.video.videoWidth > 0;
    return false;
  }

  private slotTexture(slot: SourceSlot): THREE.Texture | null {
    if (!this.slotReady(slot)) return null;
    if (slot.kind === 'external' && slot.externalTexture) {
      slot.externalTexture.needsUpdate = true;
      return slot.externalTexture;
    }
    if (slot.kind === 'camera' && slot.videoTexture) {
      slot.videoTexture.needsUpdate = true;
      return slot.videoTexture;
    }
    return null;
  }

  private trackingSource(): TexImageSource | null {
    if (!this.slotReady(this.A.slot)) return null;
    return this.A.slot.kind === 'external' ? this.A.slot.external : this.A.slot.video;
  }

  /* ───────────────────────────── Characters & transformation ───────────────────────────── */

  setCharacter(def: CharacterDef | null, opts: { transform?: boolean; which?: FighterId } = {}): void {
    const id = opts.which ?? 'A';
    const f = id === 'A' ? this.A : this.B;
    const now = performance.now();
    f.def = def;
    f.runtimes = makeRuntimes(def);
    f.activeIndex = -1;
    f.scene.setCharacter(def);
    if (id === 'A') {
      this.gestures.setAbilities(def?.abilities ?? []);
      this.gestures.reset();
      this.lastEvent = '';
    }
    if (def && opts.transform) {
      this.startTransform(f, def, now);
    } else {
      f.transformStart = 0;
      f.transformDuration = 0;
      f.transformDef = null;
    }
    if (id === 'A') {
      this.desiredAspect = this.slotReady(this.A.slot) ? this.A.slot.aspect : 16 / 9;
      this.resizeNeeded = true;
    }
  }

  private startTransform(f: Fighter, def: CharacterDef, now: number): void {
    const td = def.transformation;
    f.transformDef = td;
    f.transformStart = now;
    f.transformDuration = Math.max(1200, td.durationMs);
    f.flash = 1;
    const c = hexToRgb(def.colors.glow);
    f.flashColor = [Math.min(1, c[0] * 0.6 + 0.4), Math.min(1, c[1] * 0.6 + 0.4), Math.min(1, c[2] * 0.6 + 0.4)];
    this.sound.unlock();
    this.sound.playTransformation(td);
    if (f.id === 'A') this.pushBanner('transform', td.name, td.tagline, def.colors.glow, f.transformDuration - 500, now);
  }

  reTransform(): void {
    const def = this.A.def;
    if (def) this.startTransform(this.A, def, performance.now());
  }

  getTransformInfo(): TransformInfo | null {
    const f = this.A;
    const now = performance.now();
    if (!f.def || !f.transformDef) return null;
    const active = now >= f.transformStart && now < f.transformStart + f.transformDuration;
    const progress = active ? clamp((now - f.transformStart) / f.transformDuration, 0, 1) : 1;
    const info: TransformInfo = {
      name: f.transformDef.name,
      tagline: f.transformDef.tagline,
      active,
      progress: active ? progress : 0,
      durationMs: f.transformDuration,
    };
    const last = this.lastTransformInfo;
    if (last && last.active === info.active && last.name === info.name && last.tagline === info.tagline) {
      // Only call the callback on state transitions, never every frame.
      if (!active && last.active) {
        this.lastTransformInfo = info;
        this.callbacks.onTransform?.(null);
      }
      return info;
    }
    this.lastTransformInfo = info;
    this.callbacks.onTransform?.(active ? info : null);
    return info;
  }

  /* ───────────────────────────── Abilities ───────────────────────────── */

  private ensureRuntimesFor(f: Fighter): void {
    if (!f.def) return;
    if (f.runtimes.length !== f.def.abilities.length) {
      f.runtimes = makeRuntimes(f.def);
      f.activeIndex = -1;
    }
  }

  triggerAbility(index: number, fighter: FighterId = 'A', power = 1, force = false): boolean {
    const f = fighter === 'A' ? this.A : this.B;
    if (!f.def) return false;
    this.ensureRuntimesFor(f);
    const ability = f.def.abilities[index];
    if (!ability) return false;
    const now = performance.now();
    const rt = f.runtimes[index];
    if (!force && now < rt.cooldownUntil) {
      this.emitAbility(f, index, 'blocked', 0, rt.cooldownUntil - now, 'manual');
      return false;
    }
    return this.fireAbility(f, index, power, 'manual', now);
  }

  private fireAbility(f: Fighter, index: number, power: number, source: 'gesture' | 'manual' | 'clash' | 'auto', now: number): boolean {
    if (!f.def) return false;
    this.ensureRuntimesFor(f);
    const ability = f.def.abilities[index];
    if (!ability) return false;
    if (!this.sound.unlocked) this.sound.unlock();
    // One active ability at a time: end any other runtime that is still charging or active.
    for (const other of f.runtimes) {
      if (other.index !== index && (other.phase === 'active' || other.phase === 'charge')) {
        const prev = f.runtimes[other.index];
        other.phase = 'idle';
        other.activeUntil = 0;
        this.emitAbility(f, other.index, 'end', 0, 0, other.lastSource);
        void prev;
      }
    }
    const rt = f.runtimes[index];
    const p = clamp(power, 0.3, 1.5);
    rt.lastSource = source;
    rt.phase = 'active';
    rt.startedAt = now;
    rt.activeUntil = now + Math.max(200, ability.durationMs);
    rt.cooldownUntil = now + (ability.cooldownMs ?? 1200) + ability.durationMs;
    rt.power = p;
    rt.ability = ability;
    rt.chargeStart = 0;
    f.activeIndex = index;
    f.scene.triggerAbility(ability, p, this.computeMods(f, now));
    if (f.id === 'A') this.gestures.setCooldown(index, rt.cooldownUntil);
    this.sound.playAbility(ability, 'cast', p, this.battle ? PAN[f.id] : 0);
    if (source === 'clash') this.sound.impact(0.7, 0);
    else if (ability.effect === 'blast' || ability.effect === 'domain') this.sound.impact(0.45, this.battle ? PAN[f.id] : 0);
    this.lastEvent = `${f.def.name}: ${ability.name}`;
    this.emitAbility(f, index, 'cast', p, rt.cooldownUntil - now, source);
    if (ability.effect === 'domain') {
      const style = domainStyleFor(f.def, ability);
      const sub = style === 'void' ? 'DOMAIN EXPANSION' : style === 'shrine' ? 'DOMAIN EXPANSION' : style === 'detective' ? 'DETECTIVE MODE' : 'REALITY OVERRIDE';
      this.pushBanner('domain', ability.name, sub, ability.color ?? f.def.colors.glow, Math.min(ability.durationMs, 2800), now);
      f.flash = Math.max(f.flash, 0.45);
      const fc = hexToRgb(ability.color ?? f.def.colors.glow);
      f.flashColor = fc;
    } else if (ability.effect === 'blast') {
      f.flash = Math.max(f.flash, 0.16);
    }
    // Battle scoring: every cast counts for its fighter (the studio HUD reads A's live
    // count from its own event handler; getBattleScore() stays consistent for both).
    if (this.battle || f.id === 'B') f.score += 1;
    return true;
  }

  private emitAbility(
    f: Fighter,
    index: number,
    phase: AbilityEventInfo['phase'],
    power: number,
    cooldownMs: number,
    source?: AbilityEventInfo['source'],
  ): void {
    const ability = f.def?.abilities[index];
    this.callbacks.onAbility?.({
      fighter: f.id,
      index,
      id: ability?.id ?? '',
      name: ability?.name ?? '',
      phase,
      power,
      cooldownMs,
      source: source ?? f.runtimes[index]?.lastSource ?? 'manual',
    });
  }

  private handleGestureEvents(now: number): void {
    if (!this.lastFrame || !this.A.def) return;
    const events = this.gestures.update(this.lastFrame, now);
    for (const ev of events) {
      const f = this.A;
      const def = f.def;
      const ability = def?.abilities[ev.abilityIndex];
      if (!def || !ability) continue;
      this.ensureRuntimesFor(f);
      const rt = f.runtimes[ev.abilityIndex];
      if (ev.phase === 'charge') {
        // Cancel any active ability when starting a new charge.
        for (const other of f.runtimes) {
          if (other.index !== ev.abilityIndex && other.phase === 'active') {
            other.phase = 'idle';
            other.activeUntil = 0;
            this.emitAbility(f, other.index, 'end', 0, 0, other.lastSource);
          }
        }
        rt.phase = 'charge';
        rt.chargeStart = now;
        rt.power = 0;
        rt.ability = ability;
        rt.lastSource = 'gesture';
        this.lastEvent = `${def.name}: charging ${ability.name}`;
        if (!this.sound.unlocked) this.sound.unlock();
        this.sound.playAbility(ability, 'charge', 0.4, 0);
        this.emitAbility(f, ev.abilityIndex, 'charge', 0, 0, 'gesture');
      } else if (ev.phase === 'cast') {
        this.fireAbility(f, ev.abilityIndex, ev.power, 'gesture', now);
      } else if (ev.phase === 'release') {
        const power = ev.power;
        rt.phase = 'idle';
        this.emitAbility(f, ev.abilityIndex, 'release', power, rt.cooldownUntil - now, 'gesture');
        this.fireAbility(f, ev.abilityIndex, power, 'gesture', now);
      }
    }
  }

  getWheelState(fighter: FighterId = 'A'): AbilityWheelState {
    const f = fighter === 'A' ? this.A : this.B;
    const now = performance.now();
    const snaps = fighter === 'A' ? this.gestures.snapshot(now) : [];
    const abilities: AbilityRuntimeState[] = f.runtimes.map((r, i) => {
      const def = f.def?.abilities[i];
      const active = r.phase === 'active' && now < r.activeUntil;
      const charging = r.phase === 'charge';
      let progress = 0;
      if (charging) progress = clamp((now - r.chargeStart) / Math.max(1, def?.chargeMs ?? 600), 0, 1);
      else if (active) progress = clamp((now - r.startedAt) / Math.max(1, r.activeUntil - r.startedAt), 0, 1);
      return {
        index: i,
        id: def?.id ?? '',
        phase: charging ? 'charge' : active ? 'active' : 'idle',
        progress,
        active,
        cooldown: Math.max(0, r.cooldownUntil - now),
      };
    });
    void snaps;
    return { abilities, lastEvent: this.lastEvent };
  }

  /** Immediate release hook for hold abilities (used by UI "cancel charge" or test harness). */
  releaseCharge(index = -1): boolean {
    const f = this.A;
    const now = performance.now();
    const targets = index >= 0 ? [f.runtimes[index]] : f.runtimes.filter((r) => r.phase === 'charge');
    let fired = false;
    for (const rt of targets) {
      if (!rt || rt.phase !== 'charge') continue;
      const def = f.def?.abilities[rt.index];
      const power = clamp((now - rt.chargeStart) / Math.max(1, def?.chargeMs ?? 600), 0.35, 1.35);
      rt.phase = 'idle';
      fired = this.fireAbility(f, rt.index, power, 'gesture', now) || fired;
    }
    return fired;
  }

  /* ───────────────────────────── Bypass / battle / clash ───────────────────────────── */

  setBypass(on: boolean): void {
    this.bypass = on;
  }

  toggleBypass(): boolean {
    this.bypass = !this.bypass;
    return this.bypass;
  }

  isBypass(): boolean {
    return this.bypass;
  }

  setBattle(enabled: boolean): void {
    if (this.battle === enabled) return;
    this.battle = enabled;
    this.resizeNeeded = true;
    if (enabled) {
      const now = performance.now();
      this.clashAt = now + 1500;
      this.B.autoAt = now + 4200;
      this.B.autoCycle = 0;
    } else {
      this.clashAt = 0;
      this.clashTitle = '';
      this.clashUntil = 0;
      this.clashScene.clearEffects();
    }
  }

  isBattle(): boolean {
    return this.battle;
  }

  setFighterCharacter(fighter: FighterId, def: CharacterDef | null, opts: { transform?: boolean } = {}): void {
    this.setCharacter(def, { ...opts, which: fighter });
  }

  async attachSecondCamera(stream: MediaStream | null): Promise<void> {
    await this.attachCamera(stream, 'B');
  }

  triggerClashNow(): void {
    if (!this.battle) return;
    this.runClash(performance.now());
  }

  private runClash(now: number): void {
    const a = this.A.def;
    const b = this.B.def;
    if (!a || !b) return;
    const ai = a.abilities.length > 2 ? 2 : 0;
    const bi = b.abilities.length > 2 ? 2 : 0;
    this.fireAbility(this.A, ai, 1.15, 'clash', now);
    this.fireAbility(this.B, bi, 1.15, 'clash', now);
    const w = this.canvas.width || 1280;
    const h = this.canvas.height || 720;
    this.clashScene.setSize(w, h);
    this.clashScene.clearEffects();
    this.clashScene.spawnClash(w / 2, h * 0.5, a.colors.glow, b.colors.glow, 1.1);
    this.clashTitle = `${a.name}  ⚔  ${b.name}`;
    this.clashUntil = now + 2500;
    this.clashAt = now + 7000;
    this.pushBanner('clash', 'CLASH!', this.clashTitle, '#ffd66b', 2100, now);
    this.A.flash = Math.max(this.A.flash, 0.35);
    this.B.flash = Math.max(this.B.flash, 0.35);
    this.A.flashColor = hexToRgb(a.colors.glow);
    this.B.flashColor = hexToRgb(b.colors.glow);
    this.lastEvent = `CLASH: ${a.name} vs ${b.name}`;
  }

  getBattleScore(): { a: number; b: number } {
    return { a: this.A.score, b: this.B.score };
  }

  resetBattleScores(): void {
    this.A.score = 0;
    this.B.score = 0;
  }

  getClashInfo(): ClashInfo {
    return { active: performance.now() < this.clashUntil, title: this.clashTitle, until: this.clashUntil };
  }

  /** Timestamp (performance.now) of the next automatic clash while battle mode is active. */
  getNextClashAt(): number {
    return this.clashAt;
  }

  /* ───────────────────────────── Frame pipeline ───────────────────────────── */

  private frame = (): void => {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.frame);
    const now = performance.now();
    const rawDt = now - (this.lastTick || now);
    const dtMs = clamp(rawDt, 1, 120);
    this.lastTick = now;
    this.lastRawDtMs = Math.max(0.1, rawDt);
    this.stats.frames++;
    if (rawDt > (1000 / Math.max(10, this.settings.targetFps)) * 1.8) this.stats.dropped++;
    try {
      this.process(now, dtMs);
    } catch (err) {
      this.callbacks.onError?.(`Frame error: ${String(err)}`);
    }
  };

  private process(now: number, dtMs: number): void {
    this.lastNow = now;
    const frameStart = performance.now();
    this.resizeIfNeeded();

    // 1) Tracking + gestures (A only). Detection is time-gated so the render loop stays
    // smooth independently of how fast MediaPipe runs on this machine.
    if (this.settings.trackingEnabled && this.tracker?.isReady) {
      const src = this.trackingSource();
      const heavy = this.heavyTracking;
      // Normal cadence targets ~30Hz detection. Performance / heavy mode lowers it further.
      const baseInterval = this.quality === 'performance' ? 45 : this.quality === 'balanced' ? 36 : 28;
      const intervalMs = heavy ? baseInterval + 25 : baseInterval;
      if (src && now - this.lastDetectAt >= intervalMs) {
        // The very first detect after model load pays WASM/GPU warm-up (often several seconds);
        // it is excluded from the rolling tracking-time average so the readout reflects steady state.
        const coldDetect = this.lastDetectAt === 0;
        this.lastDetectAt = now;
        const t0 = performance.now();
        // In heavy mode the trackers take turns instead of all running on every pass:
        //   pass 0 → face + hands, pass 1 → pose, pass 2 → segmentation.
        // Skipped trackers keep their last known result, so overlays stay stable.
        let opts: { face: boolean; hands: boolean; pose: boolean; segmentation: boolean };
        if (!heavy) {
          opts = { face: true, hands: true, pose: true, segmentation: this.settings.segmentationEnabled };
        } else {
          const pass = this.heavyPass++ % 3;
          opts =
            pass === 0
              ? { face: true, hands: true, pose: false, segmentation: false }
              : pass === 1
                ? { face: false, hands: false, pose: true, segmentation: false }
                : { face: false, hands: false, pose: false, segmentation: this.settings.segmentationEnabled };
        }
        try {
          const frame = this.tracker.detect(src, now, opts);
          this.lastFrame = frame;
          if (frame.mask && frame.maskSize > 0 && (frame.maskUpdated || !this.hasMaskData)) {
            this.compositor.updateMask(frame.mask, frame.maskSize);
            this.hasMaskData = true;
            this.maskReady = true;
          }
        } catch (err) {
          this.callbacks.onError?.(`Detect error: ${String(err)}`);
        }
        if (!coldDetect) this.trackAccumMs += performance.now() - t0;
        this.handleGestureEvents(now);
      }
      this.detectCount++;
    } else if (!this.settings.trackingEnabled) {
      this.lastFrame = null;
    }

    // 2) Runtime timers for both fighters
    this.updateFighterTimers(this.A, now);
    if (this.battle) this.updateFighterTimers(this.B, now);

    // 3) Battle automation + clash cinematics
    if (this.battle && this.A.def && this.B.def) {
      if (this.B.autoAt && now >= this.B.autoAt) {
        this.ensureRuntimesFor(this.B);
        const n = this.B.def.abilities.length;
        if (n > 0) {
          const idx = this.B.autoCycle % n;
          this.B.autoCycle++;
          const rt = this.B.runtimes[idx];
          if (rt && now >= rt.cooldownUntil) this.fireAbility(this.B, idx, 0.95, 'auto', now);
        }
        this.B.autoAt = now + 3000 + Math.random() * 2200;
      }
      if (this.clashAt && now >= this.clashAt) {
        this.runClash(now);
      }
    }

    // 4) Banner expiry
    if (this.banner && now >= this.banner.until) {
      this.banner = null;
      this.callbacks.onBanner?.(null);
    }

    // 5) Render
    const r0 = performance.now();
    this.render(now, dtMs / 1000);
    this.renderAccumMs += performance.now() - r0;

    // 6) Stats + auto quality
    this.fpsFrames++;
    // Real wall-clock time between frames, NOT the animation delta (which is clamped to 120ms),
    // so the FPS readout stays truthful when frames run slowly.
    this.fpsAccumMs += this.lastRawDtMs;
    this.processAccumMs += performance.now() - frameStart;
    this.sampleCount++;
    if (this.fpsAccumMs >= 500) {
      const fps = (this.fpsFrames * 1000) / this.fpsAccumMs;
      const win = this.sampleCount || 1;
      this.stats.fps = Math.round(fps * 10) / 10;
      this.stats.trackingMs = Math.round((this.trackAccumMs / win) * 10) / 10;
      this.stats.renderMs = Math.round((this.renderAccumMs / win) * 10) / 10;
      this.stats.processMs = Math.round((this.processAccumMs / win) * 10) / 10;
      this.stats.quality = this.quality;
      this.stats.width = this.canvas.width;
      this.stats.height = this.canvas.height;
      this.callbacks.onStats?.({ ...this.stats });
      if (this.settings.quality === 'auto') this.adaptQuality(fps, now);
      this.fpsFrames = 0;
      this.fpsAccumMs = 0;
      this.trackAccumMs = 0;
      this.renderAccumMs = 0;
      this.processAccumMs = 0;
      this.sampleCount = 0;
    }
  }

  private updateFighterTimers(f: Fighter, now: number): void {
    this.ensureRuntimesFor(f);
    for (const rt of f.runtimes) {
      if (rt.phase === 'active' && now >= rt.activeUntil) {
        rt.phase = 'idle';
        if (f.activeIndex === rt.index) f.activeIndex = -1;
        this.emitAbility(f, rt.index, 'end', 0, 0, rt.lastSource);
      }
      if (rt.phase === 'charge' && f.id === 'B') rt.phase = 'idle';
    }
    f.flash = Math.max(0, f.flash - 0.055);
    // Hold-to-cast auto release safety (gesture controller handles maxHoldMs; this covers UI-triggered charges).
    void now;
  }

  private resolveQuality(force = false): void {
    const requested = this.settings.quality;
    let next: ResolvedQuality;
    if (requested === 'auto') next = (['performance', 'balanced', 'cinematic'] as ResolvedQuality[])[this.autoLevel];
    else next = requested;
    if (next !== this.quality || force) {
      this.quality = next;
      this.stats.quality = next;
      this.resizeNeeded = true;
      this.callbacks.onQuality?.(next);
    }
  }

  private adaptQuality(fps: number, now: number): void {
    if (now - this.startTime < 2600 || now < this.qualityHoldUntil) return;
    if (fps < 24) {
      this.downgradeStreak++;
      this.upgradeStreak = 0;
      this.lightStreak = 0;
      if (this.downgradeStreak >= 2) {
        this.downgradeStreak = 0;
        if (this.autoLevel > 0) {
          this.autoLevel--;
          this.qualityHoldUntil = now + 2600;
          this.resolveQuality();
        } else if (!this.heavyTracking) {
          this.heavyTracking = true;
          this.qualityHoldUntil = now + 1800;
        }
      }
    } else if (fps > 46) {
      this.upgradeStreak++;
      this.downgradeStreak = 0;
      if (this.autoLevel < 2 && this.upgradeStreak >= 12) {
        this.upgradeStreak = 0;
        this.autoLevel++;
        this.heavyTracking = false;
        this.qualityHoldUntil = now + 3000;
        this.resolveQuality();
      } else if (this.autoLevel === 0 && this.heavyTracking) {
        this.lightStreak++;
        if (this.lightStreak >= 6) {
          this.lightStreak = 0;
          this.heavyTracking = false;
          this.qualityHoldUntil = now + 2000;
        }
      }
    } else {
      this.downgradeStreak = 0;
      this.upgradeStreak = 0;
      if (this.autoLevel === 0 && fps > 34) this.heavyStreak = 0;
      void this.heavyStreak;
    }
  }

  private resizeIfNeeded(): void {
    let aspect = 16 / 9;
    if (this.slotReady(this.A.slot)) aspect = this.A.slot.aspect;
    else if (this.slotReady(this.B.slot) && this.battle) aspect = this.B.slot.aspect;
    this.desiredAspect = aspect;
    const height = QUALITY_HEIGHT[this.quality];
    let width = Math.round((height * aspect) / 2) * 2;
    width = clamp(width, 360, 1920);
    const h = Math.round(height / 2) * 2;
    if (width === this.lastWidth && h === this.lastHeight && !this.resizeNeeded) return;
    this.lastWidth = width;
    this.lastHeight = h;
    this.resizeNeeded = false;
    this.canvas.width = width;
    this.canvas.height = h;
    this.renderer.setSize(width, h, false);
    this.A.scene.setSize(width, h);
    const bw = Math.floor(width / 2);
    this.B.scene.setSize(this.battle ? bw : width, h);
    this.clashScene.setSize(width, h);
    this.stats.width = width;
    this.stats.height = h;
  }

  private computeMods(f: Fighter, now: number): SceneMods {
    const def = f.def;
    const p = def?.colors;
    const mods: SceneMods = {
      domain: 0,
      domainMode: 0,
      speed: 0,
      speedColor: p?.secondary ?? '#ffe066',
      weaponForce: false,
      summon: 0,
      summonKind: def?.art.summon ?? 'titan',
      auraBoost: 0,
      tally: 0,
      artReveal: 1,
      charging: 0,
      chargeColor: p?.glow ?? '#ffffff',
    };
    // Transformation reveal
    if (f.transformStart > 0 && now < f.transformStart + f.transformDuration) {
      const tp = clamp((now - f.transformStart) / f.transformDuration, 0, 1);
      const env = Math.pow(Math.sin(Math.PI * tp), 0.9);
      mods.artReveal = smooth((tp - 0.1) / 0.26);
      mods.summon = env * 0.32;
      mods.auraBoost = env * 0.55;
    }
    const active = f.runtimes.find((r) => r.phase === 'active' && now < r.activeUntil);
    if (active && def) {
      const ab = def.abilities[active.index];
      if (ab) {
        const dur = Math.max(1, active.activeUntil - active.startedAt);
        const t = clamp((now - active.startedAt) / dur, 0, 1);
        // Smooth fade in, hold, fade out near the tail.
        const env = smooth(t / 0.08) * (1 - smooth((t - 0.86) / 0.14));
        const pw = active.power;
        if (ab.effect === 'domain') {
          mods.domain = Math.max(mods.domain, env);
          mods.domainMode = 0;
          mods.domainStyleOverride = domainStyleFor(def, ab);
          mods.tally = env;
        }
        if (ab.effect === 'speed') {
          mods.speed = Math.max(mods.speed, env * (0.8 + 0.35 * pw));
          mods.speedColor = ab.color ?? p?.secondary ?? '#ffe066';
          mods.auraBoost = Math.max(mods.auraBoost, env * 0.35);
        }
        if (ab.effect === 'weapon') mods.weaponForce = true;
        if (ab.effect === 'summon') {
          mods.summon = Math.max(mods.summon, env);
          const st = `${ab.style ?? ''} ${ab.id} ${ab.name}`.toLowerCase();
          mods.summonKind = st.includes('nine') || st.includes('kurama') ? 'nine_tails'
            : st.includes('susanoo') || st.includes('ribcage') ? 'susanoo'
            : st.includes('dragon') || st.includes('shenron') ? 'dragon'
            : def.art.summon ?? (st.includes('titan') || st.includes('meteor') || st.includes('shadow') || st.includes('god') ? 'titan' : 'susanoo');
        }
        if (ab.effect === 'awaken') mods.auraBoost = Math.max(mods.auraBoost, env * 1.25 * pw);
        if (ab.effect === 'armor' || ab.effect === 'chaos' || ab.effect === 'blast') mods.auraBoost = Math.max(mods.auraBoost, env * 0.3);
        if (ab.effect === 'orb') mods.tally = env;
      }
    }
    const charge = f.runtimes.find((r) => r.phase === 'charge');
    if (charge && def) {
      const ab = def.abilities[charge.index];
      if (ab) {
        const c = clamp((now - charge.chargeStart) / Math.max(1, ab.chargeMs ?? 600), 0, 1);
        mods.charging = Math.max(0.25, c);
        mods.chargeColor = ab.color ?? p?.glow ?? '#ffffff';
        mods.auraBoost = Math.max(mods.auraBoost, 0.35 + c * 0.65);
      }
    }
    return mods;
  }

  private auraPowerFor(f: Fighter, mods: SceneMods, now: number, env: { transform: number; activeEnv: number }): number {
    const def = f.def;
    if (!def || this.bypass) return 0;
    let power = 0.52 + 0.08 * Math.sin(now * 0.0021);
    if (def.art.aura === 'holy' || def.art.aura === 'cosmic') power += 0.1;
    power += env.transform * 0.55;
    power += (mods.charging > 0 ? 0.25 + mods.charging * 0.65 : 0);
    power += env.activeEnv * 0.32;
    power += mods.auraBoost * 0.35;
    return clamp(power, 0, 2.4);
  }

  private render(now: number, dt: number): void {
    const W = this.canvas.width;
    const H = this.canvas.height;
    const time = (now - this.startTime) / 1000;
    const renderer = this.renderer;
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, W, H);
    renderer.clear(true, true, true);

    // Overlay scene updates happen even when bypassed so effects keep their timing.
    if (this.battle) {
      const leftW = Math.floor(W / 2);
      const rightW = W - leftW;
      this.updateAndRenderFighter(this.A, 0, leftW, H, now, dt, time, leftW, H);
      this.updateAndRenderFighter(this.B, leftW, rightW, H, now, dt, time, rightW, H);
      // Shared clash overlay
      this.clashScene.updateEffects(dt, time);
      if (!this.bypass && this.clashScene.activeCount() > 0) {
        renderer.setScissorTest(true);
        renderer.setScissor(0, 0, W, H);
        renderer.setViewport(0, 0, W, H);
        renderer.render(this.clashScene.scene, this.clashScene.camera);
      }
    } else {
      this.updateAndRenderFighter(this.A, 0, W, H, now, dt, time, W, H);
    }
    renderer.setScissorTest(false);
  }

  private updateAndRenderFighter(
    f: Fighter,
    vx: number,
    vw: number,
    vh: number,
    now: number,
    dt: number,
    time: number,
    sceneW: number,
    sceneH: number,
  ): void {
    const def = f.def;
    const mods = this.computeMods(f, now);
    // Transformation envelope
    let transform = 0;
    let flashAdd = 0;
    let glitch = 0;
    if (f.transformStart > 0 && now < f.transformStart + f.transformDuration) {
      const tp = clamp((now - f.transformStart) / f.transformDuration, 0, 1);
      transform = Math.pow(Math.sin(Math.PI * tp), 1.1) * 1.05;
      if (tp < 0.16) flashAdd = (1 - tp / 0.16) * 0.85;
      if (tp > 0.52 && tp < 0.68) flashAdd = Math.sin(((tp - 0.52) / 0.16) * Math.PI) * 0.75;
      glitch = tp < 0.5 ? (1 - tp * 2) * 0.9 * (0.5 + 0.5 * Math.abs(Math.sin(now * 0.045 + (f.id === 'B' ? 2 : 0)))) : 0;
      if (!this.lastTransformInfo || f.id !== 'A') {
        // banner callbacks already fired in startTransform
      }
    }
    const active = f.runtimes.find((r) => r.phase === 'active' && now < r.activeUntil);
    const activeEnv = active ? Math.sin(Math.PI * clamp((now - active.startedAt) / Math.max(1, active.activeUntil - active.startedAt), 0, 1)) : 0;
    const flash = clamp(Math.max(f.flash, flashAdd), 0, 1);
    const pal = def?.colors ?? { primary: '#6b7cff', secondary: '#26d9ff', glow: '#d8e4ff', dark: '#070912' };
    const domStyle = mods.domainStyleOverride ?? domainStyleFor(def, active ? def?.abilities[active.index] ?? null : null);
    const base: BaseRenderState = {
      time,
      videoAspect: this.slotReady(f.slot) ? f.slot.aspect : 16 / 9,
      viewAspect: vw / Math.max(1, vh),
      mirror: this.settings.mirror && !(this.battle && f.id === 'B'),
      hasVideo: false,
      hasMask: false,
      auraPower: this.auraPowerFor(f, mods, now, { transform, activeEnv }),
      auraStyle: def?.art.aura ?? 'tech',
      bgMode: def ? BG_INDEX[def.art.background] ?? 1 : 1,
      grade: def?.art.grade ?? 'clean',
      bgFx: this.settings.backgroundFx,
      flash,
      flashColor: f.flashColor,
      transform: this.bypass ? 0 : transform,
      transformColor: hexToRgb(pal.glow),
      glitch: this.bypass ? 0 : glitch,
      dim: this.battle ? 0.18 : 0,
      bypass: this.bypass,
      domain: mods.domain,
      domainStyle: domStyle,
      speed: mods.speed,
      speedColor: hexToRgb(mods.speedColor),
      palette: pal,
      bgTint: mixTint(pal.dark, pal.primary),
    };

    if (f.id === 'A') {
      f.scene.setSize(sceneW, sceneH);
      f.scene.updateLayers(this.lastFrame, base.mirror, dt, time, mods);
      if (!this.bypass) f.scene.updateEffects(dt, time);
    } else {
      f.scene.setSize(sceneW, sceneH);
      f.scene.updateLayers(this.battle ? null : this.lastFrame, base.mirror, dt, time, mods);
      if (!this.bypass) f.scene.updateEffects(dt, time);
    }

    const tex = this.slotTexture(f.slot);
    base.hasVideo = Boolean(tex);
    this.compositor.setVideo(tex, base.hasVideo);
    const maskOn = f.id === 'A' && this.maskReady && this.settings.segmentationEnabled;
    base.hasMask = maskOn;
    if (maskOn) this.compositor.useMask(true);
    else this.compositor.useMask(false);
    this.compositor.update(base);

    const renderer = this.renderer;
    renderer.setScissorTest(true);
    renderer.setScissor(vx, 0, vw, vh);
    renderer.setViewport(vx, 0, vw, vh);
    renderer.render(this.compositor.scene, this.compositor.camera);
    if (!this.bypass) {
      renderer.render(f.scene.scene, f.scene.camera);
    }
  }

  /* ───────────────────────────── Banner / info ───────────────────────────── */

  private pushBanner(kind: Banner['kind'], title: string, subtitle: string, color: string, durationMs: number, now: number): void {
    this.banner = { id: ++this.bannerSeq, kind, title, subtitle, color, until: now + durationMs };
    this.callbacks.onBanner?.({ ...this.banner });
  }

  getBanner(): Banner | null {
    return this.banner ? { ...this.banner } : null;
  }

  getTrackingFrame(): TrackingFrame | null {
    return this.lastFrame;
  }

  getCharacter(fighter: FighterId = 'A'): CharacterDef | null {
    return (fighter === 'A' ? this.A : this.B).def;
  }

  getActiveAbility(fighter: FighterId = 'A'): { index: number; name: string; phase: 'charge' | 'active'; progress: number } | null {
    const f = fighter === 'A' ? this.A : this.B;
    const now = performance.now();
    const rt = f.runtimes.find((r) => (r.phase === 'active' && now < r.activeUntil) || r.phase === 'charge');
    if (!rt || !f.def) return null;
    const ab = f.def.abilities[rt.index];
    if (!ab) return null;
    const progress = rt.phase === 'charge'
      ? clamp((now - rt.chargeStart) / Math.max(1, ab.chargeMs ?? 600), 0, 1)
      : clamp((now - rt.startedAt) / Math.max(1, rt.activeUntil - rt.startedAt), 0, 1);
    return { index: rt.index, name: ab.name, phase: rt.phase as 'charge' | 'active', progress };
  }

  /** Aspect ratio of the primary source (for CSS layout/letterboxing). */
  getVideoAspect(): number {
    return this.desiredAspect;
  }

  /** True when any frame source is currently usable. */
  hasSource(which: FighterId = 'A'): boolean {
    return this.slotReady((which === 'A' ? this.A : this.B).slot);
  }
}

function mixTint(dark: string, primary: string): [number, number, number] {
  const d = hexToRgb(dark);
  const p = hexToRgb(primary);
  return [d[0] * 0.75 + p[0] * 0.22 + 0.012, d[1] * 0.75 + p[1] * 0.22 + 0.016, d[2] * 0.75 + p[2] * 0.22 + 0.028];
}

/** Build the persisted Meet config from current studio state. */
export function makeMeetConfig(patch: Partial<MeetConfig> & Pick<MeetConfig, 'characterId'>): MeetConfig {
  return {
    enabled: true,
    characterId: patch.characterId,
    customCharacter: patch.customCharacter ?? null,
    quality: patch.quality ?? 'auto',
    mirror: patch.mirror ?? true,
    backgroundFx: patch.backgroundFx ?? true,
    segmentationEnabled: patch.segmentationEnabled ?? true,
    showSkeleton: patch.showSkeleton ?? false,
    stamp: patch.stamp ?? Date.now(),
  };
}

export { clamp };
