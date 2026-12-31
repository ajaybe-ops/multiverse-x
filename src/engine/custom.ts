import type {
  AbilityDef,
  AuraStyle,
  CharacterArt,
  CharacterDef,
  EffectKind,
  EffectOrigin,
  GestureSpec,
  GestureZone,
  HandSign,
  TransformStyle,
  WeaponKind,
} from './types';
import { ability, gesture, palette, sound } from '../characters/helpers';

export const CUSTOM_MASKS = [
  { id: 'none', label: 'No mask (hair only)' },
  { id: 'visor', label: 'Cyber visor' },
  { id: 'hood', label: 'Mystic hood' },
  { id: 'crown', label: 'Energy crown' },
  { id: 'horns', label: 'Demon horns' },
  { id: 'oni', label: 'Oni half-mask' },
  { id: 'mask', label: 'Tactical mask' },
  { id: 'fox', label: 'Fox mask' },
  { id: 'halo', label: 'Astral halo' },
] as const;

export const CUSTOM_HAIRSTYLES = [
  { id: 'spiky', label: 'Anime spikes' },
  { id: 'wild', label: 'Wild mane' },
  { id: 'long', label: 'Long flowing' },
  { id: 'bob', label: 'Sharp bob' },
  { id: 'flame', label: 'Flame swept' },
  { id: 'none', label: 'Bald / covered' },
] as const;

export const CUSTOM_ARMORS = [
  { id: 'ironman', label: 'Nanotech plating' },
  { id: 'doom', label: 'Mystic armor + cloak' },
  { id: 'superman', label: 'Solar suit + cape' },
  { id: 'naruto', label: 'Shinobi jacket' },
  { id: 'vegeta', label: 'Saiyan battle armor' },
  { id: 'sukuna', label: 'Cursed kimono' },
  { id: 'gojo', label: 'High-collar coat' },
  { id: 'tanjiro', label: 'Elemental haori' },
  { id: 'sasuke', label: 'Rogue shirt + rope belt' },
  { id: 'ace', label: 'Bare-chested brawler' },
] as const;

export const CUSTOM_WEAPONS = [
  { id: 'none', label: 'No weapon' },
  { id: 'stormbreaker', label: 'Storm axe' },
  { id: 'katana', label: 'Energy katana' },
  { id: 'scepter', label: 'Scepter' },
  { id: 'trident', label: 'Trident' },
  { id: 'gauntlet', label: 'Power gauntlet' },
  { id: 'ring', label: 'Power ring' },
  { id: 'claws', label: 'Energy claws' },
  { id: 'gunbai', label: 'War fan' },
] as const;

export const CUSTOM_AURAS = [
  { id: 'flame', label: 'Flame' },
  { id: 'flame_blue', label: 'Blue flame' },
  { id: 'flame_crimson', label: 'Crimson flame' },
  { id: 'electric', label: 'Lightning' },
  { id: 'holy', label: 'Radiant' },
  { id: 'chaos', label: 'Chaos magic' },
  { id: 'cosmic', label: 'Cosmic' },
  { id: 'speed', label: 'Speed Force' },
  { id: 'water', label: 'Water' },
  { id: 'cursed', label: 'Cursed energy' },
  { id: 'shadow', label: 'Shadow' },
  { id: 'tech', label: 'Tech' },
] as const;

export type CustomMaskId = (typeof CUSTOM_MASKS)[number]['id'];
export type CustomHairId = (typeof CUSTOM_HAIRSTYLES)[number]['id'];
export type CustomArmorId = (typeof CUSTOM_ARMORS)[number]['id'];
export type CustomWeaponId = (typeof CUSTOM_WEAPONS)[number]['id'];
export type CustomAuraId = (typeof CUSTOM_AURAS)[number]['id'];

export interface CustomAbilityCatalogEntry {
  id: EffectKind;
  label: string;
  description: string;
  defaultGesture: HandSign | 'automatic';
  defaultHold: boolean;
  defaultZone: GestureZone;
}

