/* MULTIVERSE X — shared type system
 * Everything in the engine is driven by declarative CharacterDefinition objects,
 * so new universes/characters can be added without touching the renderer.
 */

export type UniverseId =
  | 'marvel'
  | 'dc'
  | 'dragonball'
  | 'naruto'
  | 'jujutsu'
  | 'demonslayer'
  | 'onepiece'
  | 'custom';

export type BuiltinUniverseId = Exclude<UniverseId, 'custom'>;

export type HandSign =
  | 'open_palm'
  | 'fist'
  | 'peace'
  | 'point'
  | 'rock'
  | 'thumb_up'
  | 'pinch'
  | 'claw'
  | 'three'
  | 'shaka'
  | 'finger_cross'
  | 'two_palms';

export type GestureZone = 'any' | 'raised' | 'near_face' | 'center';

export interface GestureSpec {
  /** Base hand sign. */
  sign: HandSign | 'automatic';
  /** Optional spatial qualifier, relative to pose shoulders / face. */
  zone?: GestureZone;
  /** Human readable instruction shown in the ability wheel. */
  label: string;
}

export type EffectKind =
  | 'orb'
  | 'beam'
  | 'lightning'
  | 'portal'
  | 'shield'
  | 'domain'
  | 'weapon'
  | 'speed'
  | 'web'
  | 'chaos'
  | 'armor'
  | 'blast'
  | 'eyes'
  | 'summon'
  | 'slash'
  | 'dragon'
  | 'awaken'
  | 'clones';

export type EffectOrigin = 'hand' | 'both_hands' | 'eyes' | 'chest' | 'body' | 'wand';

export type AuraStyle =
  | 'flame'
  | 'electric'
  | 'holy'
  | 'chaos'
  | 'cosmic'
  | 'speed'
  | 'water'
  | 'cursed'
  | 'shadow'
  | 'tech'
  | 'flame_blue'
  | 'flame_crimson';

export type TransformStyle =
  | 'armor'
  | 'mask'
  | 'aura'
  | 'hair'
  | 'eyes'
  | 'cloak'
  | 'hat'
  | 'lightning'
  | 'flame'
  | 'void'
  | 'tech';

export type GradeStyle =
  | 'clean'
  | 'marvel'
  | 'dark'
  | 'anime'
  | 'dragonball'
  | 'naruto'
  | 'cursed'
  | 'demon'
  | 'pirate'
  | 'detective'
  | 'void'
  | 'inferno'
  | 'chaos';

export type DomainStyle = 'void' | 'shrine' | 'detective' | 'chaos' | 'inferno' | 'cosmic' | 'purgatory';

export type WeaponKind =
  | 'stormbreaker'
  | 'scepter'
  | 'gauntlet'
  | 'ring'
  | 'katana'
  | 'claws'
  | 'gunbai'
  | 'trident';

export interface SoundSpec {
  /** Oscillator start / end frequency (Hz). */
  f: number;
  to: number;
  wave: OscillatorType;
  /** 0..1 amount of filtered noise layer. */
  noise?: number;
  /** 0..1 sub-bass layer. */
  sub?: number;
  /** Duration in seconds (defaults to a value derived from the effect). */
  dur?: number;
  /** Optional rhythmic tremolo in Hz. */
  tremolo?: number;
}

export interface AbilityDef {
  id: string;
  name: string;
  gesture: GestureSpec;
  description: string;
  effect: EffectKind;
  origin?: EffectOrigin;
  /** Charge-to-release ability. Hold the gesture to charge, release to fire. */
  holdToCast?: boolean;
  chargeMs?: number;
  durationMs: number;
  cooldownMs?: number;
  /** Visual intensity 0.5..1.5. */
  power?: number;
  color?: string;
  secondary?: string;
  /** Variant selector interpreted by the matching effect renderer. */
  style?: string;
  sound: SoundSpec;
}

export interface CharacterArt {
  head: string;
  body: string;
  aura: AuraStyle;
  eyes: 'glow' | 'none';
  weapon?: WeaponKind;
  grade: GradeStyle;
  background: 'tint' | 'void' | 'domain' | 'speed' | 'storm' | 'inferno' | 'cosmic' | 'detective';
  /** Ambient particle behaviour. */
  particles: 'embers' | 'sparks' | 'motes' | 'petals' | 'ash' | 'stars' | 'lightning';
  summon?: string;
}

export interface CharacterPalette {
  primary: string;
  secondary: string;
  glow: string;
  dark: string;
}

export interface CharacterSoundTheme {
  wave: OscillatorType;
  f: number;
  noise: number;
  sub: number;
}

export interface TransformationDef {
  name: string;
  tagline: string;
  durationMs: number;
  style: TransformStyle;
  sound: SoundSpec;
}

