/* Per-fighter overlay scene: procedural character art anchored to MediaPipe tracking,
 * ambient aura particles, skeleton debug overlay and all 18 ability effect runtimes.
 * The orthographic camera uses view pixels with Y pointing DOWN (top = 0).
 */
import * as THREE from 'three';
import type {
  AbilityDef,
  CharacterDef,
  CharacterPalette,
  DomainStyle,
  EffectKind,
  HandFrame,
  TrackingFrame,
  Vec3,
} from './types';
import {
  ART_FACE,
  BODY_ART,
  getBodyCanvas,
  getFxCanvas,
  getHeadCanvas,
  getSummonCanvas,
  getWeaponCanvas,
} from './art';
import {
  ParticlePool,
  Ribbon,
  brighten,
  canvasTexture,
  fxTexture,
  hexToRgb,
  jaggedLine,
  mixRgb,
} from './fx-utils';
import { BEAM_FRAG, FX_VERT, PORTAL_FRAG, RING_FRAG, SLASH_FRAG } from './shaders';

export interface Vec2 {
  x: number;
  y: number;
}

export interface Anchors {
  hand: Vec2;
  handIndex: number;
  hands: Vec2[];
  eyes: Vec2;
  leftEye: Vec2;
  rightEye: Vec2;
  chest: Vec2;
  body: Vec2;
  bodyCenterX: number;
  center: Vec2;
  shoulderWidth: number;
  faceWidth: number;
  eyeDistPx: number;
  roll: number;
  facePresent: boolean;
  bodyPresent: boolean;
}

export interface SceneMods {
  domain: number;
  domainMode: number;
  speed: number;
  speedColor: string;
  weaponForce: boolean;
  summon: number;
  summonKind: string;
  auraBoost: number;
  tally: number;
  artReveal: number;
  charging: number;
  chargeColor: string;
  domainStyleOverride?: DomainStyle;
}

const AFTERIMAGE_TEX = () => canvasTexture('afterimage', getFxCanvas('afterimage'));
const WEAPON_KINDS = new Set(['stormbreaker', 'scepter', 'gauntlet', 'ring', 'katana', 'claws', 'gunbai', 'trident']);

function makePlane(tex: THREE.Texture, opacity: number, additive = false): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity,
    depthTest: false,
    depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    toneMapped: false,
    side: THREE.DoubleSide,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
  m.frustumCulled = false;
  return m;
}