export const CUSTOM_ABILITY_CATALOG: CustomAbilityCatalogEntry[] = [
  { id: 'blast', label: 'Nova Burst', description: 'Charged shockwave and particle detonation.', defaultGesture: 'two_palms', defaultHold: true, defaultZone: 'any' },
  { id: 'beam', label: 'Hyper Beam', description: 'Charged energy beam fired from the palm.', defaultGesture: 'open_palm', defaultHold: true, defaultZone: 'raised' },
  { id: 'lightning', label: 'Storm Call', description: 'Lightning lance or storm aura.', defaultGesture: 'point', defaultHold: true, defaultZone: 'raised' },
  { id: 'orb', label: 'Charge Core', description: 'Grows an energy sphere in hand, release to hurl.', defaultGesture: 'open_palm', defaultHold: true, defaultZone: 'center' },
  { id: 'shield', label: 'Aegis Field', description: 'Rotating mandala barrier.', defaultGesture: 'peace', defaultHold: false, defaultZone: 'near_face' },
  { id: 'portal', label: 'Rift Gate', description: 'Swirling dimensional portal.', defaultGesture: 'open_palm', defaultHold: false, defaultZone: 'center' },
  { id: 'domain', label: 'Reality Domain', description: 'Expands a full-frame domain over the world.', defaultGesture: 'finger_cross', defaultHold: false, defaultZone: 'any' },
  { id: 'chaos', label: 'Chaos Surge', description: 'Spiralling energy tendrils.', defaultGesture: 'open_palm', defaultHold: false, defaultZone: 'center' },
  { id: 'dragon', label: 'Elemental Dragon', description: 'A coiling dragon of energy around the body.', defaultGesture: 'open_palm', defaultHold: false, defaultZone: 'center' },
  { id: 'summon', label: 'Titan Avatar', description: 'A colossal spectral avatar behind the silhouette.', defaultGesture: 'two_palms', defaultHold: false, defaultZone: 'any' },
  { id: 'clones', label: 'Mirror Clones', description: 'Afterimage clones of your transformed self.', defaultGesture: 'finger_cross', defaultHold: false, defaultZone: 'any' },
  { id: 'weapon', label: 'Phantom Arm', description: 'Summons a glowing signature weapon in hand.', defaultGesture: 'claw', defaultHold: false, defaultZone: 'any' },
  { id: 'slash', label: 'Crescent Edge', description: 'Launches cutting crescent arcs.', defaultGesture: 'point', defaultHold: false, defaultZone: 'raised' },
  { id: 'web', label: 'Tether Line', description: 'Fires tether lines across the arena.', defaultGesture: 'point', defaultHold: false, defaultZone: 'raised' },
  { id: 'speed', label: 'Overdrive', description: 'Speed lines and afterimage trails.', defaultGesture: 'fist', defaultHold: false, defaultZone: 'center' },
  { id: 'eyes', label: 'Optic Blast', description: 'Twin glowing beams from the eyes.', defaultGesture: 'peace', defaultHold: false, defaultZone: 'near_face' },
  { id: 'awaken', label: 'Limit Break', description: 'Aura eruption with screen flash and shockwave.', defaultGesture: 'fist', defaultHold: false, defaultZone: 'center' },
  { id: 'armor', label: 'Armor Reforge', description: 'Pieces of armor fly back into place.', defaultGesture: 'two_palms', defaultHold: false, defaultZone: 'any' },
];

export interface CustomAbilityInput {
  name: string;
  effect: EffectKind;
  gesture: HandSign | 'automatic';
  zone: GestureZone;
  holdToCast?: boolean;
}

export interface CustomCharacterInput {
  id?: string;
  name: string;
  title: string;
  colors: { primary: string; secondary: string; glow: string };
  mask: CustomMaskId;
  hairStyle: CustomHairId;
  hairColor: string;
  armor: CustomArmorId;
  weapon: CustomWeaponId;
  aura: CustomAuraId;
  transformation: {
    name: string;
    tagline: string;
    style: TransformStyle;
  };
  abilities: CustomAbilityInput[];
}

