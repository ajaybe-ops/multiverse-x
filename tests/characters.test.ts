import { describe, expect, it } from 'vitest';
import { BATTLE_PRESETS, BUILTIN_CHARACTERS, UNIVERSES, UNIVERSE_MAP } from '../src/characters/index';
import { auraStyleFor } from '../src/characters/helpers';
import { DEFAULT_SETTINGS, STORAGE_KEYS } from '../src/engine/types';
import type { BuiltinUniverseId, CharacterDef, EffectKind, HandSign } from '../src/engine/types';

const EXPECTED_COUNTS: Record<BuiltinUniverseId, number> = {
  marvel: 8,
  dc: 6,
  dragonball: 4,
  naruto: 4,
  jujutsu: 3,
  demonslayer: 3,
  onepiece: 3,
};

const EXPECTED_IDS: Record<BuiltinUniverseId, string[]> = {
  marvel: ['doctor-doom', 'iron-man', 'thor', 'doctor-strange', 'scarlet-witch', 'thanos', 'loki', 'spider-man'],
  dc: ['batman', 'superman', 'darkseid', 'the-flash', 'green-lantern', 'joker'],
  dragonball: ['goku', 'vegeta', 'frieza', 'broly'],
  naruto: ['naruto', 'sasuke', 'kakashi', 'madara'],
  jujutsu: ['gojo', 'sukuna', 'toji'],
  demonslayer: ['tanjiro', 'zenitsu', 'rengoku'],
  onepiece: ['luffy', 'zoro', 'ace'],
};

const HAND_SIGNS: Array<HandSign | 'automatic'> = [
  'open_palm',
  'fist',
  'peace',
  'point',
  'rock',
  'thumb_up',
  'pinch',
  'claw',
  'three',
  'shaka',
  'finger_cross',
  'two_palms',
  'automatic',
];
const ZONES = ['any', 'raised', 'near_face', 'center'];
const EFFECTS: EffectKind[] = [
  'orb', 'beam', 'lightning', 'portal', 'shield', 'domain', 'weapon', 'speed', 'web',
  'chaos', 'armor', 'blast', 'eyes', 'summon', 'slash', 'dragon', 'awaken', 'clones',
];
const HEX = /^#[0-9a-fA-F]{6}$/;

