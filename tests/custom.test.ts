import { describe, expect, it } from 'vitest';
import {
  CUSTOM_ABILITY_CATALOG,
  CUSTOM_ARMORS,
  CUSTOM_AURAS,
  CUSTOM_GESTURE_OPTIONS,
  CUSTOM_HAIRSTYLES,
  CUSTOM_MASKS,
  CUSTOM_WEAPONS,
  DEFAULT_CUSTOM_CHARACTER,
  buildCustomCharacter,
  sanitizeColor,
} from '../src/engine/custom';
import type { CustomCharacterInput } from '../src/engine/custom';

const HEX = /^#[0-9a-f]{6}$/;

function input(patch: Partial<CustomCharacterInput> = {}): Partial<CustomCharacterInput> {
  return { id: 'custom-test-hero', ...patch };
}

describe('custom character catalogs', () => {
  it('covers every forge option with unique ids', () => {
    const lists: Array<Array<{ id: string }>> = [
      [...CUSTOM_MASKS],
      [...CUSTOM_HAIRSTYLES],
      [...CUSTOM_ARMORS],
      [...CUSTOM_WEAPONS],
      [...CUSTOM_AURAS],
      CUSTOM_ABILITY_CATALOG,
      CUSTOM_GESTURE_OPTIONS.map((g) => ({ id: g.sign })),
    ];
    for (const list of lists) {
      const ids = list.map((x) => x.id);
      expect(new Set(ids).size, `duplicate ids in catalog`).toBe(list.length);
      expect(list.length).toBeGreaterThanOrEqual(6);
    }
    expect(CUSTOM_ABILITY_CATALOG).toHaveLength(18);
    expect(CUSTOM_GESTURE_OPTIONS).toHaveLength(12);
    expect(CUSTOM_GESTURE_OPTIONS.map((g) => g.sign)).toContain('finger_cross');
    expect(CUSTOM_GESTURE_OPTIONS.map((g) => g.sign)).toContain('two_palms');
    expect(CUSTOM_ABILITY_CATALOG.some((c) => c.defaultHold)).toBe(true);
    expect(CUSTOM_ABILITY_CATALOG.some((c) => !c.defaultHold)).toBe(true);
  });

  it('DEFAULT_CUSTOM_CHARACTER is a valid forge starting point', () => {
    expect(DEFAULT_CUSTOM_CHARACTER.abilities).toHaveLength(3);
    expect(sanitizeColor(DEFAULT_CUSTOM_CHARACTER.colors.primary, '#000000')).toMatch(HEX);
  });
});

describe('sanitizeColor', () => {
  it('accepts 6-digit hex and lowercases it, rejects everything else', () => {
    expect(sanitizeColor('#AABBCC', '#112233')).toBe('#aabbcc');
    expect(sanitizeColor('#112233', '#445566')).toBe('#112233');
    expect(sanitizeColor('#abc', '#445566')).toBe('#445566'); // 3-digit shorthand not accepted
    expect(sanitizeColor('red', '#445566')).toBe('#445566');
    expect(sanitizeColor('#11223344', '#445566')).toBe('#445566');
    expect(sanitizeColor('', '#445566')).toBe('#445566');
    expect(sanitizeColor('#gggggg', '#445566')).toBe('#445566');
  });
});