export const CUSTOM_GESTURE_OPTIONS: Array<{ sign: HandSign | 'automatic'; label: string }> = [
  { sign: 'open_palm', label: 'Open palm' },
  { sign: 'fist', label: 'Fist' },
  { sign: 'peace', label: 'Peace sign (2 fingers)' },
  { sign: 'point', label: 'Pointing finger' },
  { sign: 'rock', label: 'Horn sign' },
  { sign: 'thumb_up', label: 'Thumbs up' },
  { sign: 'pinch', label: 'Pinch / OK' },
  { sign: 'claw', label: 'Claw' },
  { sign: 'three', label: 'Three fingers' },
  { sign: 'shaka', label: 'Hang-loose' },
  { sign: 'finger_cross', label: 'Two-finger seal (both hands)' },
  { sign: 'two_palms', label: 'Both palms raised' },
];

export const DEFAULT_CUSTOM_CHARACTER: CustomCharacterInput = {
  name: 'Nova Sovereign',
  title: 'Architect of the Unknown',
  colors: { primary: '#7c3aed', secondary: '#22d3ee', glow: '#f0abfc' },
  mask: 'visor',
  hairStyle: 'spiky',
  hairColor: '#e2e8f0',
  armor: 'gojo',
  weapon: 'katana',
  aura: 'cosmic',
  transformation: {
    name: 'STELLAR ASCENSION',
    tagline: 'A new universe answers your call.',
    style: 'aura',
  },
  abilities: [
    { name: 'Starfall Cannon', effect: 'beam', gesture: 'open_palm', zone: 'raised', holdToCast: true },
    { name: 'Event Horizon', effect: 'shield', gesture: 'finger_cross', zone: 'any', holdToCast: false },
    { name: 'Supernova Domain', effect: 'domain', gesture: 'two_palms', zone: 'any', holdToCast: false },
  ],
};

const HEX = /^#[0-9a-fA-F]{6}$/;

export function sanitizeColor(value: string, fallback: string): string {
  return HEX.test(value) ? value.toLowerCase() : fallback;
}

function backgroundForAura(aura: CustomAuraId): CharacterArt['background'] {
  switch (aura) {
    case 'flame':
    case 'flame_blue':
    case 'flame_crimson':
      return 'inferno';
    case 'electric':
      return 'storm';
    case 'cosmic':
      return 'cosmic';
    case 'holy':
      return 'void';
    case 'speed':
      return 'speed';
    default:
      return 'tint';
  }
}

function gradeForAura(aura: CustomAuraId): CharacterArt['grade'] {
  switch (aura) {
    case 'chaos':
      return 'chaos';
    case 'flame':
    case 'flame_crimson':
      return 'inferno';
    case 'cursed':
    case 'shadow':
      return 'cursed';
    case 'cosmic':
    case 'holy':
      return 'void';
    default:
      return 'clean';
  }
}

