/* Fullscreen base compositor: video + MediaPipe segmentation mask + shader-driven
 * background replacement, aura rim fire, colour grades, domain expansions and transition FX.
 */
import * as THREE from 'three';
import type { AuraStyle, CharacterPalette, DomainStyle, GradeStyle } from './types';
import { BASE_FRAG_FULL, BASE_VERT } from './shaders';

export interface BaseRenderState {
  time: number;
  videoAspect: number;
  viewAspect: number;
  mirror: boolean;
  hasVideo: boolean;
  hasMask: boolean;
  auraPower: number;
  auraStyle: AuraStyle;
  bgMode: number;
  grade: GradeStyle;
  bgFx: boolean;
  flash: number;
  flashColor: [number, number, number];
  transform: number;
  transformColor: [number, number, number];
  glitch: number;
  dim: number;
  bypass: boolean;
  domain: number;
  domainStyle: DomainStyle;
  speed: number;
  speedColor: [number, number, number];
  palette: CharacterPalette;
  bgTint: [number, number, number];
}

export const AURA_INDEX: Record<AuraStyle, number> = {
  flame: 0,
  electric: 1,
  holy: 2,
  chaos: 3,
  cosmic: 4,
  speed: 5,
  water: 6,
  cursed: 7,
  shadow: 8,
  tech: 9,
  flame_blue: 10,
  flame_crimson: 11,
};

export const GRADE_INDEX: Record<GradeStyle, number> = {
  clean: 0,
  marvel: 1,
  dark: 2,
  anime: 3,
  dragonball: 4,
  naruto: 5,
  cursed: 6,
  demon: 7,
  pirate: 8,
  detective: 9,
  void: 10,
  inferno: 11,
  chaos: 12,
};

export const BG_INDEX: Record<string, number> = {
  tint: 1,
  void: 2,
  domain: 2,
  speed: 3,
  storm: 4,
  inferno: 5,
  cosmic: 6,
  detective: 7,
};

export const DOMAIN_INDEX: Record<DomainStyle, number> = {
  void: 0,
  shrine: 1,
  detective: 2,
  chaos: 3,
  inferno: 4,
  cosmic: 5,
  purgatory: 6,
};

