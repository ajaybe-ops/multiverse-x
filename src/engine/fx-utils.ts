/* Low-level overlay FX helpers: textures, ribbons, particle pool. */
import * as THREE from 'three';
import { getFxCanvas } from './art';

const texCache = new Map<string, THREE.Texture>();

export function canvasTexture(key: string, canvas: HTMLCanvasElement): THREE.Texture {
  const k = `${key}:${texId(canvas)}`;
  const hit = texCache.get(k);
  if (hit) return hit;
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.minFilter = THREE.LinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  texCache.set(k, t);
  return t;
}

let uid = 0;
const idMap = new WeakMap<HTMLCanvasElement, number>();
function texId(c: HTMLCanvasElement): number {
  let id = idMap.get(c);
  if (!id) {
    id = ++uid;
    idMap.set(c, id);
  }
  return id;
}

export function fxTexture(kind: Parameters<typeof getFxCanvas>[0]): THREE.Texture {
  return canvasTexture(`fx-${kind}`, getFxCanvas(kind));
}

export function cloneTexture(tex: THREE.Texture, repeatX = 1, repeatY = 1, offX = 0, offY = 0): THREE.Texture {
  const t = tex.clone();
  t.repeat.set(repeatX, repeatY);
  t.offset.set(offX, offY);
  t.needsUpdate = true;
  return t;
}

export const PARTICLE_VERT = /* glsl */ `
attribute float aSize;
attribute vec3 aColor;
varying vec3 vColor;
void main() {
  vColor = aColor;
  gl_PointSize = aSize;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const PARTICLE_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D tMap;
varying vec3 vColor;
void main() {
  vec4 t = texture2D(tMap, gl_PointCoord);
  gl_FragColor = vec4(vColor * t.rgb * t.a, t.a * 0.9);
}
`;

export interface SpawnOpts {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  size: number;
  color: [number, number, number];
  drag?: number;
  gravity?: number;
  fadeIn?: number;
}

/** Pooled additive particle system drawn in view pixel coordinates (y down). */
export class ParticlePool {
  readonly points: THREE.Points;
  private readonly max: number;
  private readonly pos: Float32Array;
  private readonly col: Float32Array;
  private readonly siz: Float32Array;
  private readonly px: Float32Array;
  private readonly py: Float32Array;
  private readonly vx: Float32Array;
  private readonly vy: Float32Array;
  private readonly life: Float32Array;
  private readonly maxLife: Float32Array;
  private readonly baseSize: Float32Array;
  private readonly drag: Float32Array;
  private readonly grav: Float32Array;
  private readonly cr: Float32Array;
  private readonly cg: Float32Array;
  private readonly cb: Float32Array;
  private cursor = 0;
  private geometry: THREE.BufferGeometry;
  private material: THREE.ShaderMaterial;