function templateFor(
  effect: EffectKind,
  colors: { primary: string; secondary: string; glow: string },
  weapon: CustomWeaponId,
): { origin: EffectOrigin; hold: boolean; chargeMs: number; durationMs: number; cooldownMs: number; style?: string; effectOverride?: EffectKind } {
  switch (effect) {
    case 'beam':
      return { origin: 'hand', hold: true, chargeMs: 650, durationMs: 2000, cooldownMs: 1400 };
    case 'orb':
      return { origin: 'hand', hold: true, chargeMs: 750, durationMs: 2300, cooldownMs: 1600, style: 'custom' };
    case 'lightning':
      return { origin: 'hand', hold: true, chargeMs: 600, durationMs: 2100, cooldownMs: 1300, style: 'strike' };
    case 'blast':
      return { origin: 'body', hold: true, chargeMs: 650, durationMs: 2300, cooldownMs: 1400, style: 'custom' };
    case 'shield':
      return { origin: 'hand', hold: false, chargeMs: 0, durationMs: 4500, cooldownMs: 1200, style: 'mandala' };
    case 'portal':
      return { origin: 'hand', hold: false, chargeMs: 0, durationMs: 4200, cooldownMs: 1300 };
    case 'domain':
      return { origin: 'body', hold: false, chargeMs: 0, durationMs: 6000, cooldownMs: 1800, style: 'cosmic' };
    case 'chaos':
      return { origin: 'hand', hold: true, chargeMs: 650, durationMs: 2000, cooldownMs: 1300 };
    case 'dragon':
      return { origin: 'body', hold: false, chargeMs: 0, durationMs: 4200, cooldownMs: 1400, style: 'custom' };
    case 'summon':
      return { origin: 'body', hold: false, chargeMs: 0, durationMs: 4200, cooldownMs: 1600, style: 'titan' };
    case 'clones':
      return { origin: 'body', hold: false, chargeMs: 0, durationMs: 3400, cooldownMs: 1500 };
    case 'weapon':
      return { origin: 'hand', hold: false, chargeMs: 0, durationMs: 4200, cooldownMs: 1200, style: weapon };
    case 'slash':
      return { origin: 'hand', hold: false, chargeMs: 0, durationMs: 2400, cooldownMs: 1000 };
    case 'web':
      return { origin: 'hand', hold: false, chargeMs: 0, durationMs: 2600, cooldownMs: 900 };
    case 'speed':
      return { origin: 'body', hold: false, chargeMs: 0, durationMs: 3600, cooldownMs: 1600 };
    case 'eyes':
      return { origin: 'eyes', hold: false, chargeMs: 0, durationMs: 3200, cooldownMs: 1400, style: 'custom' };
    case 'awaken':
      return { origin: 'body', hold: false, chargeMs: 0, durationMs: 4600, cooldownMs: 1600 };
    case 'armor':
      return { origin: 'body', hold: false, chargeMs: 0, durationMs: 2400, cooldownMs: 2200 };
    default:
      return { origin: 'hand', hold: false, chargeMs: 0, durationMs: 2500, cooldownMs: 1000 };
  }
}

function buildCustomAbility(input: CustomAbilityInput, index: number, colors: { primary: string; secondary: string; glow: string }, weapon: CustomWeaponId): AbilityDef {
  const catalog = CUSTOM_ABILITY_CATALOG.find((c) => c.id === input.effect) ?? CUSTOM_ABILITY_CATALOG[0];
  const t = templateFor(input.effect, colors, weapon);
  const hold = input.holdToCast ?? catalog.defaultHold;
  const g: GestureSpec = gesture(input.gesture, input.zone);
  const wave = input.effect === 'domain' || input.effect === 'shield' || input.effect === 'speed' ? 'sine' : input.effect === 'lightning' || input.effect === 'beam' ? 'sawtooth' : 'triangle';
  return ability({
    id: `custom-${input.effect}-${index}`,
    name: input.name.trim().slice(0, 36) || catalog.label,
    gesture: g,
    description: catalog.description,
    effect: input.effect,
    origin: t.origin,
    hold,
    chargeMs: t.chargeMs,
    durationMs: t.durationMs,
    cooldownMs: t.cooldownMs,
    power: 1.15,
    style: t.style,
    color: colors.glow,
    secondary: colors.secondary,
    sound: sound(120 + index * 70, 520 + index * 140, wave, { noise: input.effect === 'beam' || input.effect === 'lightning' ? 0.4 : 0.18, sub: 0.4 + index * 0.08, dur: hold ? 1.4 : 1.8, tremolo: input.effect === 'speed' || input.effect === 'lightning' ? 14 : undefined }),
  });
}