function rgb(hex: string): [number, number, number] {
  const h = (hex || '#ffffff').replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.padEnd(6, '0').slice(0, 6);
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return [1, 1, 1];
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export class BaseCompositor {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  readonly material: THREE.ShaderMaterial;
  private maskTexture: THREE.DataTexture;
  private maskData: Uint8Array;
  private maskDim = 0;
  private blank: THREE.DataTexture;
  private mesh: THREE.Mesh;

  constructor() {
    this.blank = new THREE.DataTexture(new Uint8Array([0]), 1, 1, THREE.RedFormat);
    this.blank.needsUpdate = true;
    this.maskData = new Uint8Array(1);
    this.maskTexture = this.makeMaskTexture(1);
    this.material = new THREE.ShaderMaterial({
      vertexShader: BASE_VERT,
      fragmentShader: BASE_FRAG_FULL,
      uniforms: {
        tVideo: { value: this.blank },
        tMask: { value: this.blank },
        uTime: { value: 0 },
        uAspect: { value: 16 / 9 },
        uMirror: { value: 1 },
        uHasVideo: { value: 0 },
        uHasMask: { value: 0 },
        uAuraPower: { value: 0 },
        uAuraMode: { value: 0 },
        uBgMode: { value: 1 },
        uGrade: { value: 0 },
        uBgFx: { value: 0 },
        uFlash: { value: 0 },
        uTransform: { value: 0 },
        uGlitch: { value: 0 },
        uDim: { value: 0 },
        uBypass: { value: 0 },
        uDomain: { value: 0 },
        uDomainMode: { value: 0 },
        uSpeed: { value: 0 },
        uRim: { value: 0 },
        uViewAspect: { value: 16 / 9 },
        uPrimary: { value: new THREE.Vector3(1, 1, 1) },
        uSecondary: { value: new THREE.Vector3(1, 1, 1) },
        uGlow: { value: new THREE.Vector3(1, 1, 1) },
        uDark: { value: new THREE.Vector3(0, 0, 0) },
        uBg: { value: new THREE.Vector3(0.02, 0.03, 0.06) },
        uFlashColor: { value: new THREE.Vector3(1, 1, 1) },
        uTransformColor: { value: new THREE.Vector3(1, 1, 1) },
      },
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
  }

  private makeMaskTexture(size: number): THREE.DataTexture {
    const data = new Uint8Array(size * size);
    const tex = new THREE.DataTexture(data, size, size, THREE.RedFormat, THREE.UnsignedByteType);
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    return tex;
  }

  /** Upload segmentation confidence mask (Float32 0..1, square `size`). */
  updateMask(mask: Float32Array, size: number): void {
    if (!size || mask.length < size * size) return;
    const target = Math.min(256, size);
    if (this.maskDim !== target) {
      this.maskDim = target;
      this.maskData = new Uint8Array(target * target);
      this.maskTexture.dispose();
      this.maskTexture = this.makeMaskTexture(target);
      this.material.uniforms.tMask.value = this.maskTexture;
    }
    const data = this.maskData;
    const step = size / target;
    if (step === 1) {
      for (let i = 0; i < data.length; i++) {
        const v = mask[i];
        data[i] = v <= 0 ? 0 : v >= 1 ? 255 : Math.round(v * 255);
      }
    } else {
      // Box downsample for 512/768 segmenter outputs.
      const s = Math.floor(step);
      let o = 0;
      for (let y = 0; y < target; y++) {
        const sy = y * step;
        for (let x = 0; x < target; x++) {
          const sx = x * step;
          let sum = 0;
          let count = 0;
          for (let dy = 0; dy < s; dy++) {
            const row = Math.floor(sy + dy) * size;
            for (let dx = 0; dx < s; dx++) {
              sum += mask[row + Math.floor(sx + dx)] ?? 0;
              count++;
            }
          }
          const v = count ? sum / count : 0;
          data[o++] = v <= 0 ? 0 : v >= 1 ? 255 : Math.round(v * 255);
        }
      }
    }
    this.maskTexture.needsUpdate = true;
  }

  clearMask(): void {
    this.material.uniforms.tMask.value = this.blank;
    this.material.uniforms.uHasMask.value = 0;
  }

  setVideo(texture: THREE.Texture | null, hasVideo: boolean): void {
    this.material.uniforms.tVideo.value = texture ?? this.blank;
    this.material.uniforms.uHasVideo.value = hasVideo ? 1 : 0;
  }

  /** Bind the latest mask texture (call after updateMask each frame). */
  useMask(hasMask: boolean): void {
    this.material.uniforms.tMask.value = hasMask ? this.maskTexture : this.blank;
    this.material.uniforms.uHasMask.value = hasMask ? 1 : 0;
  }

  update(s: BaseRenderState): void {
    const u = this.material.uniforms;
    const p = rgb(s.palette.primary);
    const sc = rgb(s.palette.secondary);
    const gl = rgb(s.palette.glow);
    const dk = rgb(s.palette.dark);
    u.uTime.value = s.time;
    u.uAspect.value = s.videoAspect;
    u.uViewAspect.value = s.viewAspect;
    u.uMirror.value = s.mirror ? 1 : 0;
    u.uHasVideo.value = s.hasVideo ? 1 : 0;
    u.uAuraPower.value = s.bypass ? 0 : s.auraPower;
    u.uAuraMode.value = AURA_INDEX[s.auraStyle] ?? 0;
    u.uBgMode.value = s.bgMode;
    u.uGrade.value = s.bypass ? 0 : GRADE_INDEX[s.grade] ?? 0;
    u.uBgFx.value = !s.bypass && s.bgFx ? 1 : 0;
    u.uFlash.value = s.flash;
    u.uTransform.value = s.bypass ? 0 : s.transform;
    u.uGlitch.value = s.bypass ? 0 : s.glitch;
    u.uDim.value = s.dim;
    u.uBypass.value = s.bypass ? 1 : 0;
    u.uDomain.value = s.bypass ? 0 : s.domain;
    u.uDomainMode.value = DOMAIN_INDEX[s.domainStyle] ?? 0;
    u.uSpeed.value = s.bypass ? 0 : s.speed;
    u.uPrimary.value.set(p[0], p[1], p[2]);
    u.uSecondary.value.set(sc[0], sc[1], sc[2]);
    u.uGlow.value.set(gl[0], gl[1], gl[2]);
    u.uDark.value.set(dk[0], dk[1], dk[2]);
    u.uBg.value.set(s.bgTint[0], s.bgTint[1], s.bgTint[2]);
    u.uFlashColor.value.set(s.flashColor[0], s.flashColor[1], s.flashColor[2]);
    u.uTransformColor.value.set(s.transformColor[0], s.transformColor[1], s.transformColor[2]);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
    this.maskTexture.dispose();
    this.blank.dispose();
  }
}