describe('buildCustomCharacter', () => {
  it('builds a full custom CharacterDef from the defaults', () => {
    const def = buildCustomCharacter(input());
    expect(def.id).toBe('custom-test-hero');
    expect(def.universe).toBe('custom');
    expect(def.custom).toBe(true);
    expect(def.name).toBe('Nova Sovereign');
    expect(def.title).toBe('Architect of the Unknown');
    expect(def.abilities).toHaveLength(3);
    expect(def.abilities.map((a) => a.id)).toEqual(['custom-beam-0', 'custom-shield-1', 'custom-domain-2']);
    expect(def.abilities.map((a) => a.name)).toEqual(['Starfall Cannon', 'Event Horizon', 'Supernova Domain']);
    expect(def.transformation).toMatchObject({ name: 'STELLAR ASCENSION', style: 'aura', durationMs: 1700 });
    expect(def.colors).toEqual({ primary: '#7c3aed', secondary: '#22d3ee', glow: '#f0abfc', dark: '#060810' });
    expect(def.art.head).toBe('custom:visor:spiky:#e2e8f0');
    expect(def.art.weapon).toBe('katana');
    expect(def.quote.length).toBeGreaterThan(0);
    expect(def.bio).toContain('custom multiverse legend');
  });

  it('generates a safe id when the provided one is missing or malformed', () => {
    const generated = buildCustomCharacter({ name: 'No Id' });
    expect(generated.id).toMatch(/^custom-[a-z0-9]+$/);
    expect(generated.id).not.toBe('custom-test-hero');
    for (const bad of ['../evil', 'Custom-Upper', 'custom-', 'custom-has space', 'x', 'custom-Ünicode', '']) {
      const def = buildCustomCharacter(input({ id: bad }));
      expect(def.id, `bad id ${JSON.stringify(bad)}`).not.toBe(bad);
      expect(def.id).toMatch(/^custom-[a-z0-9]+$/);
    }
    expect(buildCustomCharacter(input({ id: 'custom-abc-123' })).id).toBe('custom-abc-123');
  });

  it('sanitizes colors (invalid values fall back, valid ones are lowercased)', () => {
    const def = buildCustomCharacter(input({ colors: { primary: '#FF0000', secondary: 'not-a-color', glow: '#00FF00' }, hairColor: '#ABCDEF' }));
    expect(def.colors.primary).toBe('#ff0000');
    expect(def.colors.secondary).toBe(DEFAULT_CUSTOM_CHARACTER.colors.secondary);
    expect(def.colors.glow).toBe('#00ff00');
    expect(def.colors.dark).toBe('#060810');
    expect(def.art.head).toBe('custom:visor:spiky:#abcdef');
    const allBad = buildCustomCharacter(input({ colors: { primary: 'x', secondary: '#12', glow: '' }, hairColor: 'blue' }));
    expect(allBad.colors.primary).toBe(DEFAULT_CUSTOM_CHARACTER.colors.primary);
    expect(allBad.colors.secondary).toBe(DEFAULT_CUSTOM_CHARACTER.colors.secondary);
    expect(allBad.colors.glow).toBe(DEFAULT_CUSTOM_CHARACTER.colors.glow);
    expect(allBad.art.head).toContain(DEFAULT_CUSTOM_CHARACTER.hairColor);
  });

  it('falls back for unknown mask / hair / armor / aura and omits the weapon art for "none"', () => {
    const bad = buildCustomCharacter(input({ mask: 'nope' as never, hairStyle: 'nope' as never, armor: 'nope' as never, weapon: 'nope' as never, aura: 'nope' as never }));
    expect(bad.art.head).toBe('custom:visor:spiky:#e2e8f0');
    expect(bad.art.body).toBe('gojo');
    expect(bad.art.aura).toBe('cosmic');
    expect(bad.art.weapon).toBeUndefined();
    const none = buildCustomCharacter(input({ weapon: 'none', armor: 'ace', mask: 'fox', hairStyle: 'flame', hairColor: '#123456' }));
    expect(none.art.weapon).toBeUndefined();
    expect(none.art.head).toBe('custom:fox:flame:#123456');
    expect(none.art.body).toBe('ace');
  });

  it('maps aura choice to art background, grade and particles', () => {
    const cases: Array<[string, string, string, string]> = [
      ['flame', 'inferno', 'inferno', 'motes'],
      ['flame_blue', 'inferno', 'clean', 'motes'],
      ['flame_crimson', 'inferno', 'inferno', 'motes'],
      ['electric', 'storm', 'clean', 'motes'],
      ['holy', 'void', 'void', 'stars'],
      ['chaos', 'tint', 'chaos', 'petals'],
      ['cosmic', 'cosmic', 'void', 'stars'],
      ['speed', 'speed', 'clean', 'lightning'],
      ['water', 'tint', 'clean', 'motes'],
      ['cursed', 'tint', 'cursed', 'motes'],
      ['shadow', 'tint', 'cursed', 'motes'],
      ['tech', 'tint', 'clean', 'motes'],
    ];
    for (const [aura, background, grade, particles] of cases) {
      const def = buildCustomCharacter(input({ aura: aura as never }));
      expect(def.art.aura, `${aura} aura`).toBe(aura);
      expect(def.art.background, `${aura} background`).toBe(background);
      expect(def.art.grade, `${aura} grade`).toBe(grade);
      expect(def.art.particles, `${aura} particles`).toBe(particles);
    }
  });

  it('clamps text fields: name 28, title 48, ability name 36, transformation name 32 (uppercased)', () => {
    const longName = 'A'.repeat(80);
    const def = buildCustomCharacter(
      input({
        name: `  ${longName}  `,
        title: 'T'.repeat(100),
        transformation: { name: 'stellar ascension beyond the edge of forever', tagline: 'x'.repeat(200), style: 'armor' },
        abilities: [
          { name: 'N'.repeat(90), effect: 'blast', gesture: 'fist', zone: 'center' },
          { name: '   ', effect: 'shield', gesture: 'peace', zone: 'near_face' },
          { name: 'Edge', effect: 'slash', gesture: 'point', zone: 'raised' },
        ],
      }),
    );
    expect(def.name).toHaveLength(28);
    expect(def.title).toHaveLength(48);
    expect(def.transformation.name).toHaveLength(32);
    expect(def.transformation.name).toBe(def.transformation.name.toUpperCase());
    expect(def.transformation.tagline).toHaveLength(90);
    expect(def.transformation.style).toBe('armor');
    expect(def.transformation.durationMs).toBe(2200);
    expect(def.abilities[0].name).toBe('N'.repeat(36));
    // Empty ability name falls back to the catalog label for that effect.
    expect(def.abilities[1].name).toBe('Aegis Field');
    expect(def.abilities[2].name).toBe('Edge');
  });

  it('uses default text when name / title / transformation text is blank', () => {
    const def = buildCustomCharacter(
      input({
        name: '   ',
        title: '',
        transformation: { name: '   ', tagline: '', style: 'aura' },
      }),
    );
    expect(def.name).toBe('Unnamed Legend');
    expect(def.title).toBe('Architect of the Unknown');
    expect(def.transformation.name).toBe('STELLAR ASCENSION');
    expect(def.transformation.tagline).toBe('A new universe answers your call.');
  });

  it('falls back to the aura style for an unknown transformation style and derives duration', () => {
    const bad = buildCustomCharacter(input({ transformation: { name: 'X', tagline: 'Tagline here', style: 'nonsense' as never } }));
    expect(bad.transformation.style).toBe('aura');
    expect(bad.transformation.durationMs).toBe(1700);
    const tech = buildCustomCharacter(input({ transformation: { name: 'X', tagline: 'Tagline here', style: 'tech' } }));
    expect(tech.transformation.style).toBe('tech');
    expect(tech.transformation.durationMs).toBe(2600);
    for (const style of ['armor', 'mask', 'aura', 'hair', 'eyes', 'cloak', 'hat', 'lightning', 'flame', 'void', 'tech'] as const) {
      expect(buildCustomCharacter(input({ transformation: { name: 'X', tagline: 'Tagline here', style } })).transformation.style).toBe(style);
    }
  });

  it('keeps at most 3 abilities and falls back to defaults when none are provided', () => {
    const four = buildCustomCharacter(
      input({
        abilities: [
          { name: 'One', effect: 'blast', gesture: 'fist', zone: 'center' },
          { name: 'Two', effect: 'beam', gesture: 'open_palm', zone: 'raised' },
          { name: 'Three', effect: 'portal', gesture: 'open_palm', zone: 'center' },
          { name: 'Four', effect: 'speed', gesture: 'fist', zone: 'center' },
        ],
      }),
    );
    expect(four.abilities).toHaveLength(3);
    expect(four.abilities.map((a) => a.name)).toEqual(['One', 'Two', 'Three']);
    expect(four.abilities.map((a) => a.id)).toEqual(['custom-blast-0', 'custom-beam-1', 'custom-portal-2']);

    const empty = buildCustomCharacter(input({ abilities: [] }));
    expect(empty.abilities.map((a) => a.name)).toEqual(['Starfall Cannon', 'Event Horizon', 'Supernova Domain']);

    const one = buildCustomCharacter(input({ abilities: [{ name: 'Solo', effect: 'eyes', gesture: 'peace', zone: 'near_face' }] }));
    expect(one.abilities).toHaveLength(1);
    expect(one.abilities[0].id).toBe('custom-eyes-0');
  });

  it('applies per-effect templates: hold, origin, charge time, duration, cooldowns and colours', () => {
    const def = buildCustomCharacter(
      input({
        colors: { primary: '#101010', secondary: '#202020', glow: '#ff8800' },
        weapon: 'trident',
        abilities: [
          { name: 'Beam', effect: 'beam', gesture: 'open_palm', zone: 'raised' },
          { name: 'Shield', effect: 'shield', gesture: 'peace', zone: 'near_face' },
          { name: 'Weapon', effect: 'weapon', gesture: 'claw', zone: 'any' },
        ],
      }),
    );
    const [beam, shield, weapon] = def.abilities;
    // beam: hold by catalog default; origin hand; chargeMs 650; duration 2000; cooldown 1400
    expect(beam.holdToCast).toBe(true);
    expect(beam.origin).toBe('hand');
    expect(beam.chargeMs).toBe(650);
    expect(beam.durationMs).toBe(2000);
    expect(beam.cooldownMs).toBe(1400);
    expect(beam.gesture).toEqual({ sign: 'open_palm', zone: 'raised', label: 'Raised open palm' });
    expect(beam.color).toBe('#ff8800');
    expect(beam.secondary).toBe('#202020');
    expect(beam.sound.wave).toBe('sawtooth');
    // shield: no hold; origin hand; style mandala; duration 4500; cooldown 1200
    expect(shield.holdToCast).toBe(false);
    expect(shield.chargeMs).toBe(0);
    expect(shield.origin).toBe('hand');
    expect(shield.style).toBe('mandala');
    expect(shield.durationMs).toBe(4500);
    expect(shield.cooldownMs).toBe(1200);
    expect(shield.sound.wave).toBe('sine');
    expect(shield.sound.tremolo).toBeUndefined();
    // weapon: style is the equipped weapon id; origin hand; duration 4200; cooldown 1200
    expect(weapon.holdToCast).toBe(false);
    expect(weapon.style).toBe('trident');
    expect(weapon.origin).toBe('hand');
    expect(weapon.durationMs).toBe(4200);
    expect(weapon.cooldownMs).toBe(1200);
    expect(weapon.gesture.sign).toBe('claw');
  });

  it('lets an explicit holdToCast override the catalog default', () => {
    const def = buildCustomCharacter(
      input({
        abilities: [
          { name: 'NoHoldBeam', effect: 'beam', gesture: 'open_palm', zone: 'raised', holdToCast: false },
          { name: 'HoldShield', effect: 'shield', gesture: 'peace', zone: 'near_face', holdToCast: true },
        ],
      }),
    );
    expect(def.abilities[0].holdToCast).toBe(false);
    expect(def.abilities[1].holdToCast).toBe(true);
  });

  it('falls back to the first catalog template for an unknown effect kind', () => {
    const def = buildCustomCharacter(
      input({ abilities: [{ name: 'Mystery', effect: 'not-an-effect' as never, gesture: 'fist', zone: 'center' }] }),
    );
    // Unknown effect keeps the caller's name, borrows the first catalog entry's default (hold) and
    // falls through to the generic template: hand origin, 2500 ms, 1000 ms cooldown, no style.
    expect(def.abilities[0].holdToCast).toBe(true);
    expect(def.abilities[0].origin).toBe('hand');
    expect(def.abilities[0].style).toBeUndefined();
    expect(def.abilities[0].durationMs).toBe(2500);
    expect(def.abilities[0].cooldownMs).toBe(1000);
    expect(def.abilities[0].name).toBe('Mystery');
  });
});