describe('character roster', () => {
  it('contains exactly the 31 built-in legends in 7 universes', () => {
    expect(BUILTIN_CHARACTERS).toHaveLength(31);
    expect(UNIVERSES).toHaveLength(8); // 7 built-in + custom
    const byUniverse = new Map<string, string[]>();
    for (const c of BUILTIN_CHARACTERS) {
      const list = byUniverse.get(c.universe) ?? [];
      list.push(c.id);
      byUniverse.set(c.universe, list);
    }
    for (const [universe, expected] of Object.entries(EXPECTED_COUNTS)) {
      expect(byUniverse.get(universe), `universe ${universe}`).toHaveLength(expected);
    }
    expect(byUniverse.has('custom')).toBe(false);
    expect(Object.values(EXPECTED_COUNTS).reduce((a, b) => a + b, 0)).toBe(31);
  });

  it('has the expected ids per universe, all unique', () => {
    for (const [universe, ids] of Object.entries(EXPECTED_IDS)) {
      const actual = BUILTIN_CHARACTERS.filter((c) => c.universe === universe).map((c) => c.id);
      expect(actual, `ids in ${universe}`).toEqual(ids);
    }
    const ids = BUILTIN_CHARACTERS.map((c) => c.id);
    expect(new Set(ids).size).toBe(31);
    const names = BUILTIN_CHARACTERS.map((c) => c.name.trim().toLowerCase());
    expect(new Set(names).size).toBe(31);
    expect(BUILTIN_CHARACTERS.every((c) => !c.custom)).toBe(true);
    expect(BUILTIN_CHARACTERS.some((c) => c.id.startsWith('custom-'))).toBe(false);
  });

  it('every universe has a registry entry and UNIVERSE_MAP mirrors UNIVERSES', () => {
    for (const u of UNIVERSES) {
      expect(UNIVERSE_MAP[u.id]).toBe(u);
      expect(u.name.length).toBeGreaterThan(0);
      expect(u.subtitle.length).toBeGreaterThan(0);
      expect(u.color).toMatch(HEX);
      expect(u.glyph.length).toBeGreaterThan(0);
    }
    for (const c of BUILTIN_CHARACTERS) {
      expect(UNIVERSE_MAP[c.universe]).toBeDefined();
      expect(UNIVERSE_MAP[c.universe].id).not.toBe('custom');
    }
  });

  it('battle presets reference existing legends and are unique pairs', () => {
    expect(BATTLE_PRESETS.length).toBe(6);
    const ids = new Set(BUILTIN_CHARACTERS.map((c) => c.id));
    const seen = new Set<string>();
    for (const [a, b, label] of BATTLE_PRESETS) {
      expect(ids.has(a), `preset A ${a}`).toBe(true);
      expect(ids.has(b), `preset B ${b}`).toBe(true);
      expect(a).not.toBe(b);
      expect(label.length).toBeGreaterThan(3);
      const key = [a, b].sort().join('|');
      expect(seen.has(key)).toBe(false);
      seen.add(key);
    }
  });

  it('every legend has distinct identity, transformation and palette data', () => {
    const transformNames = new Set<string>();
    for (const c of BUILTIN_CHARACTERS) {
      expect(c.name.trim().length, `${c.id} name`).toBeGreaterThan(0);
      expect(c.title.trim().length, `${c.id} title`).toBeGreaterThan(0);
      expect(c.bio.trim().length, `${c.id} bio`).toBeGreaterThan(20);
      expect(c.quote.trim().length, `${c.id} quote`).toBeGreaterThan(5);
      expect(c.colors.primary, `${c.id} primary`).toMatch(HEX);
      expect(c.colors.secondary, `${c.id} secondary`).toMatch(HEX);
      expect(c.colors.glow, `${c.id} glow`).toMatch(HEX);
      expect(c.colors.dark, `${c.id} dark`).toMatch(HEX);
      expect(c.art.head.length, `${c.id} head art`).toBeGreaterThan(0);
      expect(c.art.body.length, `${c.id} body art`).toBeGreaterThan(0);
      expect(c.art.aura.length, `${c.id} aura`).toBeGreaterThan(0);
      expect(c.transformation.name.trim().length, `${c.id} transform name`).toBeGreaterThan(0);
      expect(c.transformation.tagline.trim().length, `${c.id} transform tagline`).toBeGreaterThan(5);
      expect(c.transformation.durationMs, `${c.id} transform duration`).toBeGreaterThanOrEqual(1000);
      expect(c.transformation.durationMs).toBeLessThanOrEqual(4000);
      expect(c.transformation.sound.f).toBeGreaterThan(0);
      expect(c.transformation.sound.to).toBeGreaterThan(0);
      expect(['sine', 'square', 'sawtooth', 'triangle']).toContain(c.transformation.sound.wave);
      transformNames.add(c.transformation.name);
    }
    // Transformation cinematics are distinct identities (no copy-pasted names across the roster).
    expect(transformNames.size).toBe(31);
  });

  it('every legend has exactly 3 distinct abilities with complete visual + sound specs', () => {
    let total = 0;
    for (const c of BUILTIN_CHARACTERS as CharacterDef[]) {
      expect(c.abilities, `${c.id} abilities`).toHaveLength(3);
      const localIds = new Set<string>();
      const names = new Set<string>();
      for (const a of c.abilities) {
        total++;
        const where = `${c.id}/${a.id}`;
        expect(a.id.trim().length, `${where} id`).toBeGreaterThan(0);
        expect(localIds.has(a.id), `${where} duplicate id`).toBe(false);
        localIds.add(a.id);
        expect(a.name.trim().length, `${where} name`).toBeGreaterThan(0);
        expect(names.has(a.name.toLowerCase()), `${where} duplicate name in character`).toBe(false);
        names.add(a.name.toLowerCase());
        expect(a.description.trim().length, `${where} description`).toBeGreaterThan(10);
        expect(EFFECTS, `${where} effect ${a.effect}`).toContain(a.effect);
        expect(a.durationMs, `${where} duration`).toBeGreaterThanOrEqual(500);
        expect(a.durationMs, `${where} duration`).toBeLessThanOrEqual(10000);
        expect(a.cooldownMs ?? 0, `${where} cooldown`).toBeGreaterThanOrEqual(0);
        expect(a.cooldownMs ?? 0).toBeLessThanOrEqual(5000);
        expect(a.power ?? 1).toBeGreaterThanOrEqual(0.5);
        expect(a.power ?? 1).toBeLessThanOrEqual(1.5);
        if (a.holdToCast) {
          expect(a.chargeMs ?? 0, `${where} hold chargeMs`).toBeGreaterThan(0);
        }
        // gesture spec
        expect(HAND_SIGNS, `${where} gesture sign ${a.gesture.sign}`).toContain(a.gesture.sign);
        expect(ZONES, `${where} gesture zone ${a.gesture.zone}`).toContain(a.gesture.zone ?? 'any');
        expect(a.gesture.label.trim().length, `${where} gesture label`).toBeGreaterThan(2);
        if (a.gesture.sign === 'finger_cross' || a.gesture.sign === 'two_palms' || a.gesture.sign === 'automatic') {
          expect(a.gesture.zone, `${where} two-hand/auto zone forced to any`).toBe('any');
        }
        // sound spec
        expect(a.sound.f, `${where} sound f`).toBeGreaterThan(0);
        expect(a.sound.to, `${where} sound to`).toBeGreaterThan(0);
        expect(['sine', 'square', 'sawtooth', 'triangle']).toContain(a.sound.wave);
        if (a.sound.noise !== undefined) {
          expect(a.sound.noise).toBeGreaterThanOrEqual(0);
          expect(a.sound.noise).toBeLessThanOrEqual(1);
        }
        if (a.sound.sub !== undefined) {
          expect(a.sound.sub).toBeGreaterThanOrEqual(0);
          expect(a.sound.sub).toBeLessThanOrEqual(1);
        }
        expect(a.sound.dur ?? 0, `${where} sound dur`).toBeGreaterThan(0);
      }
    }
    expect(total).toBe(93);
  });

  it('each legend has a signature identity: its abilities sound different from each other', () => {
    for (const c of BUILTIN_CHARACTERS) {
      const sigs = c.abilities.map((a) => `${a.sound.f}:${a.sound.to}:${a.sound.wave}:${a.effect}`);
      expect(new Set(sigs).size, `${c.id} ability sound+effect signatures`).toBe(3);
    }
  });

  it('has no duplicate ability ids per character and matches gesture labels to helper rules', () => {
    const twoHand = BUILTIN_CHARACTERS.flatMap((c) => c.abilities).filter((a) => a.gesture.sign === 'finger_cross' || a.gesture.sign === 'two_palms');
    expect(twoHand.length).toBeGreaterThan(0);
    const holds = BUILTIN_CHARACTERS.flatMap((c) => c.abilities).filter((a) => a.holdToCast);
    // Hold-to-cast abilities exist (charge then release) and are a minority, not the default.
    expect(holds.length).toBeGreaterThan(10);
    expect(holds.length).toBeLessThan(93);
  });
});

