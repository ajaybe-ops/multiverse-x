import type {
  AbilityDef,
  AuraStyle,
  CharacterArt,
  CharacterDef,
  CharacterPalette,
  CharacterSoundTheme,
  EffectKind,
  EffectOrigin,
  GestureSpec,
  GestureZone,
  HandSign,
  SoundSpec,
  TransformStyle,
  UniverseDef,
  UniverseId,
} from '../engine/types';

export const UNIVERSES: UniverseDef[] = [
  { id: 'marvel', name: 'Marvel', subtitle: 'Avengers: Doomsday', color: '#ed1d24', glyph: 'M' },
  { id: 'dc', name: 'DC', subtitle: 'DC Universe', color: '#2f7bff', glyph: 'DC' },
  { id: 'dragonball', name: 'Dragon Ball', subtitle: 'Z / Super / GT', color: '#ff9d1f', glyph: 'DB' },
  { id: 'naruto', name: 'Naruto', subtitle: 'Shinobi World', color: '#ff7a18', glyph: 'NR' },
  { id: 'jujutsu', name: 'Jujutsu Kaisen', subtitle: 'Cursed Energy', color: '#7b5cff', glyph: 'JK' },
  { id: 'demonslayer', name: 'Demon Slayer', subtitle: 'Taisho Era', color: '#21c58b', glyph: 'DS' },
  { id: 'onepiece', name: 'One Piece', subtitle: 'Grand Line', color: '#ffcc33', glyph: 'OP' },
  { id: 'custom', name: 'Custom', subtitle: 'Your Multiverse', color: '#ff4fd8', glyph: 'MX' },
];

export const UNIVERSE_MAP: Record<UniverseId, UniverseDef> = Object.fromEntries(
  UNIVERSES.map((u) => [u.id, u]),
) as Record<UniverseId, UniverseDef>;

const ZONE_LABELS: Record<GestureZone, (base: string) => string> = {
  any: (b) => b,
  raised: (b) => `Raised ${b.toLowerCase()}`,
  near_face: (b) => `${b} near face`,
  center: (b) => `${b} at chest`,
};

const SIGN_LABELS: Record<HandSign | 'automatic', string> = {
  open_palm: 'Open palm',
  fist: 'Closed fist',
  peace: 'Two-finger peace sign',
  point: 'Pointing finger',
  rock: 'Horn sign (index + pinky)',
  thumb_up: 'Thumbs up',
  pinch: 'Pinch / OK sign',
  claw: 'Clawed hand',
  three: 'Three fingers up',
  shaka: 'Hang-loose sign',
  finger_cross: 'Two-finger seal (both hands)',
  two_palms: 'Both palms raised',
  automatic: 'Automatic',
};

const SIGN_BASE: Record<HandSign | 'automatic', string> = {
  open_palm: 'Open palm',
  fist: 'Fist',
  peace: 'Peace sign',
  point: 'Pointing finger',
  rock: 'Horn sign',
  thumb_up: 'Thumb up',
  pinch: 'Pinch sign',
  claw: 'Clawed hand',
  three: 'Three fingers',
  shaka: 'Hang-loose sign',
  finger_cross: 'Two-finger seal',
  two_palms: 'Both palms',
  automatic: 'Automatic',
};

export function gesture(sign: HandSign | 'automatic', zone: GestureZone = 'any'): GestureSpec {
  if (sign === 'finger_cross' || sign === 'two_palms' || sign === 'automatic') {
    return { sign, zone: 'any', label: SIGN_LABELS[sign] };
  }
  const label = zone === 'any' ? SIGN_LABELS[sign] : ZONE_LABELS[zone](SIGN_BASE[sign]);
  return { sign, zone, label };
}

export interface AbilityInput {
  id: string;
  name: string;
  gesture: GestureSpec;
  description: string;
  effect: EffectKind;
  origin?: EffectOrigin;
  hold?: boolean;
  chargeMs?: number;
  durationMs?: number;
  cooldownMs?: number;
  power?: number;
  color?: string;
  secondary?: string;
  style?: string;
  sound: SoundSpec;
}