function makeGlow(color: string, opacity = 1): THREE.Sprite {
  const mat = new THREE.SpriteMaterial({
    map: fxTexture('glow'),
    color,
    transparent: true,
    opacity,
    depthTest: false,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  const s = new THREE.Sprite(mat);
  s.frustumCulled = false;
  return s;
}

function makeImg(kind: Parameters<typeof fxTexture>[0], color: string, opacity = 1): THREE.Sprite {
  const mat = new THREE.SpriteMaterial({
    map: fxTexture(kind),
    color,
    transparent: true,
    opacity,
    depthTest: false,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  const s = new THREE.Sprite(mat);
  s.frustumCulled = false;
  return s;
}

function shaderPlane(frag: string, uniforms: Record<string, { value: unknown }>, renderOrder: number): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({
    vertexShader: FX_VERT,
    fragmentShader: frag,
    uniforms: uniforms as THREE.ShaderMaterialParameters['uniforms'],
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = renderOrder;
  return mesh;
}

function disposeObj(obj: THREE.Object3D): void {
  obj.traverse((o) => {
    const anyO = o as unknown as { geometry?: THREE.BufferGeometry; material?: THREE.Material | THREE.Material[] };
    anyO.geometry?.dispose?.();
    if (Array.isArray(anyO.material)) anyO.material.forEach((m) => m.dispose());
    else if (anyO.material && !(anyO.material as THREE.SpriteMaterial).map?.userData?.shared) anyO.material.dispose?.();
  });
}

function toPx(p: Vec3 | undefined, w: number, h: number, mirror: boolean, fallback: Vec2): Vec2 {
  if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return fallback;
  const nx = mirror ? 1 - p.x : p.x;
  return { x: nx * w, y: p.y * h };
}

function clamp(v: number, a: number, b: number): number {
  return Math.max(a, Math.min(b, v));
}

const easeOut = (t: number) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
const easeInOut = (t: number) => {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
};

export function computeAnchors(frame: TrackingFrame | null, w: number, h: number, mirror: boolean): Anchors {
  const cx = w / 2;
  const face = frame?.face;
  const pose = frame?.pose;
  const hands = frame?.hands ?? [];

  let bodyCenterX = cx;
  let shoulderY = h * 0.64;
  let shoulderWidth = w * 0.36;
  let bodyPresent = false;
  if (pose?.present) {
    const ls = toPx(pose.leftShoulder, w, h, mirror, { x: cx - w * 0.12, y: shoulderY });
    const rs = toPx(pose.rightShoulder, w, h, mirror, { x: cx + w * 0.12, y: shoulderY });
    bodyCenterX = (ls.x + rs.x) / 2;
    shoulderY = (ls.y + rs.y) / 2;
    shoulderWidth = clamp(Math.hypot(rs.x - ls.x, rs.y - ls.y), w * 0.16, w * 0.72);
    bodyPresent = true;
  } else if (face?.present) {
    const fc = toPx(face.center, w, h, mirror, { x: cx, y: h * 0.4 });
    bodyCenterX = fc.x;
    shoulderY = fc.y + face.bbox.height * h * 1.35;
    shoulderWidth = clamp(face.bbox.width * w * 2.35, w * 0.2, w * 0.62);
  }
  const chestY = shoulderY + h * 0.115;
  const chest = pose?.present
    ? toPx(pose.chest, w, h, mirror, { x: bodyCenterX, y: chestY })
    : { x: bodyCenterX, y: shoulderY + h * 0.14 };

  const facePresent = Boolean(face?.present);
  const le = facePresent
    ? toPx(face!.leftEye, w, h, mirror, { x: bodyCenterX - w * 0.05, y: h * 0.38 })
    : { x: bodyCenterX - shoulderWidth * 0.2, y: shoulderY - h * 0.22 };
  const re = facePresent
    ? toPx(face!.rightEye, w, h, mirror, { x: bodyCenterX + w * 0.05, y: h * 0.38 })
    : { x: bodyCenterX + shoulderWidth * 0.2, y: shoulderY - h * 0.22 };
  const eyeDistPx = Math.max(8, Math.hypot(re.x - le.x, re.y - le.y));
  const eyes = { x: (le.x + re.x) / 2, y: (le.y + re.y) / 2 };
  // When no face is detected we synthesize a face width from the shoulder width so the
  // fallback avatar keeps realistic human proportions (adult head ≈ 0.4 × shoulder width).
  const faceWidth = facePresent ? face!.bbox.width * w : shoulderWidth * 0.3;

  const handPts = hands.map((hd) => toPx(hd.palm, w, h, mirror, { x: bodyCenterX, y: h * 0.5 }));
  let hand: Vec2 = handPts[0] ?? { x: bodyCenterX + shoulderWidth * 0.45, y: shoulderY + h * 0.16 };
  let handIndex = handPts.length ? 0 : -1;
  // Prefer a raised hand as the "main" casting hand.
  if (hands.length) {
    const ri = hands.findIndex((hd) => hd.raised);
    if (ri >= 0) {
      hand = handPts[ri];
      handIndex = ri;
    }
  }

  let roll = 0;
  if (facePresent) {
    roll = Math.atan2(re.y - le.y, re.x - le.x);
  } else if (pose?.lean !== undefined && bodyPresent) {
    roll = Math.atan2(pose.rightShoulder.y - pose.leftShoulder.y, Math.abs(pose.rightShoulder.x - pose.leftShoulder.x) || 1);
    if (pose.rightShoulder.x < pose.leftShoulder.x) roll = -roll;
  }

  return {
    hand,
    handIndex,
    hands: handPts,
    eyes,
    leftEye: le,
    rightEye: re,
    chest,
    body: { x: bodyCenterX, y: shoulderY },
    bodyCenterX,
    center: { x: cx, y: h / 2 },
    shoulderWidth,
    faceWidth,
    eyeDistPx,
    roll,
    facePresent,
    bodyPresent,
  };
}

export interface FxInstance {
  def: AbilityDef;
  kind: EffectKind;
  age: number;
  duration: number;
  power: number;
  handIndex: number;
  color: string;
  secondary: string;
  update: (age: number, dt: number, anchors: Anchors, w: number, h: number, time: number) => void;
  root: THREE.Group;
}

export class FxScene {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.OrthographicCamera(0, 1280, 0, 720, -1000, 1000);
  w = 1280;
  h = 720;
  time = 0;
  frame: TrackingFrame | null = null;
  anchors: Anchors;
  def: CharacterDef | null = null;
  mods: SceneMods = {
    domain: 0,
    domainMode: 0,
    speed: 0,
    speedColor: '#ffe066',
    weaponForce: false,
    summon: 0,
    summonKind: 'titan',
    auraBoost: 0,
    tally: 0,
    artReveal: 0,
    charging: 0,
    chargeColor: '#ffffff',
  };

  private readonly bodyMesh: THREE.Mesh;
  private readonly headMesh: THREE.Mesh;
  private readonly weaponMesh: THREE.Mesh;
  private readonly summonMesh: THREE.Mesh;
  private readonly bodyGlow: THREE.Sprite;
  private readonly eyeGlowL: THREE.Sprite;
  private readonly eyeGlowR: THREE.Sprite;
  private readonly chargeGlow: THREE.Sprite;
  private readonly chargeRing: THREE.Sprite;
  private readonly domainBig: THREE.Sprite;
  private readonly weaponTexKey = new WeakMap<THREE.Material, string>();
  private particles: ParticlePool;
  private effects: FxInstance[] = [];
  private clashFx: Array<{ age: number; duration: number; root: THREE.Group; update: (age: number, time: number) => void }> = [];
  private skeleton: THREE.LineSegments;
  private skelGeo: THREE.BufferGeometry;
  private skelPos: Float32Array;
  private ambientAcc = 0;
  private chargeAngle = 0;

  constructor(maxParticles = 520) {
    this.camera = new THREE.OrthographicCamera(0, this.w, 0, this.h, -1000, 1000);
    this.anchors = computeAnchors(null, this.w, this.h, true);

    this.bodyGlow = makeGlow('#ffffff', 0);
    this.bodyGlow.renderOrder = 2;
    this.bodyMesh = makePlane(canvasTexture('blank', makeBlank()), 0);
    this.bodyMesh.renderOrder = 3;
    this.headMesh = makePlane(canvasTexture('blank', makeBlank()), 0);
    this.headMesh.renderOrder = 4;
    this.weaponMesh = makePlane(canvasTexture('blank', makeBlank()), 0);
    this.weaponMesh.renderOrder = 5;
    this.summonMesh = makePlane(canvasTexture('blank', makeBlank()), 0);
    this.summonMesh.renderOrder = 1;
    this.eyeGlowL = makeGlow('#ffffff', 0);
    this.eyeGlowL.renderOrder = 6;
    this.eyeGlowR = makeGlow('#ffffff', 0);
    this.eyeGlowR.renderOrder = 6;
    this.chargeGlow = makeGlow('#ffffff', 0);
    this.chargeGlow.renderOrder = 7;
    this.chargeRing = makeImg('ring', '#ffffff', 0);
    this.chargeRing.renderOrder = 7;
    this.domainBig = makeImg('mandala', '#ffffff', 0);
    this.domainBig.renderOrder = 0;

    this.scene.add(
      this.domainBig,
      this.summonMesh,
      this.bodyGlow,
      this.bodyMesh,
      this.headMesh,
      this.weaponMesh,
      this.eyeGlowL,
      this.eyeGlowR,
      this.chargeGlow,
      this.chargeRing,
    );

    this.particles = new ParticlePool(maxParticles);
    this.scene.add(this.particles.points);

    this.skelPos = new Float32Array(220 * 3);
    this.skelGeo = new THREE.BufferGeometry();
    this.skelGeo.setAttribute('position', new THREE.BufferAttribute(this.skelPos, 3));
    const skelMat = new THREE.LineBasicMaterial({
      color: '#5ff5ff',
      transparent: true,
      opacity: 0.75,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    this.skeleton = new THREE.LineSegments(this.skelGeo, skelMat);
    this.skeleton.frustumCulled = false;
    this.skeleton.renderOrder = 30;
    this.skeleton.visible = false;
    this.scene.add(this.skeleton);
  }

  setSize(w: number, h: number): void {
    this.w = Math.max(2, Math.round(w));
    this.h = Math.max(2, Math.round(h));
    this.camera.left = 0;
    this.camera.right = this.w;
    this.camera.top = 0;
    this.camera.bottom = this.h;
    this.camera.updateProjectionMatrix();
    if (!this.frame) this.anchors = computeAnchors(null, this.w, this.h, true);
  }

  setCharacter(def: CharacterDef | null): void {
    this.def = def;
    if (!def) {
      this.clearEffects();
      return;
    }
    const p = def.colors;
    const bodyTex = canvasTexture(`body:${def.art.body}:${p.primary}${p.secondary}${p.glow}`, getBodyCanvas(def.art.body, p));
    const headTex = canvasTexture(`head:${def.art.head}:${p.primary}${p.secondary}${p.glow}`, getHeadCanvas(def.art.head, p));
    (this.bodyMesh.material as THREE.MeshBasicMaterial).map = bodyTex;
    (this.headMesh.material as THREE.MeshBasicMaterial).map = headTex;
    if (def.art.weapon) {
      const wTex = canvasTexture(`weapon:${def.art.weapon}:${p.primary}${p.secondary}${p.glow}`, getWeaponCanvas(def.art.weapon, p));
      (this.weaponMesh.material as THREE.MeshBasicMaterial).map = wTex;
    }
    (this.bodyMesh.material as THREE.MeshBasicMaterial).needsUpdate = true;
    (this.headMesh.material as THREE.MeshBasicMaterial).needsUpdate = true;
    (this.weaponMesh.material as THREE.MeshBasicMaterial).needsUpdate = true;
    (this.summonMesh.material as THREE.MeshBasicMaterial).map = canvasTexture(
      `summon:${def.art.summon ?? 'titan'}:${p.primary}${p.secondary}${p.glow}`,
      getSummonCanvas(def.art.summon ?? 'titan', p),
    );
    (this.summonMesh.material as THREE.MeshBasicMaterial).needsUpdate = true;
    this.particles.clear();
    this.clearEffects();
  }

  clearEffects(): void {
    for (const e of this.effects) {
      this.scene.remove(e.root);
      disposeObj(e.root);
    }
    this.effects = [];
    for (const c of this.clashFx) {
      this.scene.remove(c.root);
      disposeObj(c.root);
    }
    this.clashFx = [];
  }

  /** Full-frame cinematic clash burst rendered by the shared overlay scene. */
  spawnClash(cx: number, cy: number, colorA: string, colorB: string, power = 1): void {
    const root = new THREE.Group();
    this.scene.add(root);
    const addS = (kind: Parameters<typeof fxTexture>[0] | 'glow', color: string, opacity: number, order: number): THREE.Sprite => {
      const s = kind === 'glow' ? makeGlow(color, opacity) : makeImg(kind, color, opacity);
      s.renderOrder = order;
      root.add(s);
      return s;
    };
    const core = addS('glow', '#ffffff', 0.95, 40);
    const a1 = addS('glow', colorA, 0.85, 38);
    const b1 = addS('glow', colorB, 0.85, 38);
    const ring1 = addS('ring', '#ffffff', 0.95, 41);
    const ring2 = addS('ring', colorA, 0.85, 41);
    const ring3 = addS('ring', colorB, 0.85, 41);
    const sig = addS('mandala', '#ffe6a8', 0.7, 37);
    const cA = hexToRgb(colorA);
    const cB = hexToRgb(colorB);
    const pal: Array<[number, number, number]> = [cA, cB, [1, 1, 1], mixRgb(cA, cB, 0.5), [1, 0.86, 0.45]];
    const base = Math.max(this.w, this.h) * 0.5 * power;
    let lastEmit = 0;
    const duration = 1900;
    const update = (age: number, time: number) => {
      const t = clamp(age / duration, 0, 1);
      const env = Math.min(1, t * 12) * Math.pow(1 - t, 1.4);
      const r = base * (0.06 + easeOut(t) * 0.85);
      core.position.set(cx, cy, 3);
      core.scale.set(r * 1.25, r * 1.25, 1);
      core.material.opacity = env * 0.95;
      a1.position.set(cx - r * 0.22, cy, 2.9);
      a1.scale.set(r * 1.35, r * 1.35, 1);
      a1.material.opacity = env * 0.7;
      b1.position.set(cx + r * 0.22, cy, 2.9);
      b1.scale.set(r * 1.35, r * 1.35, 1);
      b1.material.opacity = env * 0.7;
      for (const [spr, sc, rot] of [
        [ring1, 1.35, 0],
        [ring2, 1.7, 0.9],
        [ring3, 2.05, -0.6],
      ] as const) {
        spr.position.set(cx, cy, 3.1);
        spr.scale.set(r * sc * 2, r * sc * 2, 1);
        (spr.material as THREE.SpriteMaterial).rotation = rot + time * 0.25;
        (spr.material as THREE.SpriteMaterial).opacity = env * 0.85;
      }
      sig.position.set(cx, cy, 2.8);
      sig.scale.set(r * 3.2, r * 3.2, 1);
      sig.material.rotation = time * 0.9;
      sig.material.opacity = env * 0.65;
      if (age - lastEmit > 26 && t < 0.75) {
        lastEmit = age;
        this.particles.burst(cx, cy, 14, pal, { speed: 560 * power, life: 0.95, size: Math.max(10, this.h * 0.026), drag: 1.9 });
        // opposing streams from each side of the clash
        for (let i = 0; i < 5; i++) {
          const yy = cy + (Math.random() - 0.5) * this.h * 0.28;
          const c = i % 2 ? cA : cB;
          const sgn = i % 2 ? -1 : 1;
          this.particles.spawn({
            x: cx + sgn * this.w * 0.42,
            y: yy,
            vx: -sgn * this.w * (0.9 + Math.random() * 0.5),
            vy: (Math.random() - 0.5) * 160,
            life: 0.5,
            size: Math.max(9, this.h * 0.022),
            color: c,
            drag: 0.7,
          });
        }
      }
    };
    this.clashFx.push({ age: 0, duration, root, update });
  }

  activeCount(): number {
    return this.effects.length + this.clashFx.length;
  }

  /* ───────────────────────────── Art layers + ambient ───────────────────────────── */

  updateLayers(frame: TrackingFrame | null, mirror: boolean, dt: number, time: number, mods: Partial<SceneMods>): void {
    this.time = time;
    this.frame = frame;
    Object.assign(this.mods, mods);
    const a = computeAnchors(frame, this.w, this.h, mirror);
    this.anchors = a;
    const def = this.def;
    const reveal = this.mods.artReveal;
    const bodyMat = this.bodyMesh.material as THREE.MeshBasicMaterial;
    const headMat = this.headMesh.material as THREE.MeshBasicMaterial;
    const weaponMat = this.weaponMesh.material as THREE.MeshBasicMaterial;
    const summonMat = this.summonMesh.material as THREE.MeshBasicMaterial;

    if (!def) {
      this.bodyMesh.visible = false;
      this.headMesh.visible = false;
      this.weaponMesh.visible = false;
      this.summonMesh.visible = false;
      this.bodyGlow.visible = false;
      this.eyeGlowL.visible = false;
      this.eyeGlowR.visible = false;
      this.chargeGlow.visible = false;
      this.chargeRing.visible = false;
      this.domainBig.visible = false;
      this.updateSkeleton(frame, mirror);
      this.particles.update(dt);
      return;
    }

    const p = def.colors;
    const facePresent = a.facePresent;
    const posePresent = a.bodyPresent;

    // Body anchored at shoulder midpoint; canonical shoulders sit at (110..402, 150) in 512 art.
    const bodyW = a.shoulderWidth * (512 / BODY_ART.width);
    const bodyH = bodyW;
    const bodyX = a.bodyCenterX;
    const bodyY = a.body.y + bodyH * (256 - BODY_ART.shoulderY) / 512;
    bodyMat.opacity = 0.96 * reveal * (posePresent ? 1 : 0.94);
    this.bodyMesh.visible = reveal > 0.01;
    this.bodyMesh.position.set(bodyX, bodyY, 0);
    this.bodyMesh.scale.set(bodyW, bodyH, 1);
    // Roll comes from pose shoulder slope in pixel coordinates. Plane rotates clockwise for positive angle in y-down.
    let bodyRoll = 0;
    if (posePresent && frame?.pose?.present) {
      const ls = toPx(frame.pose.leftShoulder, this.w, this.h, mirror, { x: 0, y: 0 });
      const rs = toPx(frame.pose.rightShoulder, this.w, this.h, mirror, { x: 0, y: 0 });
      const raw = Math.atan2(rs.y - ls.y, rs.x - ls.x);
      // Left shoulder is mapped to art's left (x=110). If the mapped left is physically right, roll is already atan2.
      bodyRoll = raw;
    }
    // rotation.z positive rotates counter-clockwise in standard math, but with y-down camera appears clockwise. Use directly.
    this.bodyMesh.rotation.z = -bodyRoll;

    // Body glow behind
    const auraCol = p.glow;
    this.bodyGlow.visible = reveal > 0.01;
    (this.bodyGlow.material as THREE.SpriteMaterial).color.set(auraCol);
    (this.bodyGlow.material as THREE.SpriteMaterial).opacity =
      reveal * (0.24 + 0.1 * Math.sin(time * 3.2) + 0.3 * this.mods.auraBoost);
    this.bodyGlow.position.set(bodyX, bodyY + bodyH * 0.02, -1);
    const gs = bodyW * (1.25 + 0.2 * this.mods.auraBoost);
    this.bodyGlow.scale.set(gs, gs * 1.05, 1);

    // Head anchored at eye midpoint. Face bbox width ~ canonical face width (162 of 512);
    // 0.8 trims the art's full-bleed head (helmet / hair / beard) to realistic proportions.
    const headW = clamp(a.faceWidth * (512 / ART_FACE.width) * 0.8, this.w * 0.07, this.w * 0.8);
    const headH = headW;
    const eyeMidArtY = ART_FACE.eyeY;
    const headX = a.eyes.x;
    const headY = a.eyes.y - headH * (eyeMidArtY / 512 - 0.5);
    headMat.opacity = 0.98 * reveal;
    this.headMesh.visible = reveal > 0.01;
    this.headMesh.position.set(headX, headY, 0.1);
    this.headMesh.scale.set(headW, headH, 1);
    this.headMesh.rotation.z = -a.roll;

    // Eye glows
    const eyeGlowOn = def.art.eyes === 'glow' && facePresent && reveal > 0.05;
    this.eyeGlowL.visible = eyeGlowOn;
    this.eyeGlowR.visible = eyeGlowOn;
    if (eyeGlowOn) {
      const pulse = 0.75 + 0.25 * Math.sin(time * 6.0);
      const es = a.eyeDistPx * (1.15 + 0.25 * this.mods.auraBoost) * pulse;
      for (const [spr, pt] of [
        [this.eyeGlowL, a.leftEye],
        [this.eyeGlowR, a.rightEye],
      ] as const) {
        (spr.material as THREE.SpriteMaterial).color.set(p.glow);
        (spr.material as THREE.SpriteMaterial).opacity = 0.6 * reveal;
        spr.scale.set(es, es, 1);
        spr.position.set(pt.x, pt.y, 0.3);
      }
    }

    // Weapon: attached to active hand when present
    const showWeapon = Boolean(def.art.weapon) || this.mods.weaponForce;
    this.weaponMesh.visible = showWeapon && reveal > 0.01;
    if (showWeapon) {
      const wk = this.mods.weaponForce && !def.art.weapon ? 'gauntlet' : def.art.weapon!;
      const key = `${wk}:${p.primary}${p.secondary}${p.glow}`;
      if (this.weaponTexKey.get(weaponMat) !== key) {
        weaponMat.map = canvasTexture(`weapon:${key}`, getWeaponCanvas(wk, p));
        weaponMat.needsUpdate = true;
        this.weaponTexKey.set(weaponMat, key);
      }
      weaponMat.opacity = 0.95 * reveal;
      const handFrame: HandFrame | undefined = frame?.hands?.[Math.max(0, a.handIndex)];
      // Weapon art is 512px square with the item filling roughly half the canvas, so
      // ~0.52 × body width renders the weapon at a natural hand-held scale.
      const wsize = bodyW * 0.52;
      const hv = a.hands[Math.max(0, a.handIndex)] ?? a.hand;
      this.weaponMesh.position.set(hv.x + bodyW * 0.08, hv.y - bodyW * 0.08, 0.2);
      this.weaponMesh.scale.set(wsize, wsize, 1);
      if (handFrame) {
        // wrist -> middle MCP direction in raw coords; mirror x when mirrored.
        const dx = handFrame.dir.x * (mirror ? -1 : 1);
        const dy = handFrame.dir.y;
        // Point weapon's "up" axis along the hand direction (art anchor at bottom center).
        this.weaponMesh.rotation.z = -Math.atan2(dx, -dy) + Math.sin(time * 1.7) * 0.06;
      } else {
        this.weaponMesh.rotation.z = Math.sin(time * 1.3) * 0.12 + 0.15;
      }
    }

    // Ambient summon (transform peak / awakened state) behind the fighter
    const summonKind = this.mods.summonKind || def.art.summon || 'titan';
    const summonOn = this.mods.summon > 0.01;
    this.summonMesh.visible = summonOn;
    if (summonOn) {
      const key = `${summonKind}:${p.primary}${p.secondary}${p.glow}`;
      if (this.weaponTexKey.get(summonMat) !== key) {
        summonMat.map = canvasTexture(`summon:${key}`, getSummonCanvas(summonKind, p));
        summonMat.needsUpdate = true;
        this.weaponTexKey.set(summonMat, key);
      }
      summonMat.opacity = this.mods.summon * 0.55;
      summonMat.blending = THREE.AdditiveBlending;
      const sh = this.h * (0.95 + 0.1 * Math.sin(time * 1.8));
      const sw = sh * 0.8;
      this.summonMesh.position.set(a.bodyCenterX + Math.sin(time * 0.8) * 10, a.body.y - sh * 0.18, -0.5);
      this.summonMesh.scale.set(sw, sh, 1);
    }

    // Domain mandala backdrop
    const dom = this.mods.domain;
    this.domainBig.visible = dom > 0.01;
    if (dom > 0.01) {
      (this.domainBig.material as THREE.SpriteMaterial).color.set(p.glow);
      (this.domainBig.material as THREE.SpriteMaterial).opacity = dom * 0.42;
      const ds = Math.max(this.w, this.h) * 1.05;
      this.domainBig.scale.set(ds, ds, 1);
      this.domainBig.position.set(this.w / 2, this.h / 2, -2);
      (this.domainBig.material as THREE.SpriteMaterial).rotation = time * 0.14;
    }

    // Charging indicator around the casting hand
    const charging = this.mods.charging;
    this.chargeGlow.visible = charging > 0.01;
    this.chargeRing.visible = charging > 0.01;
    if (charging > 0.01) {
      const cc = this.mods.chargeColor;
      const hs = bodyW * (0.35 + 0.55 * charging) * (0.9 + 0.12 * Math.sin(time * 12));
      (this.chargeGlow.material as THREE.SpriteMaterial).color.set(cc);
      (this.chargeGlow.material as THREE.SpriteMaterial).opacity = 0.55 + charging * 0.35;
      this.chargeGlow.scale.set(hs, hs, 1);
      this.chargeGlow.position.set(a.hand.x, a.hand.y, 0.4);
      (this.chargeRing.material as THREE.SpriteMaterial).color.set(cc);
      (this.chargeRing.material as THREE.SpriteMaterial).opacity = 0.35 + charging * 0.5;
      this.chargeAngle += dt * (3 + charging * 7);
      (this.chargeRing.material as THREE.SpriteMaterial).rotation = this.chargeAngle;
      this.chargeRing.scale.set(hs * 0.95, hs * 0.95, 1);
      this.chargeRing.position.set(a.hand.x, a.hand.y, 0.35);
      // inward motes
      if (Math.random() < 0.6) {
        const ang = Math.random() * Math.PI * 2;
        const c = hexToRgb(cc);
        const r = hs * 0.7;
        this.particles.spawn({
          x: a.hand.x + Math.cos(ang) * r,
          y: a.hand.y + Math.sin(ang) * r,
          vx: -Math.cos(ang) * r * 1.8,
          vy: -Math.sin(ang) * r * 1.8,
          life: 0.55,
          size: Math.max(5, bodyW * 0.035),
          color: c,
          drag: 0.4,
        });
      }
    }

    this.emitAmbient(dt, time, p);
    this.particles.update(dt);
    this.updateSkeleton(frame, mirror);
  }

  private emitAmbient(dt: number, _time: number, p: CharacterPalette): void {
    const kind = this.def?.art.particles ?? 'motes';
    const reveal = this.mods.artReveal;
    if (reveal < 0.2) return;
    const rate = kind === 'lightning' ? 26 : kind === 'ash' || kind === 'petals' ? 22 : 34;
    const boosted = 1 + this.mods.auraBoost * 1.4;
    this.ambientAcc += dt * rate * boosted;
    const count = Math.min(10, Math.floor(this.ambientAcc));
    this.ambientAcc -= count;
    const a = this.anchors;
    const base = hexToRgb(p.glow);
    const prim = hexToRgb(p.primary);
    const sec = hexToRgb(p.secondary);
    for (let i = 0; i < count; i++) {
      const x = a.bodyCenterX + (Math.random() - 0.5) * a.shoulderWidth * 1.7;
      const y = a.body.y + (Math.random() - 0.2) * this.h * 0.42;
      const size = Math.max(6, this.h * (0.012 + Math.random() * 0.014));
      switch (kind) {
        case 'embers':
          this.particles.spawn({ x, y, vx: (Math.random() - 0.5) * 40, vy: -60 - Math.random() * 120, life: 1.1 + Math.random(), size, color: Math.random() < 0.5 ? base : [1, 0.62, 0.2], drag: 0.7 });
          break;
        case 'ash':
          this.particles.spawn({ x, y: a.body.y - this.h * 0.2 + Math.random() * 40, vx: (Math.random() - 0.5) * 50, vy: 30 + Math.random() * 45, life: 1.6, size: size * 0.8, color: Math.random() < 0.4 ? base : [0.7, 0.62, 0.58], drag: 0.5, gravity: 14 });
          break;
        case 'petals':
          this.particles.spawn({ x, y: a.body.y - this.h * 0.22 + Math.random() * 80, vx: (Math.random() - 0.3) * 70, vy: 55 + Math.random() * 60, life: 1.7, size: size * 1.1, color: Math.random() < 0.6 ? base : [1, 0.55, 0.6], drag: 0.8 });
          break;
        case 'stars':
          this.particles.spawn({ x: Math.random() * this.w, y: Math.random() * this.h * 0.85, vx: (Math.random() - 0.5) * 14, vy: -10 - Math.random() * 20, life: 1.4, size: size * (1 + Math.random()), color: Math.random() < 0.5 ? base : [0.85, 0.92, 1], drag: 0.3 });
          break;
        case 'sparks':
          this.particles.spawn({ x, y, vx: (Math.random() - 0.5) * 240, vy: -40 - Math.random() * 150, life: 0.45 + Math.random() * 0.4, size: size * 0.9, color: Math.random() < 0.6 ? base : sec, drag: 2.2, gravity: 120 });
          break;
        case 'lightning': {
          const ang = Math.random() * Math.PI * 2;
          const d = a.shoulderWidth * (0.25 + Math.random() * 0.55);
          this.particles.spawn({ x: a.bodyCenterX + Math.cos(ang) * d, y: a.body.y + Math.sin(ang) * d * 0.8, vx: -Math.cos(ang) * 260, vy: -Math.sin(ang) * 260, life: 0.22, size: size * 1.3, color: [0.75, 0.95, 1], drag: 2.5 });
          break;
        }
        default: // motes
          this.particles.spawn({ x, y, vx: (Math.random() - 0.5) * 34, vy: -24 - Math.random() * 55, life: 1.4, size, color: Math.random() < 0.6 ? base : prim, drag: 0.6 });
          break;
      }
    }
  }

  /* ───────────────────────────── Skeleton overlay ───────────────────────────── */

  private updateSkeleton(frame: TrackingFrame | null, mirror: boolean): void {
    const on = Boolean(frame);
    this.skeleton.visible = on;
    if (!on || !frame) return;
    const pos = this.skelPos;
    let n = 0;
    const push = (a: Vec2, b: Vec2) => {
      if (n + 2 > 220) return;
      pos[n * 3] = a.x;
      pos[n * 3 + 1] = a.y;
      pos[n * 3 + 2] = 0;
      pos[n * 3 + 3] = b.x;
      pos[n * 3 + 4] = b.y;
      pos[n * 3 + 5] = 0;
      n += 2;
    };
    const P = (v: Vec3): Vec2 => toPx(v, this.w, this.h, mirror, { x: 0, y: 0 });
    const chains: number[][] = [
      [0, 1, 2, 3, 4, 5, 6, 7, 8],
      [0, 9, 10, 11, 12, 13, 14, 15, 16],
      [0, 17, 18, 19, 20],
      [5, 9, 13, 17],
    ];
    for (const h of frame.hands) {
      for (const ch of chains) {
        for (let i = 0; i < ch.length - 1; i++) push(P(h.landmarks[ch[i]]), P(h.landmarks[ch[i + 1]]));
      }
    }
    if (frame.pose.present) {
      const lm = frame.pose.landmarks;
      const poseChains: number[][] = [
        [11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [7, 11], [8, 12],
      ];
      for (const ch of poseChains) if (lm[ch[0]] && lm[ch[1]]) push(P(lm[ch[0]]), P(lm[ch[1]]));
    }
    if (frame.face.present) {
      const bb = frame.face.bbox;
      const tl = P({ x: bb.minX, y: bb.minY, z: 0 });
      const tr = P({ x: bb.maxX, y: bb.minY, z: 0 });
      const br = P({ x: bb.maxX, y: bb.maxY, z: 0 });
      const bl = P({ x: bb.minX, y: bb.maxY, z: 0 });
      push(tl, tr);
      push(tr, br);
      push(br, bl);
      push(bl, tl);
      push(P(frame.face.leftEye), P(frame.face.rightEye));
    }
    this.skelGeo.setDrawRange(0, n);
    (this.skelGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
  }

  /* ───────────────────────────── Effects ───────────────────────────── */

  triggerAbility(def: AbilityDef, power: number, mods: SceneMods): void {
    const color = def.color ?? this.def?.colors.glow ?? '#ffffff';
    const secondary = def.secondary ?? this.def?.colors.secondary ?? '#ffd27a';
    const base = hexToRgb(color);
    const sec = hexToRgb(secondary);
    const kind = def.effect;
    const handIndex = this.anchors.handIndex;
    const root = new THREE.Group();
    root.renderOrder = 10;
    this.scene.add(root);
    const inst: FxInstance = {
      def,
      kind,
      age: 0,
      duration: Math.max(250, def.durationMs),
      power: clamp(power, 0.3, 1.5),
      handIndex,
      color,
      secondary,
      update: () => undefined,
      root,
    };
    const w = this.w;
    const h = this.h;
    const pal: Array<[number, number, number]> = [base, sec, mixRgb(base, [1, 1, 1], 0.45)];
    const handPos = (a: Anchors): Vec2 => (inst.handIndex >= 0 ? a.hands[inst.handIndex] ?? a.hand : a.hand);
    void mods;

    const addGlow = (c: string, opacity: number): THREE.Sprite => {
      const g = makeGlow(c, opacity);
      g.renderOrder = 12;
      root.add(g);
      return g;
    };
    const addImg = (k: Parameters<typeof fxTexture>[0], c: string, opacity: number): THREE.Sprite => {
      const s = makeImg(k, c, opacity);
      s.renderOrder = 13;
      root.add(s);
      return s;
    };
    const addRibbon = (c: string, opacity = 1, segs = 24): Ribbon => {
      const r = new Ribbon(segs, c, opacity);
      r.mesh.renderOrder = 21;
      root.add(r.mesh);
      return r;
    };

    switch (kind) {
      case 'orb': {
        const orb = addGlow(color, 0.95);
        const core = addGlow('#ffffff', 0.9);
        const ring = addImg('ring', secondary, 0.85);
        const ring2 = addImg('mandala', color, 0.35);
        let lastEmit = 0;
        inst.update = (age, _dt, _a, _vw, _vh, time) => {
          const t = age / inst.duration;
          const a = this.anchors;
          const hp = handPos(a);
          const r = h * (0.1 + 0.2 * easeOut(t * 1.4)) * inst.power;
          orb.position.set(hp.x, hp.y, 0.5);
          orb.scale.set(r * 2.6, r * 2.6, 1);
          orb.material.opacity = (1 - Math.pow(t, 3)) * 0.95;
          core.position.set(hp.x, hp.y, 0.6);
          core.scale.set(r * 1.1, r * 1.1, 1);
          core.material.opacity = (1 - t * t) * 0.95;
          ring.position.set(hp.x, hp.y, 0.55);
          ring.scale.set(r * 2.9, r * 2.9, 1);
          ring.material.rotation = time * 3;
          ring.material.opacity = (1 - t) * 0.8;
          ring2.position.set(hp.x, hp.y, 0.5);
          ring2.scale.set(r * 3.8, r * 3.8, 1);
          ring2.material.rotation = -time * 1.5;
          ring2.material.opacity = (1 - t) * 0.38;
          if (age - lastEmit > 40) {
            lastEmit = age;
            this.particles.burst(hp.x, hp.y, 4, pal, { speed: 190 * inst.power, life: 0.6, size: Math.max(7, h * 0.02), drag: 2.2 });
          }
        };
        break;
      }
      case 'beam': {
        const mat = shaderPlane(
          BEAM_FRAG,
          {
            uTime: { value: 0 },
            uProgress: { value: 0 },
            uPower: { value: 1 },
            uColorA: { value: new THREE.Vector3(...base) },
            uColorB: { value: new THREE.Vector3(...sec) },
            uCore: { value: 0.6 },
          },
          20,
        );
        root.add(mat);
        const muzzle = addGlow(color, 0.95);
        const tip = addGlow('#ffffff', 0.85);
        let lastEmit = 0;
        inst.update = (age, _dt, a, vw, vh, time) => {
          const t = age / inst.duration;
          const hp = handPos(a);
          const dir = hp.x >= a.bodyCenterX ? 1 : -1;
          const targetX = dir > 0 ? vw + 80 : -80;
          const targetY = a.chest.y + (Math.random() - 0.5) * 10;
          const x0 = hp.x + dir * 12;
          const dx = targetX - x0;
          const dy = targetY - hp.y;
          const len = Math.hypot(dx, dy);
          const beamH = vh * (0.24 + 0.1 * Math.sin(t * Math.PI)) * inst.power;
          const env = Math.min(1, t / 0.08) * (t > 0.72 ? Math.max(0, (1 - t) / 0.28) : 1);
          mat.position.set(x0 + dx / 2, hp.y + dy / 2, 0.45);
          mat.rotation.z = -Math.atan2(dy, dx);
          mat.scale.set(len, beamH, 1);
          mat.visible = env > 0.02;
          const u = (mat.material as THREE.ShaderMaterial).uniforms;
          u.uTime.value = time;
          u.uPower.value = 0.92 + 0.12 * Math.sin(time * 40) + 0.1 * (inst.power - 1);
          u.uProgress.value = easeOut(t * 3);
          u.uCore.value = 0.5 + 0.25 * Math.sin(time * 11);
          muzzle.position.set(x0, hp.y, 0.6);
          muzzle.scale.set(beamH * 1.05, beamH * 1.05, 1);
          muzzle.material.opacity = env;
          tip.position.set(x0 + dx * easeOut(t * 3) * 0.98, hp.y + dy * easeOut(t * 3), 0.7);
          tip.scale.set(beamH * 0.7, beamH * 0.7, 1);
          tip.material.opacity = env * 0.8;
          if (age - lastEmit > 36) {
            lastEmit = age;
            this.particles.burst(hp.x + dx * 0.15, hp.y + dy * 0.15, 3, pal, { speed: 300, life: 0.5, size: Math.max(8, vh * 0.024), drag: 2.4 });
            this.particles.burst(hp.x + dx * 0.92, hp.y + dy, 3, pal, { speed: 220, life: 0.45, size: Math.max(8, vh * 0.022), drag: 1.8, gravity: 80 });
          }
        };
        break;
      }
      case 'lightning': {
        const bolts = [0, 1, 2, 3].map((i) => addRibbon(i % 2 ? secondary : color, 0.95, 22));
        const cores = [0, 1].map(() => addRibbon('#ffffff', 0.9, 22));
        const tipGlow = addGlow(color, 0.85);
        let lastEmit = 0;
        inst.update = (age, _dt, a, vw, vh, time) => {
          const t = age / inst.duration;
          const env = Math.min(1, t / 0.06) * (1 - Math.pow(t, 4));
          const hp = def.origin === 'eyes' ? a.eyes : handPos(a);
          const spread = vh * (0.38 + 0.1 * Math.sin(time * 5));
          for (let i = 0; i < bolts.length; i++) {
            const tx = hp.x + (i === 0 ? 0 : (i % 2 ? 1 : -1) * spread * Math.sin(time * 3.2 + i * 1.9) * 1.5);
            const ty = Math.max(vh * 0.08, Math.min(vh * 0.92, hp.y + (Math.random() - 0.5) * vh * 0.65 + (i - 1.5) * vh * 0.09));
            const pts = jaggedLine(hp.x, hp.y, tx, ty, 14, 36 + 30 * inst.power, time * 26 + i * 2.3);
            bolts[i].update(pts, (tt) => (6 + 12 * Math.sin(tt * Math.PI)) * inst.power * (i === 0 ? 1.2 : 0.8));
            bolts[i].setOpacity(env * 0.9);
          }
          for (let i = 0; i < cores.length; i++) {
            const tx = hp.x + (i ? 1 : -1) * (vw * 0.28 + Math.sin(time * 2.7 + i) * vw * 0.14);
            const ty = hp.y + (Math.random() - 0.5) * vh * 0.35;
            cores[i].update(jaggedLine(hp.x, hp.y, tx, ty, 14, 22, time * 34 + i * 4), (tt) => 4 + 5 * Math.sin(tt * Math.PI));
            cores[i].setOpacity(env);
          }
          tipGlow.position.set(hp.x, hp.y, 0.6);
          tipGlow.scale.set(vh * 0.22, vh * 0.22, 1);
          tipGlow.material.opacity = env * (0.6 + 0.3 * Math.sin(time * 30));
          if (age - lastEmit > 55) {
            lastEmit = age;
            this.particles.burst(hp.x, hp.y, 4, pal, { speed: 330, life: 0.4, size: Math.max(7, vh * 0.02), drag: 2.6 });
          }
        };
        break;
      }
      case 'portal': {
        const sz = h * (1.0 + 0.2 * (inst.power - 1));
        const pmat = shaderPlane(
          PORTAL_FRAG,
          {
            uTime: { value: 0 },
            uOpen: { value: 0 },
            uColorA: { value: new THREE.Vector3(...base) },
            uColorB: { value: new THREE.Vector3(...sec) },
          },
          18,
        );
        pmat.scale.set(sz, sz, 1);
        root.add(pmat);
        const mandala = addImg('portal', secondary, 0.55);
        mandala.scale.set(sz * 1.12, sz * 1.12, 1);
        const outer = addImg('rune', color, 0.7);
        outer.scale.set(sz * 1.3, sz * 1.3, 1);
        let lastEmit = 0;
        inst.update = (age, _dt, a, _vw, vh, time) => {
          const t = age / inst.duration;
          const open = easeInOut(Math.min(1, t * 3)) * (1 - Math.pow(Math.max(0, (t - 0.72) / 0.28), 2));
          const hp = a.handIndex >= 0 ? handPos(a) : { x: a.bodyCenterX + a.shoulderWidth * (inst.handIndex === 0 ? 0.75 : 0.9), y: a.chest.y - vh * 0.02 };
          const cx = hp.x + (hp.x >= a.bodyCenterX ? 1 : -1) * vh * 0.13;
          const cy = hp.y - vh * 0.04;
          pmat.position.set(cx, cy, 0.4);
          const u = (pmat.material as THREE.ShaderMaterial).uniforms;
          u.uTime.value = time;
          u.uOpen.value = open;
          mandala.position.set(cx, cy, 0.35);
          mandala.material.rotation = time * 1.2;
          mandala.material.opacity = open * 0.55;
          outer.position.set(cx, cy, 0.34);
          outer.material.rotation = -time * 0.6;
          outer.material.opacity = open * 0.6;
          if (age - lastEmit > 46) {
            lastEmit = age;
            for (let i = 0; i < 3; i++) {
              const ang = Math.random() * Math.PI * 2;
              this.particles.spawn({
                x: cx + Math.cos(ang) * sz * 0.25,
                y: cy + Math.sin(ang) * sz * 0.25,
                vx: Math.cos(ang) * sz * (0.9 + Math.random()),
                vy: Math.sin(ang) * sz * (0.9 + Math.random()),
                life: 0.65,
                size: Math.max(7, vh * 0.02),
                color: pal[i % pal.length],
                drag: 1.4,
              });
            }
          }
        };
        break;
      }
      case 'shield': {
        const ring = addImg('ring', color, 0.9);
        const mandala = addImg('rune', secondary, 0.8);
        const inner = addImg('mandala', color, 0.45);
        const glow = addGlow(color, 0.35);
        inst.update = (age, _dt, a, _vw, vh, time) => {
          const t = age / inst.duration;
          const env = Math.min(1, t * 8) * (1 - Math.pow(Math.max(0, (t - 0.8) / 0.2), 2));
          const cx = a.handIndex >= 0 ? (handPos(a).x + a.bodyCenterX) / 2 : a.bodyCenterX;
          const cy = a.body.y + vh * 0.04;
          const r = vh * (0.58 + 0.22 * inst.power) * (0.82 + 0.18 * easeOut(Math.min(1, t * 4)));
          for (const [spr, scale, rot, op] of [
            [glow, 1.9, 0, 0.35],
            [ring, 2.3, time * 0.5, 0.85],
            [mandala, 2.1, -time * 0.9, 0.75],
            [inner, 1.5, time * 1.4, 0.5],
          ] as const) {
            spr.position.set(cx, cy, 0.5);
            spr.scale.set(r * scale, r * scale, 1);
            (spr.material as THREE.SpriteMaterial).rotation = rot;
            (spr.material as THREE.SpriteMaterial).opacity = env * op;
          }
          (ring.material as THREE.SpriteMaterial).color.set(mixRgbColor(base, sec, 0.5 + 0.5 * Math.sin(time * 5)));
        };
        break;
      }
      case 'domain': {
        // Domain expansion: base shader gets uDomain from engine; overlay adds sigil + edge wave.
        const mandala = addImg('mandala', color, 0.5);
        const ring = addImg('ring', secondary, 0.85);
        const glyphed = addImg('portal', secondary, 0.35);
        const flash = addGlow('#ffffff', 0.9);
        let lastEmit = 0;
        inst.update = (age, _dt, a, vw, vh, time) => {
          const t = age / inst.duration;
          const env = easeOut(Math.min(1, t * 5)) * (1 - Math.pow(Math.max(0, (t - 0.82) / 0.18), 2));
          const cx = vw / 2;
          const cy = vh / 2;
          const baseSz = Math.hypot(vw, vh);
          for (const [spr, mul, rot, op] of [
            [mandala, 1.0, time * 0.22, 0.55],
            [glyphed, 0.86, -time * 0.35, 0.4],
            [ring, 0.8 + 0.2 * t, time * 0.6, 0.3],
          ] as const) {
            spr.position.set(cx, cy, 0.2);
            spr.scale.set(baseSz * mul * env, baseSz * mul * env, 1);
            (spr.material as THREE.SpriteMaterial).rotation = rot;
            (spr.material as THREE.SpriteMaterial).opacity = env * op;
          }
          flash.position.set(cx, cy, 0.4);
          const fs = baseSz * (0.3 + 1.8 * easeOut(Math.min(1, t * 6)));
          flash.scale.set(fs, fs, 1);
          flash.material.opacity = Math.max(0, 1 - t * 7) * 0.9;
          (flash.material as THREE.SpriteMaterial).color.set(color);
          if (age - lastEmit > 70) {
            lastEmit = age;
            this.particles.burst(a.bodyCenterX, a.chest.y, 6, pal, { speed: 380, life: 1.1, size: Math.max(8, vh * 0.024), drag: 1.2 });
          }
        };
        break;
      }
      case 'weapon': {
        const wk = WEAPON_KINDS.has(def.style ?? '') ? (def.style as string) : this.def?.art.weapon ?? 'gauntlet';
        const tex = canvasTexture(`weapon:${wk}:${this.def?.colors.primary ?? '#fff'}${this.def?.colors.secondary ?? '#fff'}${this.def?.colors.glow ?? '#fff'}`, getWeaponCanvas(wk as never, this.def?.colors ?? { primary: '#888', secondary: '#ccc', glow: color, dark: '#111' }));
        const ghost = makePlane(tex, 0.9, true);
        ghost.renderOrder = 20;
        root.add(ghost);
        const slashes = [0, 1, 2].map(() => {
          const s = addImg('crescent', color, 0.85);
          return s;
        });
        const glow = addGlow(color, 0.6);
        inst.update = (age, _dt, a, _vw, vh, time) => {
          const t = age / inst.duration;
          const env = Math.min(1, t * 9) * (1 - Math.pow(Math.max(0, (t - 0.78) / 0.22), 2));
          const hp = handPos(a);
          const size = vh * (0.72 + 0.16 * inst.power);
          const dir = hp.x >= a.bodyCenterX ? 1 : -1;
          const swing = Math.sin(t * Math.PI * 2.2);
          ghost.position.set(hp.x + dir * vh * 0.1, hp.y - vh * 0.06, 0.5);
          ghost.scale.set(size, size, 1);
          ghost.rotation.z = -0.5 * swing - t * Math.PI * 2 * 0.85 * dir;
          (ghost.material as THREE.MeshBasicMaterial).opacity = env * 0.9;
          (ghost.material as THREE.MeshBasicMaterial).color.set('#ffffff');
          glow.position.set(hp.x, hp.y, 0.45);
          glow.scale.set(vh * 0.6, vh * 0.6, 1);
          glow.material.opacity = env * 0.55;
          for (let i = 0; i < slashes.length; i++) {
            const local = (t * 2.4 + i * 0.33) % 1;
            const sEnv = Math.sin(local * Math.PI) * env;
            const s = slashes[i];
            s.position.set(hp.x + dir * vh * 0.22 * (i - 1), hp.y + (i - 1) * vh * 0.11, 0.55);
            s.scale.set(vh * 0.62, vh * 0.36, 1);
            s.material.rotation = (i - 1) * 0.8 + local * 0.4 + (i === 1 ? Math.PI : 0);
            s.material.opacity = sEnv * 0.85;
          }
        };
        break;
      }
      case 'speed': {
        const streaks = addImg('speedlines', '#ffffff', 0.4);
        const rings = [0, 1].map(() => addImg('ring', color, 0.8));
        const ghostCount = 3;
        const ghosts = Array.from({ length: ghostCount }, () => {
          const g = makePlane(AFTERIMAGE_TEX(), 0.45, true);
          g.renderOrder = 1.5;
          root.add(g);
          return g;
        });
        let lastEmit = 0;
        inst.update = (age, _dt, a, vw, vh, time) => {
          const t = age / inst.duration;
          const env = Math.min(1, t * 7) * (1 - Math.pow(Math.max(0, (t - 0.75) / 0.25), 2));
          (streaks.material as THREE.SpriteMaterial).color.set(mods.speedColor || color);
          streaks.position.set(vw / 2, vh / 2, 0.5);
          streaks.scale.set(vw * 1.3, vh * 2.4, 1);
          streaks.material.rotation = 0;
          streaks.material.opacity = env * 0.5;
          (streaks.material as THREE.SpriteMaterial).rotation = 0;
          // scroll by offsetting scale/position diagonally; the canvas lines are horizontal, rotate slightly
          streaks.material.rotation = 0.06;
          streaks.position.x = vw / 2 + Math.sin(time * 30) * 18;
          for (let i = 0; i < rings.length; i++) {
            const lt = (t * 1.8 + i * 0.5) % 1;
            const s = rings[i];
            s.position.set(a.bodyCenterX, a.chest.y, 0.45);
            s.scale.set(vh * (0.5 + lt * 1.6), vh * (0.5 + lt * 1.6), 1);
            s.material.opacity = (1 - lt) * env * 0.75;
            (s.material as THREE.SpriteMaterial).color.set(i ? '#ffffff' : color);
          }
          const bodyH = a.shoulderWidth * (512 / BODY_ART.width);
          for (let i = 0; i < ghostCount; i++) {
            const g = ghosts[i];
            const off = -(i + 1) * a.shoulderWidth * (0.28 + 0.3 * t);
            g.visible = env > 0.02;
            g.position.set(a.bodyCenterX + off, a.body.y + bodyH * 0.23, 0.1);
            g.scale.set(bodyH * 0.9, bodyH, 1);
            (g.material as THREE.MeshBasicMaterial).color.set(color);
            (g.material as THREE.MeshBasicMaterial).opacity = env * (0.42 - i * 0.1) * (1 - t * 0.4);
          }
          if (age - lastEmit > 40) {
            lastEmit = age;
            this.particles.burst(a.bodyCenterX - a.shoulderWidth * 0.4, a.chest.y, 3, [[1, 0.9, 0.4], base, [1, 1, 1]], { speed: 520, life: 0.42, size: Math.max(7, vh * 0.02), drag: 1.4 });
          }
        };
        break;
      }
      case 'web': {
        const strands = Array.from({ length: 7 }, () => addRibbon(color || '#ffffff', 0.9, 20));
        const webGlow = addImg('glow', '#ffffff', 0.6);
        const webNodes: THREE.Sprite[] = Array.from({ length: 12 }, () => addImg('spark', '#ffffff', 0.9));
        inst.update = (age, _dt, a, vw, vh, time) => {
          const t = age / inst.duration;
          const env = Math.min(1, t * 10) * (1 - Math.pow(Math.max(0, (t - 0.72) / 0.28), 2));
          const hp = handPos(a);
          const dir = hp.x >= a.bodyCenterX ? 1 : -1;
          const reach = easeOut(Math.min(1, t * 2.4));
          const tx = hp.x + dir * vw * 0.42 * reach;
          const ty = vh * 0.42;
          const dx = tx - hp.x;
          const dy = ty - hp.y;
          const len = Math.hypot(dx, dy) || 1;
          const nx = -dy / len;
          const ny = dx / len;
          for (let i = 0; i < strands.length; i++) {
            const off = (i - 3) * vh * 0.075 * (0.5 + reach * 0.5);
            const pts: Array<[number, number]> = [];
            for (let k = 0; k <= 8; k++) {
              const u = k / 8;
              const bow = Math.sin(u * Math.PI) * (i - 3) * vh * 0.02;
              pts.push([hp.x + dx * u * reach + nx * (off * u + bow), hp.y + dy * u * reach + ny * (off * u + bow)]);
            }
            strands[i].update(pts, 5 + 3 * (1 - t));
            strands[i].setOpacity(env * 0.85);
          }
          // cross links
          for (let i = 0; i < webNodes.length; i++) {
            const s = webNodes[i];
            const row = Math.floor(i / 4);
            const col = i % 4;
            const u = (row + 1) / 4;
            const v = (col - 1.5) * 0.5;
            const px = hp.x + dx * u * reach + nx * v * vh * 0.075 * u;
            const py = hp.y + dy * u * reach + ny * v * vh * 0.075 * u;
            s.position.set(px, py, 0.5);
            const sc = vh * (0.05 + 0.02 * Math.sin(time * 8 + i));
            s.scale.set(sc, sc, 1);
            s.material.opacity = env * (0.65 + 0.25 * Math.sin(time * 10 + i * 2));
          }
          webGlow.position.set(hp.x + dx * reach * 0.5, hp.y + dy * reach * 0.5, 0.4);
          webGlow.scale.set(vh * 0.45, vh * 0.45, 1);
          webGlow.material.opacity = env * 0.35;
        };
        break;
      }
      case 'chaos': {
        const orbs = [0, 1, 2].map(() => addGlow(color, 0.9));
        const orbCores = [0, 1, 2].map(() => addGlow('#ffffff', 0.8));
        const sigil = addImg('mandala', secondary, 0.6);
        const ring = addImg('ring', color, 0.75);
        let lastEmit = 0;
        inst.update = (age, _dt, a, _vw, vh, time) => {
          const t = age / inst.duration;
          const env = Math.min(1, t * 6) * (1 - Math.pow(Math.max(0, (t - 0.72) / 0.28), 2));
          const cx = a.bodyCenterX;
          const cy = a.body.y + vh * 0.06;
          const r = a.shoulderWidth * (0.75 + 0.25 * Math.sin(time * 4)) * (0.6 + 0.4 * easeOut(Math.min(1, t * 3)));
          sigil.position.set(cx, cy, 0.35);
          sigil.scale.set(r * 2.7, r * 2.7, 1);
          sigil.material.rotation = time * 1.7;
          sigil.material.opacity = env * 0.55;
          ring.position.set(cx, cy, 0.36);
          ring.scale.set(r * 2.0, r * 2.0, 1);
          ring.material.rotation = -time * 2.3;
          ring.material.opacity = env * 0.75;
          for (let i = 0; i < orbs.length; i++) {
            const ang = time * 2.1 + (i / 3) * Math.PI * 2;
            const ox = cx + Math.cos(ang) * r;
            const oy = cy + Math.sin(ang) * r * 0.42;
            const osz = vh * (0.17 + 0.03 * Math.sin(time * 9 + i)) * inst.power;
            orbs[i].position.set(ox, oy, 0.55);
            orbs[i].scale.set(osz, osz, 1);
            orbs[i].material.opacity = env * 0.9;
            orbCores[i].position.set(ox, oy, 0.6);
            orbCores[i].scale.set(osz * 0.42, osz * 0.42, 1);
            orbCores[i].material.opacity = env * 0.9;
          }
          if (age - lastEmit > 36) {
            lastEmit = age;
            const ang = Math.random() * Math.PI * 2;
            this.particles.spawn({ x: cx + Math.cos(ang) * r, y: cy + Math.sin(ang) * r * 0.5, vx: (Math.random() - 0.5) * 180, vy: -120 - Math.random() * 180, life: 0.8, size: Math.max(7, vh * 0.024), color: Math.random() < 0.5 ? base : sec, drag: 1.3, gravity: -60 });
          }
        };
        break;
      }
      case 'armor': {
        const glow = addGlow(color, 0.55);
        const ring1 = addImg('ring', secondary, 0.8);
        const ring2 = addImg('rune', color, 0.65);
        const shine = addImg('spark', '#ffffff', 0.9);
        inst.update = (age, _dt, a, _vw, vh, time) => {
          const t = age / inst.duration;
          const env = Math.min(1, t * 8) * (1 - Math.pow(Math.max(0, (t - 0.78) / 0.22), 2));
          const cx = a.bodyCenterX;
          const cy = a.body.y + vh * 0.06;
          const r = a.shoulderWidth * (1.25 + 0.12 * Math.sin(time * 4));
          glow.position.set(cx, cy, 0.3);
          glow.scale.set(r * 2.1, r * 2.1, 1);
          glow.material.opacity = env * (0.42 + 0.15 * Math.sin(time * 6));
          ring1.position.set(cx, cy, 0.45);
          ring1.scale.set(r * 1.9, r * 1.9, 1);
          ring1.material.rotation = time * 0.8;
          ring1.material.opacity = env * 0.7;
          ring2.position.set(cx, cy, 0.44);
          ring2.scale.set(r * 2.15, r * 2.15, 1);
          ring2.material.rotation = -time * 0.5;
          ring2.material.opacity = env * 0.55;
          shine.position.set(cx + a.shoulderWidth * 0.22, a.body.y - vh * 0.2, 0.6);
          const sp = vh * (0.14 + 0.1 * Math.abs(Math.sin(time * 5)));
          shine.scale.set(sp, sp, 1);
          shine.material.opacity = env * 0.85;
          if (Math.random() < 0.35) {
            const sx = cx + (Math.random() - 0.5) * a.shoulderWidth * 1.5;
            const sy = a.body.y - vh * 0.18 + Math.random() * vh * 0.4;
            this.particles.burst(sx, sy, 1, pal, { speed: 90, life: 0.5, size: Math.max(8, vh * 0.022), drag: 2 });
          }
        };
        break;
      }
      case 'blast': {
        const rings = [0, 1, 2].map((i) => addImg('ring', i === 1 ? '#ffffff' : i === 0 ? color : secondary, 0.9));
        const core = addGlow(color, 0.95);
        const flash = addGlow('#ffffff', 0.95);
        let lastEmit = 0;
        inst.update = (age, _dt, a, _vw, vh, time) => {
          const t = age / inst.duration;
          const env = 1 - Math.pow(t, 5);
          const hp = handPos(a);
          const cx = hp.x + (hp.x >= a.bodyCenterX ? 1 : -1) * vh * 0.06;
          const cy = hp.y;
          const maxR = vh * (0.7 + 0.45 * inst.power);
          for (let i = 0; i < rings.length; i++) {
            const lt = clamp((t - i * 0.08) / 0.82, 0, 1);
            const r = maxR * easeOut(lt);
            const s = rings[i];
            s.position.set(cx, cy, 0.5 + i * 0.01);
            s.scale.set(r * 2, r * 2, 1);
            s.material.rotation = i * 0.4;
            s.material.opacity = Math.pow(1 - lt, 1.6) * (0.9 - i * 0.12);
          }
          core.position.set(cx, cy, 0.6);
          const cs = vh * (0.18 + 0.7 * easeOut(t)) * (0.7 + 0.3 * inst.power);
          core.scale.set(cs, cs, 1);
          core.material.opacity = env * 0.85;
          flash.position.set(cx, cy, 0.65);
          const fs = vh * (0.1 + 0.4 * easeOut(Math.min(1, t * 3)));
          flash.scale.set(fs, fs, 1);
          flash.material.opacity = Math.max(0, 1 - t * 4) * 0.95;
          if (age - lastEmit > 18 && t < 0.6) {
            lastEmit = age;
            this.particles.burst(cx, cy, 6, pal, { speed: 520 * inst.power, life: 0.6, size: Math.max(8, vh * 0.022), drag: 2.2 });
          }
          void time;
        };
        break;
      }
      case 'eyes': {
        const bright = 1.6;
        const gL = addGlow(color, 0.95);
        const gR = addGlow(color, 0.95);
        const cL = addGlow('#ffffff', 0.95);
        const cR = addGlow('#ffffff', 0.95);
        const beams = [0, 1].map(() => addRibbon(color, 0.85, 16));
        const cores = [0, 1].map(() => addRibbon('#ffffff', 0.95, 16));
        inst.update = (age, _dt, a, vw, vh, time) => {
          const t = age / inst.duration;
          const env = Math.min(1, t * 8) * (1 - Math.pow(Math.max(0, (t - 0.7) / 0.3), 3));
          const ey = a.eyes;
          const dir = ey.x >= a.bodyCenterX ? 1 : -1;
          const sz = a.eyeDistPx * (1.1 + 0.7 * Math.abs(Math.sin(time * 9)) + 0.3 * inst.power);
          for (const [g, c, pt] of [
            [gL, cL, a.leftEye],
            [gR, cR, a.rightEye],
          ] as const) {
            g.position.set(pt.x, pt.y, 0.6);
            g.scale.set(sz * 1.9, sz * 1.9, 1);
            g.material.opacity = env * 0.9;
            c.position.set(pt.x, pt.y, 0.65);
            c.scale.set(sz * 0.6, sz * 0.6, 1);
            c.material.opacity = env * 0.95;
          }
          const tx = ey.x + dir * vw * 0.55 * easeOut(Math.min(1, t * 2));
          for (let i = 0; i < 2; i++) {
            const pt = i === 0 ? a.leftEye : a.rightEye;
            const ty = pt.y + (i === 0 ? -1 : 1) * vh * 0.035;
            const pts = jaggedLine(pt.x, pt.y, tx + (i === 0 ? -1 : 1) * vh * 0.07, ty, 10, 12, time * 22 + i * 3);
            beams[i].update(pts, (tt) => (10 + 20 * Math.abs(Math.sin(tt * Math.PI))) * inst.power * 0.5);
            beams[i].setOpacity(env * 0.75);
            cores[i].update(pts, 5);
            cores[i].setOpacity(env * Math.min(1, t * 3) * (1 - t * 0.3));
          }
          void bright;
        };
        break;
      }
      case 'summon': {
        const style = (def.style ?? '').toLowerCase();
        const kind = style.includes('nine') || style.includes('kurama') ? 'nine_tails'
          : style.includes('susanoo') || style.includes('ribcage') ? 'susanoo'
          : style.includes('dragon') || style.includes('shenron') ? 'dragon'
          : style.includes('titan') || style.includes('meteor') || style.includes('meteorite') || style.includes('god') ? 'titan'
          : this.def?.art.summon ?? (style.includes('shadow') ? 'titan' : 'susanoo');
        const cols = this.def?.colors ?? { primary: color, secondary, glow: color, dark: '#111' };
        const tex = canvasTexture(`summon:${kind}:${cols.primary}${cols.secondary}${cols.glow}`, getSummonCanvas(kind, cols));
        const plane = makePlane(tex, 0.75, true);
        plane.renderOrder = 18;
        root.add(plane);
        const glow = addGlow(color, 0.5);
        const ring = addImg('ring', secondary, 0.75);
        let lastEmit = 0;
        inst.update = (age, _dt, a, vw, vh, time) => {
          const t = age / inst.duration;
          const env = easeOut(Math.min(1, t * 4)) * (1 - Math.pow(Math.max(0, (t - 0.78) / 0.22), 2));
          const sh = vh * (0.9 + 0.18 * inst.power + 0.03 * Math.sin(time * 3));
          const sw = sh * 0.8;
          const cx = a.bodyCenterX + Math.sin(time * 1.2) * vw * 0.015;
          const cy = a.body.y - sh * 0.16 + Math.cos(time * 1.6) * vh * 0.01;
          plane.position.set(cx, cy, 0.2);
          plane.scale.set(sw * (0.7 + 0.3 * env), sh * (0.7 + 0.3 * env), 1);
          (plane.material as THREE.MeshBasicMaterial).opacity = env * 0.72;
          glow.position.set(cx, cy - sh * 0.1, 0.15);
          glow.scale.set(sw * 2.2, sh * 2.2, 1);
          glow.material.opacity = env * (0.25 + 0.08 * Math.sin(time * 4));
          ring.position.set(a.bodyCenterX, a.body.y + vh * 0.22, 0.25);
          ring.scale.set(sw * 2.4, sw * 0.7, 1);
          ring.material.opacity = env * 0.6;
          ring.material.rotation = time * 0.5;
          if (age - lastEmit > 55) {
            lastEmit = age;
            this.particles.burst(a.bodyCenterX, a.body.y + vh * 0.1, 4, pal, { speed: 230, life: 0.9, size: Math.max(8, vh * 0.025), drag: 1.1, upward: 160 });
          }
        };
        break;
      }
      case 'slash': {
        const count = 4;
        const slashes = Array.from({ length: count }, (_, i) => {
          const mat = shaderPlane(
            SLASH_FRAG,
            {
              uTime: { value: 0 },
              uFade: { value: 0 },
              uColorA: { value: new THREE.Vector3(...(i % 2 ? sec : base)) },
              uColorB: { value: new THREE.Vector3(...(i % 2 ? base : [1, 1, 1])) },
            },
            24,
          );
          root.add(mat);
          return mat;
        });
        const crescents = [0, 1].map(() => addImg('crescent', color, 0.8));
        let lastEmit = 0;
        inst.update = (age, _dt, a, _vw, vh, time) => {
          const t = age / inst.duration;
          const env = Math.min(1, t * 10) * (1 - Math.pow(Math.max(0, (t - 0.7) / 0.3), 2));
          const hp = handPos(a);
          const dir = hp.x >= a.bodyCenterX ? 1 : -1;
          const size = vh * (0.72 + 0.18 * inst.power);
          for (let i = 0; i < count; i++) {
            const local = clamp((t - i * 0.11) / 0.42, 0, 1);
            const m = slashes[i];
            if (local <= 0 || local >= 1) {
              m.visible = false;
              continue;
            }
            m.visible = true;
            const e = easeOut(local);
            m.position.set(a.bodyCenterX + dir * vh * (e - 0.38) * 0.85, a.chest.y + (i - 1.5) * vh * 0.08, 0.5 + i * 0.01);
            m.scale.set(size * 0.95, size * 0.56, 1);
            m.rotation.z = (i - 1.5) * 0.36 + (i % 2 ? 0.1 : -0.1) + local * 0.2;
            const u = (m.material as THREE.ShaderMaterial).uniforms;
            u.uTime.value = time + i;
            u.uFade.value = Math.sin(local * Math.PI) * env;
          }
          for (let i = 0; i < crescents.length; i++) {
            const lt = clamp((t - 0.12 - i * 0.18) / 0.55, 0, 1);
            const c = crescents[i];
            c.visible = lt > 0 && lt < 1;
            const e = easeOut(lt);
            c.position.set(a.bodyCenterX + dir * vh * (e - 0.3) * 1.05, a.chest.y + (i ? 1 : -1) * vh * (0.12 - lt * 0.04), 0.52);
            c.scale.set(vh * 0.8, vh * 0.45, 1);
            c.material.rotation = (i ? -1 : 1) * 0.5 + e * 0.4;
            c.material.opacity = Math.sin(lt * Math.PI) * env * 0.85;
          }
          if (age - lastEmit > 50) {
            lastEmit = age;
            this.particles.burst(a.bodyCenterX + dir * vh * 0.2, a.chest.y + (Math.random() - 0.5) * vh * 0.3, 4, pal, { speed: 430, life: 0.42, size: Math.max(7, vh * 0.02), drag: 2.0, angle: dir > 0 ? 0 : Math.PI, cone: 1.2 });
          }
        };
        break;
      }
      case 'dragon': {
        const cols = this.def?.colors ?? { primary: color, secondary, glow: color, dark: '#111' };
        const tex = canvasTexture(`summon:dragon:${cols.primary}${cols.secondary}${cols.glow}`, getSummonCanvas('dragon', cols));
        const plane = makePlane(tex, 0.9, true);
        plane.renderOrder = 23;
        root.add(plane);
        const glow = addGlow(color, 0.65);
        const trail = addRibbon(color, 0.6, 26);
        let lastEmit = 0;
        inst.update = (age, _dt, a, vw, vh, time) => {
          const t = age / inst.duration;
          const env = Math.min(1, t * 8) * (1 - Math.pow(Math.max(0, (t - 0.75) / 0.25), 2));
          const dir = a.bodyCenterX >= vw / 2 ? -1 : 1;
          const hp = handPos(a);
          const u = easeInOut(Math.min(1, t * 1.15));
          const x = hp.x + dir * vw * (0.35 * Math.sin(u * Math.PI * 0.9)) + (1 - u) * 0;
          // Dragon arcs out of the hand and sweeps across the frame in a rising coil.
          const sx = hp.x + dir * vw * 0.55 * Math.sin(u * Math.PI * 0.85);
          const sy = hp.y - vh * 0.28 * Math.sin(u * Math.PI * 0.95) + Math.sin(u * Math.PI * 4 + time * 3) * vh * 0.07;
          void x;
          const size = vh * (0.78 + 0.15 * inst.power);
          plane.position.set(sx, sy, 0.5);
          plane.scale.set(size * 0.8, size, 1);
          plane.rotation.z = -dir * (0.25 + Math.cos(u * Math.PI) * 0.35) + Math.sin(u * Math.PI * 4) * 0.12;
          (plane.material as THREE.MeshBasicMaterial).opacity = env * 0.88;
          glow.position.set(sx, sy, 0.45);
          glow.scale.set(size * 1.25, size * 1.25, 1);
          glow.material.opacity = env * 0.5;
          const pts: Array<[number, number]> = [];
          for (let k = 0; k <= 8; k++) {
            const uu = Math.max(0, u - k * 0.045);
            pts.push([hp.x + dir * vw * 0.55 * Math.sin(uu * Math.PI * 0.85), hp.y - vh * 0.28 * Math.sin(uu * Math.PI * 0.95) + Math.sin(uu * Math.PI * 4 + time * 3) * vh * 0.07]);
          }
          trail.update(pts, (tt) => size * 0.16 * Math.sin(tt * Math.PI));
          trail.setOpacity(env * 0.55);
          if (age - lastEmit > 32) {
            lastEmit = age;
            this.particles.burst(sx, sy, 5, pal, { speed: 240, life: 0.65, size: Math.max(8, vh * 0.024), drag: 1.5, upward: 50 });
          }
        };
        break;
      }
      case 'awaken': {
        const inner = addImg('ring', color, 0.9);
        const outer = addImg('ring', secondary, 0.7);
        const pillar = addGlow(color, 0.55);
        const glow = addGlow(color, 0.6);
        const sparks = Array.from({ length: 3 }, () => addRibbon(color, 0.7, 16));
        let lastEmit = 0;
        inst.update = (age, _dt, a, _vw, vh, time) => {
          const t = age / inst.duration;
          const env = Math.min(1, t * 9) * (1 - Math.pow(Math.max(0, (t - 0.72) / 0.28), 2));
          const cx = a.bodyCenterX;
          const ground = a.body.y + vh * 0.3;
          const colR = vh * (0.35 + 0.13 * Math.sin(time * 7)) * (0.7 + 0.3 * inst.power);
          pillar.position.set(cx, a.body.y + vh * 0.02, 0.3);
          pillar.scale.set(colR * 1.25, vh * (0.75 + 0.2 * easeOut(Math.min(1, t * 2))), 1);
          pillar.material.opacity = env * (0.42 + 0.12 * Math.sin(time * 14));
          glow.position.set(cx, a.body.y + vh * 0.06, 0.35);
          glow.scale.set(a.shoulderWidth * (2.2 + 0.3 * Math.sin(time * 6)), a.shoulderWidth * 2.0, 1);
          glow.material.opacity = env * 0.55;
          for (let i = 0; i < 2; i++) {
            const lt = (t * 2.2 + i * 0.5) % 1;
            const s = i === 0 ? inner : outer;
            const r = vh * (0.2 + lt * 0.8) * (0.8 + 0.3 * inst.power);
            s.position.set(cx, a.chest.y + 0.05 * vh, 0.5);
            s.scale.set(r * 2.2, r * 0.9, 1);
            s.material.opacity = (1 - lt) * env * 0.85;
            (s.material as THREE.SpriteMaterial).rotation = 0;
          }
          for (let i = 0; i < sparks.length; i++) {
            const ang = time * 2.4 + (i / sparks.length) * Math.PI * 2;
            const rad = a.shoulderWidth * 0.72;
            const pts: Array<[number, number]> = [];
            for (let k = 0; k <= 6; k++) {
              const yy = a.body.y + vh * 0.26 - k * vh * 0.085;
              pts.push([cx + Math.cos(ang + k * 0.45) * rad, yy]);
            }
            sparks[i].update(pts, (tt) => 9 * Math.sin(tt * Math.PI) * inst.power);
            sparks[i].setOpacity(env * (0.5 + 0.3 * Math.sin(time * 10 + i)));
          }
          if (age - lastEmit > 24) {
            lastEmit = age;
            let i = 0;
            const n = 4;
            while (i < n) {
              const px = cx + (Math.random() - 0.5) * a.shoulderWidth * 1.7;
              this.particles.spawn({ x: px, y: ground - Math.random() * 20, vx: (Math.random() - 0.5) * 60, vy: -vh * (0.55 + Math.random() * 0.75), life: 0.95, size: Math.max(8, vh * 0.03), color: pal[i % pal.length], drag: 0.4 });
              i++;
            }
          }
        };
        break;
      }
      case 'clones': {
        const count = inst.power > 1.15 ? 4 : 3;
        const clones = Array.from({ length: count }, () => {
          const g = makePlane(AFTERIMAGE_TEX(), 0.7, true);
          g.renderOrder = 1;
          root.add(g);
          const gl = addGlow(color, 0.4);
          return { g, gl, off: 0, ang: 0 };
        });
        let lastEmit = 0;
        inst.update = (age, _dt, a, _vw, vh, time) => {
          const t = age / inst.duration;
          const env = Math.min(1, t * 7) * (1 - Math.pow(Math.max(0, (t - 0.7) / 0.3), 2));
          const bodyH = a.shoulderWidth * (512 / BODY_ART.width);
          for (let i = 0; i < clones.length; i++) {
            const c = clones[i];
            const side = i % 2 ? 1 : -1;
            const spread = a.shoulderWidth * (0.65 + (Math.floor(i / 2) + 1) * 0.42) * (0.5 + 0.5 * easeOut(Math.min(1, t * 2.5)));
            const bob = Math.sin(time * 3 + i * 1.7) * vh * 0.012;
            c.g.visible = env > 0.02;
            c.g.position.set(a.bodyCenterX + side * spread, a.body.y + bodyH * 0.23 + bob, 0.15);
            c.g.scale.set(bodyH * 0.82, bodyH * 0.94, 1);
            (c.g.material as THREE.MeshBasicMaterial).color.set(i % 2 ? color : secondary);
            (c.g.material as THREE.MeshBasicMaterial).opacity = env * (0.5 - i * 0.05);
            c.gl.position.set(a.bodyCenterX + side * spread, a.chest.y + bob, 0.25);
            c.gl.scale.set(a.shoulderWidth * 1.25, a.shoulderWidth * 1.35, 1);
            c.gl.material.opacity = env * 0.35;
          }
          if (age - lastEmit > 90) {
            lastEmit = age;
            this.particles.burst(a.bodyCenterX, a.chest.y, 5, pal, { speed: 260, life: 0.8, size: Math.max(8, vh * 0.024), drag: 1.4 });
          }
        };
        break;
      }
      default: {
        const g = addGlow(color, 0.8);
        inst.update = (age, _dt, a, _vw, vh) => {
          const t = age / inst.duration;
          g.position.set(a.hand.x, a.hand.y, 0.5);
          g.scale.set(vh * 0.4, vh * 0.4, 1);
          g.material.opacity = Math.sin(Math.min(1, t) * Math.PI) * 0.8;
        };
      }
    }
    this.effects.push(inst);
  }

  updateEffects(dt: number, time: number): void {
    const alive: FxInstance[] = [];
    for (const e of this.effects) {
      e.age += dt * 1000;
      if (e.age >= e.duration + 60) {
        this.scene.remove(e.root);
        disposeObj(e.root);
        continue;
      }
      e.update(e.age, dt, this.anchors, this.w, this.h, time);
      alive.push(e);
    }
    this.effects = alive;
    const clashAlive: typeof this.clashFx = [];
    for (const c of this.clashFx) {
      c.age += dt * 1000;
      if (c.age >= c.duration + 50) {
        this.scene.remove(c.root);
        disposeObj(c.root);
        continue;
      }
      c.update(c.age, time);
      clashAlive.push(c);
    }
    this.clashFx = clashAlive;
  }

  dispose(): void {
    this.clearEffects();
    this.particles.dispose();
    this.skelGeo.dispose();
    this.scene.clear();
  }
}

function makeBlank(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 4;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = 'rgba(0,0,0,0)';
  ctx.fillRect(0, 0, 4, 4);
  return c;
}

function mixRgbColor(a: [number, number, number], b: [number, number, number], t: number): THREE.Color {
  const k = clamp(t, 0, 1);
  return new THREE.Color(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k);
}

// re-exported for tests / callers
export { AFTERIMAGE_TEX, easeOut, easeInOut };