  constructor(max = 520) {
    this.max = max;
    this.pos = new Float32Array(max * 3);
    this.col = new Float32Array(max * 3);
    this.siz = new Float32Array(max);
    this.px = new Float32Array(max);
    this.py = new Float32Array(max);
    this.vx = new Float32Array(max);
    this.vy = new Float32Array(max);
    this.life = new Float32Array(max);
    this.maxLife = new Float32Array(max);
    this.baseSize = new Float32Array(max);
    this.drag = new Float32Array(max);
    this.grav = new Float32Array(max);
    this.cr = new Float32Array(max);
    this.cg = new Float32Array(max);
    this.cb = new Float32Array(max);
    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geometry.setAttribute('aColor', new THREE.BufferAttribute(this.col, 3));
    this.geometry.setAttribute('aSize', new THREE.BufferAttribute(this.siz, 1));
    this.material = new THREE.ShaderMaterial({
      vertexShader: PARTICLE_VERT,
      fragmentShader: PARTICLE_FRAG,
      uniforms: { tMap: { value: fxTexture('spark') } },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 26;
  }

  spawn(o: SpawnOpts): void {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.max;
    this.px[i] = o.x;
    this.py[i] = o.y;
    this.pos[i * 3] = o.x;
    this.pos[i * 3 + 1] = o.y;
    this.pos[i * 3 + 2] = 0;
    this.vx[i] = o.vx;
    this.vy[i] = o.vy;
    this.life[i] = o.life;
    this.maxLife[i] = o.life;
    this.baseSize[i] = o.size;
    this.drag[i] = o.drag ?? 1.6;
    this.grav[i] = o.gravity ?? 0;
    this.cr[i] = o.color[0];
    this.cg[i] = o.color[1];
    this.cb[i] = o.color[2];
  }

  burst(
    x: number,
    y: number,
    count: number,
    palette: Array<[number, number, number]>,
    opts: { speed?: number; life?: number; size?: number; spread?: number; angle?: number; cone?: number; gravity?: number; drag?: number; upward?: number } = {},
  ): void {
    const speed = opts.speed ?? 240;
    const spread = opts.spread ?? Math.PI * 2;
    const base = opts.angle ?? 0;
    const cone = opts.cone ?? Math.PI * 2;
    for (let n = 0; n < count; n++) {
      const a = cone >= Math.PI * 2 - 0.001 ? Math.random() * Math.PI * 2 : base + (Math.random() - 0.5) * cone;
      const s = speed * (0.25 + Math.random() * 0.9);
      const c = palette[Math.floor(Math.random() * palette.length)];
      const life = (opts.life ?? 0.8) * (0.5 + Math.random() * 0.8);
      this.spawn({
        x: x + (Math.random() - 0.5) * 14,
        y: y + (Math.random() - 0.5) * 14,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s - (opts.upward ?? 0),
        life,
        size: (opts.size ?? 14) * (0.5 + Math.random() * 1.2),
        color: c,
        drag: opts.drag ?? 1.8,
        gravity: opts.gravity ?? 0,
      });
      void spread;
    }
  }

  update(dt: number): void {
    const { px, py, vx, vy, life, maxLife, pos, col, siz, baseSize, drag, grav, cr, cg, cb } = this;
    for (let i = 0; i < this.max; i++) {
      if (life[i] <= 0) {
        if (siz[i] !== 0) {
          siz[i] = 0;
          col[i * 3] = 0;
          col[i * 3 + 1] = 0;
          col[i * 3 + 2] = 0;
        }
        continue;
      }
      life[i] -= dt;
      const d = Math.exp(-drag[i] * dt);
      vx[i] *= d;
      vy[i] = vy[i] * d + grav[i] * dt;
      px[i] += vx[i] * dt;
      py[i] += vy[i] * dt;
      const t = Math.max(0, life[i] / maxLife[i]);
      const fade = Math.min(1, t * 2.2) * Math.sqrt(t);
      pos[i * 3] = px[i];
      pos[i * 3 + 1] = py[i];
      pos[i * 3 + 2] = 0;
      col[i * 3] = cr[i] * fade;
      col[i * 3 + 1] = cg[i] * fade;
      col[i * 3 + 2] = cb[i] * fade;
      siz[i] = baseSize[i] * (0.4 + 0.7 * t);
    }
    (this.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (this.geometry.getAttribute('aColor') as THREE.BufferAttribute).needsUpdate = true;
    (this.geometry.getAttribute('aSize') as THREE.BufferAttribute).needsUpdate = true;
  }

  clear(): void {
    this.life.fill(0);
    this.siz.fill(0);
    this.col.fill(0);
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}

/** Jagged energy ribbon rendered as an additive triangle strip in pixel coords. */
export class Ribbon {
  readonly mesh: THREE.Mesh;
  private readonly segments: number;
  private positions: Float32Array;
  private geometry: THREE.BufferGeometry;
  private material: THREE.MeshBasicMaterial;

  constructor(segments = 22, color: string, opacity = 1) {
    this.segments = segments;
    this.positions = new Float32Array((segments + 1) * 2 * 3);
    const indices: number[] = [];
    for (let i = 0; i < segments; i++) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geometry.setIndex(indices);
    this.material = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 22;
  }

  setColor(color: string): void {
    this.material.color.set(color);
  }

  setOpacity(o: number): void {
    this.material.opacity = Math.max(0, o);
    this.mesh.visible = o > 0.004;
  }

  /** Points in pixel space; width may be a function of t (0..1). */
  update(points: Array<[number, number]>, width: number | ((t: number) => number)): void {
    const n = this.segments;
    const pos = this.positions;
    const m = points.length;
    if (m < 2) return;
    // resample to n+1 points
    for (let i = 0; i <= n; i++) {
      const f = (i / n) * (m - 1);
      const i0 = Math.floor(f);
      const i1 = Math.min(m - 1, i0 + 1);
      const k = f - i0;
      const x = points[i0][0] * (1 - k) + points[i1][0] * k;
      const y = points[i0][1] * (1 - k) + points[i1][1] * k;
      const p0 = points[Math.max(0, i0 - 1)];
      const p1 = points[Math.min(m - 1, i1 + 1)];
      let tx = p1[0] - p0[0];
      let ty = p1[1] - p0[1];
      const len = Math.hypot(tx, ty) || 1;
      tx /= len;
      ty /= len;
      const t = i / n;
      const w = (typeof width === 'function' ? width(t) : width) * 0.5;
      const nx = -ty * w;
      const ny = tx * w;
      const o = i * 6;
      pos[o] = x + nx;
      pos[o + 1] = y + ny;
      pos[o + 2] = 0;
      pos[o + 3] = x - nx;
      pos[o + 4] = y - ny;
      pos[o + 5] = 0;
    }
    (this.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}

/** Jagged lightning polyline between two points. */
export function jaggedLine(x0: number, y0: number, x1: number, y1: number, segments: number, jitter: number, wave = 0): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const env = Math.sin(t * Math.PI);
    const off = i === 0 || i === segments ? 0 : (Math.sin(t * Math.PI * 3 + wave) * 0.55 + (Math.random() - 0.5) * 1.3) * jitter * env;
    pts.push([x0 + dx * t + nx * off, y0 + dy * t + ny * off]);
  }
  return pts;
}

export function hexToRgb(hex: string): [number, number, number] {
  const h = (hex || '#ffffff').replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.padEnd(6, '0').slice(0, 6);
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return [1, 1, 1];
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export function rgbCss(rgb: [number, number, number], alpha = 1): string {
  return `rgba(${Math.round(rgb[0] * 255)},${Math.round(rgb[1] * 255)},${Math.round(rgb[2] * 255)},${alpha})`;
}

export function mixRgb(a: [number, number, number], b: [number, number, number], t: number): [number, number, number] {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

export function brighten(rgb: [number, number, number], amount: number): [number, number, number] {
  return [Math.min(1, rgb[0] + amount), Math.min(1, rgb[1] + amount), Math.min(1, rgb[2] + amount)];
}