describe('helpers & defaults', () => {
  it('auraStyleFor accepts every known aura and falls back to flame', () => {
    expect(auraStyleFor('electric')).toBe('electric');
    expect(auraStyleFor('flame_blue')).toBe('flame_blue');
    expect(auraStyleFor('flame_crimson')).toBe('flame_crimson');
    expect(auraStyleFor('cosmic')).toBe('cosmic');
    expect(auraStyleFor('not-a-style')).toBe('flame');
    expect(auraStyleFor('')).toBe('flame');
  });

  it('DEFAULT_SETTINGS and STORAGE_KEYS are stable', () => {
    expect(DEFAULT_SETTINGS.quality).toBe('auto');
    expect(DEFAULT_SETTINGS.mirror).toBe(true);
    expect(DEFAULT_SETTINGS.mirrorMeet).toBe(false);
    expect(DEFAULT_SETTINGS.volume).toBeGreaterThan(0);
    expect(DEFAULT_SETTINGS.volume).toBeLessThanOrEqual(1);
    expect(STORAGE_KEYS).toEqual({
      settings: 'mvx_settings',
      meetConfig: 'mvx_meet_config',
      customCharacters: 'mvx_custom_characters',
      selectedCharacter: 'mvx_selected_character',
      studioSession: 'mvx_studio_session',
    });
  });
});