export function ability(input: AbilityInput): AbilityDef {
  const hold = Boolean(input.hold);
  return {
    id: input.id,
    name: input.name,
    gesture: input.gesture,
    description: input.description,
    effect: input.effect,
    origin: input.origin ?? defaultOrigin(input.effect),
    holdToCast: hold,
    chargeMs: hold ? input.chargeMs ?? 650 : 0,
    durationMs: input.durationMs ?? defaultDuration(input.effect),
    cooldownMs: input.cooldownMs ?? (hold ? 1500 : 1100),
    power: input.power ?? 1,
    color: input.color,
    secondary: input.secondary,
    style: input.style,
    sound: {
      ...input.sound,
      dur: input.sound.dur ?? (hold ? 1.1 : 1.4),
    },
  };
}

function defaultOrigin(effect: EffectKind): EffectOrigin {
  switch (effect) {
    case 'beam':
    case 'orb':
    case 'lightning':
    case 'portal':
    case 'shield':
    case 'web':
    case 'slash':
    case 'dragon':
      return 'hand';
    case 'eyes':
      return 'eyes';
    case 'domain':
    case 'speed':
    case 'clones':
    case 'summon':
      return 'body';
    default:
      return 'body';
  }
}

function defaultDuration(effect: EffectKind): number {
  switch (effect) {
    case 'domain':
      return 6000;
    case 'awaken':
      return 4400;
    case 'summon':
      return 4500;
    case 'speed':
      return 3500;
    case 'shield':
    case 'portal':
      return 4000;
    case 'armor':
      return 2400;
    case 'weapon':
      return 4500;
    case 'clones':
      return 3200;
    default:
      return 2400;
  }
}

export function palette(primary: string, secondary: string, glow: string, dark?: string): CharacterPalette {
  return { primary, secondary, glow, dark: dark ?? '#070a12' };
}

export function sound(
  f: number,
  to: number,
  wave: OscillatorType = 'sine',
  extra: Partial<SoundSpec> = {},
): SoundSpec {
  return { f, to, wave, ...extra };
}

interface CharacterInput {
  id: string;
  name: string;
  universe: UniverseId;
  title: string;
  bio: string;
  colors: CharacterPalette;
  art: Partial<CharacterArt> & Pick<CharacterArt, 'head' | 'body' | 'aura'>;
  transformName: string;
  transformTagline: string;
  transformStyle: TransformStyle;
  transformSound: SoundSpec;
  abilities: AbilityDef[];
  quote: string;
  soundTheme?: CharacterSoundTheme;
}

export function defineCharacter(input: CharacterInput): CharacterDef {
  const durationByStyle: Record<TransformStyle, number> = {
    tech: 2600,
    armor: 2200,
    mask: 1700,
    aura: 1500,
    hair: 1500,
    eyes: 1400,
    cloak: 1600,
    hat: 1100,
    lightning: 1700,
    flame: 1600,
    void: 1900,
  };
  return {
    id: input.id,
    name: input.name,
    universe: input.universe,
    title: input.title,
    bio: input.bio,
    colors: input.colors,
    art: {
      eyes: 'glow',
      grade: 'clean',
      background: 'tint',
      particles: 'motes',
      ...input.art,
    },
    transformation: {
      name: input.transformName,
      tagline: input.transformTagline,
      style: input.transformStyle,
      durationMs: durationByStyle[input.transformStyle],
      sound: input.transformSound,
    },
    abilities: input.abilities,
    quote: input.quote,
  };
}

export function auraStyleFor(style: string): AuraStyle {
  switch (style) {
    case 'electric':
    case 'holy':
    case 'chaos':
    case 'cosmic':
    case 'speed':
    case 'water':
    case 'cursed':
    case 'shadow':
    case 'tech':
    case 'flame_blue':
    case 'flame_crimson':
    case 'flame':
      return style;
    default:
      return 'flame';
  }
}