export function buildCustomCharacter(input: Partial<CustomCharacterInput> = {}): CharacterDef {
  const merged: CustomCharacterInput = {
    ...DEFAULT_CUSTOM_CHARACTER,
    ...input,
    colors: { ...DEFAULT_CUSTOM_CHARACTER.colors, ...(input.colors ?? {}) },
    transformation: { ...DEFAULT_CUSTOM_CHARACTER.transformation, ...(input.transformation ?? {}) },
    abilities: (input.abilities ?? DEFAULT_CUSTOM_CHARACTER.abilities).slice(0, 3),
  };
  const primary = sanitizeColor(merged.colors.primary, DEFAULT_CUSTOM_CHARACTER.colors.primary);
  const secondary = sanitizeColor(merged.colors.secondary, DEFAULT_CUSTOM_CHARACTER.colors.secondary);
  const glow = sanitizeColor(merged.colors.glow, DEFAULT_CUSTOM_CHARACTER.colors.glow);
  const hairColor = sanitizeColor(merged.hairColor, DEFAULT_CUSTOM_CHARACTER.hairColor);
  const colors = palette(primary, secondary, glow, '#060810');
  const mask = CUSTOM_MASKS.some((m) => m.id === merged.mask) ? merged.mask : 'visor';
  const hair = CUSTOM_HAIRSTYLES.some((h) => h.id === merged.hairStyle) ? merged.hairStyle : 'spiky';
  const armor = CUSTOM_ARMORS.some((a) => a.id === merged.armor) ? merged.armor : 'gojo';
  const weapon = CUSTOM_WEAPONS.some((w) => w.id === merged.weapon) ? merged.weapon : 'none';
  const aura = (CUSTOM_AURAS.some((a) => a.id === merged.aura) ? merged.aura : 'cosmic') as AuraStyle;
  const abilities = (merged.abilities.length ? merged.abilities : DEFAULT_CUSTOM_CHARACTER.abilities)
    .slice(0, 3)
    .map((a, i) => buildCustomAbility(a, i, { primary, secondary, glow }, weapon));

  const id = merged.id && /^custom-[a-z0-9-]+$/.test(merged.id) ? merged.id : `custom-${Date.now().toString(36)}`;
  const style = ['armor', 'mask', 'aura', 'hair', 'eyes', 'cloak', 'hat', 'lightning', 'flame', 'void', 'tech'].includes(merged.transformation.style)
    ? merged.transformation.style
    : 'aura';

  const name = (merged.name ?? '').trim().slice(0, 28) || 'Unnamed Legend';
  const title = (merged.title ?? '').trim().slice(0, 48) || 'Architect of the Unknown';
  const transformName = (merged.transformation.name ?? '').trim().toUpperCase().slice(0, 32) || 'STELLAR ASCENSION';
  const transformTagline = (merged.transformation.tagline ?? '').trim().slice(0, 90) || 'A new universe answers your call.';

  return {
    id,
    name,
    universe: 'custom',
    title,
    bio: 'A custom multiverse legend forged in the MULTIVERSE X laboratory.',
    colors,
    art: {
      head: `custom:${mask}:${hair}:${hairColor}`,
      body: armor,
      aura,
      eyes: 'glow',
      weapon: weapon === 'none' ? undefined : (weapon as WeaponKind),
      grade: gradeForAura(aura),
      background: backgroundForAura(aura),
      particles: aura === 'speed' ? 'lightning' : aura === 'cosmic' || aura === 'holy' ? 'stars' : aura === 'chaos' ? 'petals' : 'motes',
      summon: 'titan',
    },
    transformation: {
      name: transformName,
      tagline: transformTagline,
      style: style as TransformStyle,
      durationMs: style === 'tech' ? 2600 : style === 'armor' ? 2200 : 1700,
      sound: sound(92, 420, aura === 'electric' || aura === 'tech' ? 'sawtooth' : 'triangle', { noise: 0.3, sub: 0.6, dur: 1.9, tremolo: aura === 'speed' ? 20 : 6 }),
    },
    abilities,
    quote: 'Every universe begins with a single spark.',
    custom: true,
  };
}