export interface CharacterDef {
  id: string;
  name: string;
  universe: UniverseId;
  title: string;
  bio: string;
  colors: CharacterPalette;
  art: CharacterArt;
  transformation: TransformationDef;
  abilities: AbilityDef[];
  quote: string;
  custom?: boolean;
}

export interface UniverseDef {
  id: UniverseId;
  name: string;
  subtitle: string;
  color: string;
  glyph: string;
}

/** Live tracking output consumed by the rendering + gesture layers. */
export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface HandFrame {
  /** Raw (unmirrored) normalized landmarks, 21 points. */
  landmarks: Vec3[];
  world: Vec3[];
  label: 'Left' | 'Right' | 'Unknown';
  sign: HandSign | 'none';
  /** Wrist position. */
  wrist: Vec3;
  palm: Vec3;
  indexTip: Vec3;
  thumbTip: Vec3;
  fingers: [boolean, boolean, boolean, boolean, boolean];
  /** Wrist → middle finger MCP direction in raw normalized coordinates. */
  dir: { x: number; y: number };
  /** Raised above shoulder / upper frame. */
  raised: boolean;
  nearFace: boolean;
  center: boolean;
}

export interface FaceFrame {
  landmarks: Vec3[];
  blendshapes: Record<string, number>;
  center: Vec3;
  bbox: { minX: number; minY: number; maxX: number; maxY: number; width: number; height: number };
  roll: number;
  leftEye: Vec3;
  rightEye: Vec3;
  mouthOpen: number;
  smile: number;
  present: boolean;
}

export interface PoseFrame {
  landmarks: Vec3[];
  leftShoulder: Vec3;
  rightShoulder: Vec3;
  leftHip: Vec3;
  rightHip: Vec3;
  chest: Vec3;
  shoulderWidth: number;
  bodyHeight: number;
  lean: number;
  present: boolean;
}

export interface TrackingFrame {
  timestamp: number;
  face: FaceFrame;
  hands: HandFrame[];
  pose: PoseFrame;
  mask: Float32Array | null;
  maskSize: number;
  maskUpdated: boolean;
  /** Identifies hands by index so runtime cast state stays attached. */
  raw: {
    face: boolean;
    hands: number;
    pose: boolean;
    segmentation: boolean;
  };
}

export interface TrackerStatus {
  face: 'idle' | 'loading' | 'ready' | 'error';
  hands: 'idle' | 'loading' | 'ready' | 'error';
  pose: 'idle' | 'loading' | 'ready' | 'error';
  segmentation: 'idle' | 'loading' | 'ready' | 'error';
  delegate: 'GPU' | 'CPU' | 'unknown';
  errors: string[];
}

export type QualityPreset = 'performance' | 'balanced' | 'cinematic' | 'auto';

export interface EngineSettings {
  quality: QualityPreset;
  mirror: boolean;
  trackingEnabled: boolean;
  segmentationEnabled: boolean;
  showSkeleton: boolean;
  showHud: boolean;
  soundEnabled: boolean;
  volume: number;
  sfxVolume: number;
  targetFps: number;
  backgroundFx: boolean;
  mirrorMeet: boolean;
}

export const DEFAULT_SETTINGS: EngineSettings = {
  quality: 'auto',
  mirror: true,
  trackingEnabled: true,
  segmentationEnabled: true,
  showSkeleton: false,
  showHud: true,
  soundEnabled: true,
  volume: 0.75,
  sfxVolume: 0.8,
  targetFps: 30,
  backgroundFx: true,
  mirrorMeet: false,
};

export interface EngineStats {
  fps: number;
  processMs: number;
  trackingMs: number;
  renderMs: number;
  width: number;
  height: number;
  quality: 'performance' | 'balanced' | 'cinematic';
  frames: number;
  dropped: number;
}

export interface AbilityRuntimeState {
  index: number;
  id: string;
  phase: 'idle' | 'charge' | 'active';
  progress: number;
  active: boolean;
  cooldown: number;
}

export interface AbilityWheelState {
  abilities: AbilityRuntimeState[];
  lastEvent?: string;
}

export interface MeetConfig {
  enabled: boolean;
  characterId: string;
  customCharacter?: CharacterDef | null;
  quality: QualityPreset;
  mirror: boolean;
  backgroundFx: boolean;
  segmentationEnabled: boolean;
  showSkeleton: boolean;
  stamp: number;
}

export const APP_NAME = 'MULTIVERSE X';
export const STORAGE_KEYS = {
  settings: 'mvx_settings',
  meetConfig: 'mvx_meet_config',
  customCharacters: 'mvx_custom_characters',
  selectedCharacter: 'mvx_selected_character',
  studioSession: 'mvx_studio_session',
} as const;
