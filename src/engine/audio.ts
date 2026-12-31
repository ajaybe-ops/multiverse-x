import type { AbilityDef, SoundSpec, TransformationDef } from './types';

type AudioCtxCtor = typeof AudioContext;

/**
 * Zero-asset sound design: every character transformation and every ability is synthesized
 * in real time with the Web Audio API (oscillators, filtered noise, sub-bass, tremolo).
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfx: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private enabled = true;
  private volume = 0.75;
  private sfxVolume = 0.8;
  private activeVoices = 0;
  private readonly maxVoices = 28;

  get unlocked(): boolean {
    return Boolean(this.ctx && this.ctx.state === 'running');
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(enabled ? this.volume : 0, this.ctx.currentTime, 0.02);
    }
  }

  setVolumes(volume: number, sfxVolume: number): void {
    this.volume = Math.max(0, Math.min(1, volume));
    this.sfxVolume = Math.max(0, Math.min(1, sfxVolume));
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.enabled ? this.volume : 0, this.ctx.currentTime, 0.02);
    }
  }

  /** Must be called from a user gesture before sounds can play. */
  unlock(): void {
    if (!this.ctx) {
      const Ctor: AudioCtxCtor | undefined =
        window.AudioContext ?? (window as unknown as { webkitAudioContext?: AudioCtxCtor }).webkitAudioContext;
      if (!Ctor) return;
      try {
        this.ctx = new Ctor();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.enabled ? this.volume : 0;
        this.sfx = this.ctx.createGain();
        this.sfx.gain.value = this.sfxVolume;
        // Gentle limiter-ish curve so stacked ability voices never clip.
        const compressor = this.ctx.createDynamicsCompressor();
        compressor.threshold.value = -14;
        compressor.knee.value = 22;
        compressor.ratio.value = 8;
        compressor.attack.value = 0.003;
        compressor.release.value = 0.2;
        this.sfx.connect(compressor);
        compressor.connect(this.master);
        this.master.connect(this.ctx.destination);
        this.noiseBuffer = this.makeNoise(this.ctx);
      } catch {
        this.ctx = null;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => undefined);
    }
  }

  private makeNoise(ctx: AudioContext): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * 1.5);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = 0.92 * last + 0.08 * white;
      data[i] = white * 0.65 + last * 1.2;
    }
    return buf;
  }

  private voice(duration: number): { t: number; end: number } | null {
    if (!this.ctx || !this.sfx || !this.enabled || this.ctx.state !== 'running') return null;
    if (this.activeVoices >= this.maxVoices) return null;
    this.activeVoices++;
    const t = this.ctx.currentTime + 0.01;
    const end = t + Math.max(0.05, duration);
    window.setTimeout(() => {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
    }, Math.ceil(duration * 1000) + 120);
    return { t, end };
  }

  private tone(
    spec: SoundSpec,
    opts: { gain?: number; startF?: number; endF?: number; duration?: number; pan?: number } = {},
  ): void {
    if (!this.ctx || !this.sfx) return;
    const ctx = this.ctx;
    const dur = opts.duration ?? spec.dur ?? 1.2;
    const v = this.voice(dur);
    if (!v) return;
    const { t, end } = v;
    const gain = opts.gain ?? 0.28;
    const f0 = Math.max(20, opts.startF ?? spec.f);
    const f1 = Math.max(20, opts.endF ?? spec.to);

    const osc = ctx.createOscillator();
    osc.type = spec.wave;
    osc.frequency.setValueAtTime(f0, t);
    osc.frequency.exponentialRampToValueAtTime(f1, end);
    if (spec.tremolo) {
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.value = spec.tremolo;
      lfoGain.gain.value = f0 * 0.06;
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);
      lfo.start(t);
      lfo.stop(end + 0.05);
    }
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.0001, t);
    og.gain.exponentialRampToValueAtTime(gain, t + Math.min(0.04, dur * 0.2));
    og.gain.exponentialRampToValueAtTime(Math.max(0.0008, gain * 0.55), t + dur * 0.55);
    og.gain.exponentialRampToValueAtTime(0.0001, end);
    osc.connect(og);
    this.route(og, spec, opts.pan);
    osc.start(t);
    osc.stop(end + 0.06);
  }

  private route(node: AudioNode, spec: SoundSpec, pan?: number): void {
    if (!this.ctx || !this.sfx) return;
    let last: AudioNode = node;
    if (pan !== undefined && pan !== 0 && typeof this.ctx.createStereoPanner === 'function') {
      const p = this.ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      last.connect(p);
      last = p;
    }
    last.connect(this.sfx);
  }

  private noise(opts: {
    duration: number;
    gain: number;
    type: BiquadFilterType;
    f0: number;
    f1: number;
    q?: number;
    attack?: number;
    pan?: number;
  }): void {
    if (!this.ctx || !this.sfx || !this.noiseBuffer) return;
    const v = this.voice(opts.duration);
    if (!v) return;
    const ctx = this.ctx;
    const { t, end } = v;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = opts.type;
    filter.Q.value = opts.q ?? 1;
    filter.frequency.setValueAtTime(Math.max(30, opts.f0), t);
    filter.frequency.exponentialRampToValueAtTime(Math.max(30, opts.f1), end);
    const g = ctx.createGain();
    const attack = opts.attack ?? Math.min(0.08, opts.duration * 0.25);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.001, opts.gain), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, end);
    src.connect(filter);
    filter.connect(g);
    this.route(g, { f: opts.f0, to: opts.f1, wave: 'sawtooth' }, opts.pan);
    src.start(t);
    src.stop(end + 0.06);
  }

  playTransformation(def: TransformationDef, pan = 0): void {
    const spec = def.sound;
    const dur = Math.max(0.6, def.durationMs / 1000);
    // rising riser
    this.tone(spec, { gain: 0.22, startF: spec.f * 0.6, endF: spec.to * 1.25, duration: dur * 0.72, pan });
    if (spec.noise) {
      this.noise({ duration: dur * 0.75, gain: 0.16 * spec.noise + 0.05, type: 'bandpass', f0: 240, f1: 2600, q: 1.4, pan });
    }
    if (spec.sub) {
      this.tone({ ...spec, wave: 'sine', tremolo: 0 }, { gain: 0.22 * spec.sub + 0.05, startF: 42, endF: 82, duration: dur * 0.65, pan });
    }
    // impact at reveal
    const impactAt = Math.min(dur * 0.72, 2.0);
    window.setTimeout(() => {
      this.impact(0.55, spec.f * 0.5, pan);
    }, Math.max(0, impactAt * 1000));
  }

  playAbility(def: AbilityDef, phase: 'charge' | 'cast' | 'release', power = 1, pan = 0): void {
    const spec = def.sound;
    const gainScale = 0.75 + Math.min(1.35, power) * 0.25;
    if (phase === 'charge') {
      const chargeDur = Math.max(0.35, (def.chargeMs ?? 600) / 1000);
      this.tone({ ...spec, tremolo: spec.tremolo ?? 12 }, { gain: 0.1 * gainScale, startF: spec.f * 1.4, endF: spec.f * 2.8, duration: chargeDur + 0.25, pan });
      if (spec.noise) this.noise({ duration: chargeDur + 0.15, gain: 0.05 + spec.noise * 0.06, type: 'bandpass', f0: 400, f1: 2600, q: 2.2, pan });
      return;
    }
    if (phase === 'cast') {
      const dur = spec.dur ?? 1.2;
      this.tone(spec, { gain: 0.2 * gainScale, startF: spec.f, endF: spec.to, duration: dur, pan });
      if (spec.noise) this.noise({ duration: dur * 0.9, gain: 0.16 * spec.noise * gainScale, type: 'bandpass', f0: Math.max(180, spec.f * 2), f1: Math.max(120, spec.to * 2), q: 1.1, pan });
      if (spec.sub) this.tone({ ...spec, wave: 'sine', tremolo: 0 }, { gain: 0.2 * spec.sub * gainScale, startF: 46, endF: 68, duration: Math.min(1.0, dur), pan });
      if (def.effect === 'blast' || def.effect === 'domain' || def.effect === 'summon' || def.effect === 'awaken' || def.effect === 'armor' || def.effect === 'orb') {
        this.impact(0.5 * gainScale, spec.f * 0.4, pan);
      }
      return;
    }
    // release: layered charge dump + burst
    const dur = spec.dur ?? 1.3;
    this.tone(spec, { gain: 0.24 * gainScale, startF: spec.f * 1.6, endF: spec.to * 0.8, duration: dur, pan });
    if (spec.noise) this.noise({ duration: dur * 0.85, gain: 0.2 * spec.noise * gainScale, type: 'bandpass', f0: 2600, f1: 220, q: 1.0, attack: 0.015, pan });
    if (spec.sub) this.tone({ ...spec, wave: 'sine', tremolo: 0 }, { gain: 0.24 * spec.sub * gainScale, startF: 38, endF: 64, duration: Math.min(1.1, dur), pan });
    this.impact(0.65 * gainScale, spec.f * 0.35, pan);
  }

  impact(strength = 0.6, freq = 52, pan = 0): void {
    this.tone({ f: freq, to: freq * 0.55, wave: 'sine', dur: 0.75 }, { gain: 0.3 * strength, pan });
    this.noise({ duration: 0.55, gain: 0.2 * strength, type: 'lowpass', f0: 1600, f1: 90, q: 0.8, attack: 0.008, pan });
  }

  uiClick(): void {
    this.tone({ f: 720, to: 980, wave: 'triangle', dur: 0.09 }, { gain: 0.08 });
  }

  uiSelect(pitch = 1): void {
    this.tone({ f: 420 * pitch, to: 840 * pitch, wave: 'triangle', dur: 0.22 }, { gain: 0.09 });
    this.noise({ duration: 0.2, gain: 0.04, type: 'bandpass', f0: 900, f1: 2800, q: 2 });
  }

  uiError(): void {
    this.tone({ f: 240, to: 160, wave: 'sawtooth', dur: 0.2 }, { gain: 0.1 });
  }

  close(): void {
    void this.ctx?.close().catch(() => undefined);
    this.ctx = null;
    this.master = null;
    this.sfx = null;
    this.noiseBuffer = null;
  }
}
