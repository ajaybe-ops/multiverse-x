/* Procedural art toolkit — crisp local vector art rendered to canvas textures.
 * Every character in MULTIVERSE X is assembled from code; no external images are fetched.
 */
import type { CharacterPalette } from '../types';

export const ART_SIZE = 512;

/** Canonical face geometry inside every 512x512 head canvas. */
export const ART_FACE = {
  cx: 256,
  cy: 275,
  width: 162,
  leftEyeX: 207,
  rightEyeX: 305,
  eyeY: 268,
} as const;

/** Canonical shoulder geometry inside every 512x512 body canvas. */
export const BODY_ART = {
  leftShoulderX: 110,
  rightShoulderX: 402,
  shoulderY: 150,
  width: 292,
} as const;

/** Weapon attach point inside every 512x512 weapon canvas. */
export const WEAPON_ART = { anchorX: 256, anchorY: 448 } as const;

export type Ctx = CanvasRenderingContext2D;

export function makeCanvas(w = ART_SIZE, h = ART_SIZE): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

export function hexToRgba(hex: string, alpha = 1): string {
  const h = (hex || '#ffffff').replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.padEnd(6, '0').slice(0, 6);
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return `rgba(255,255,255,${alpha})`;
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

export function shade(hex: string, amount: number): string {
  const h = (hex || '#ffffff').replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.padEnd(6, '0').slice(0, 6);
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return hex;
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  const r = clamp(((n >> 16) & 255) + amount * 255);
  const g = clamp(((n >> 8) & 255) + amount * 255);
  const b = clamp((n & 255) + amount * 255);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

export function linGrad(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, stops: Array<[number, string]>): CanvasGradient {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const [p, c] of stops) g.addColorStop(p, c);
  return g;
}

export function radGrad(ctx: Ctx, x: number, y: number, r0: number, r1: number, stops: Array<[number, string]>): CanvasGradient {
  const g = ctx.createRadialGradient(x, y, r0, x, y, r1);
  for (const [p, c] of stops) g.addColorStop(p, c);
  return g;
}

export function poly(ctx: Ctx, pts: Array<[number, number]>, fill?: string | CanvasGradient, stroke?: string, lw = 3): void {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
}

export function mirror(pts: Array<[number, number]>): Array<[number, number]> {
  return pts.map(([x, y]) => [512 - x, y]);
}

export function mirroredPoly(ctx: Ctx, pts: Array<[number, number]>, fill?: string | CanvasGradient, stroke?: string, lw = 3): void {
  poly(ctx, pts, fill, stroke, lw);
  poly(ctx, mirror(pts), fill, stroke, lw);
}

export function ellipse(
  ctx: Ctx,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  fill?: string | CanvasGradient,
  stroke?: string,
  lw = 3,
  rot = 0,
): void {
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, rot, 0, Math.PI * 2);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.stroke();
  }
}

export function mirroredEllipse(
  ctx: Ctx,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  fill?: string | CanvasGradient,
  stroke?: string,
  lw = 3,
  rot = 0,
): void {
  ellipse(ctx, cx, cy, rx, ry, fill, stroke, lw, rot);
  ellipse(ctx, 512 - cx, cy, rx, ry, fill, stroke, lw, -rot);
}

export interface RoundRectArgs {
  x: number;
  y: number;
  w: number;
  h: number;
  r?: number | [number, number, number, number];
  fill?: string | CanvasGradient;
  stroke?: string;
  lw?: number;
}

export function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number | [number, number, number, number] = 12): void {
  const rad = (typeof r === 'number' ? [r, r, r, r] : r).map((v) => Math.min(v, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rad[0], y);
  ctx.lineTo(x + w - rad[1], y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad[1]);
  ctx.lineTo(x + w, y + h - rad[2]);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad[2], y + h);
  ctx.lineTo(x + rad[3], y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad[3]);
  ctx.lineTo(x, y + rad[0]);
  ctx.quadraticCurveTo(x, y, x + rad[0], y);
  ctx.closePath();
}

export function rr(ctx: Ctx, args: RoundRectArgs): void {
  roundRect(ctx, args.x, args.y, args.w, args.h, args.r ?? 12);
  if (args.fill) {
    ctx.fillStyle = args.fill;
    ctx.fill();
  }
  if (args.stroke) {
    ctx.strokeStyle = args.stroke;
    ctx.lineWidth = args.lw ?? 3;
    ctx.stroke();
  }
}

export function line(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, color: string, lw = 3, cap: CanvasLineCap = 'round'): void {
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.lineCap = cap;
  ctx.stroke();
}

export function curve(ctx: Ctx, pts: Array<[number, number]>, color: string, lw = 3): void {
  ctx.beginPath();
  pts.forEach(([x, y], i) => {
    if (i === 0) ctx.moveTo(x, y);
    else {
      const [px, py] = pts[i - 1];
      ctx.quadraticCurveTo(px, py, (px + x) / 2, (py + y) / 2);
      if (i === pts.length - 1) ctx.lineTo(x, y);
    }
  });
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke();
}

/** Erase an eye-shaped hole so the real webcam eyes show through a mask/paint layer. */
export function cutEyeHoles(ctx: Ctx, y = ART_FACE.eyeY, rx = 27, ry = 13, tilt = 0.12): void {
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.beginPath();
  ctx.ellipse(ART_FACE.leftEyeX, y, rx, ry, -tilt, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(ART_FACE.rightEyeX, y, rx, ry, tilt, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function glowDot(ctx: Ctx, x: number, y: number, r: number, color: string): void {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = radGrad(ctx, x, y, 0, r, [
    [0, '#ffffff'],
    [0.35, color],
    [1, hexToRgba(color, 0)],
  ]);
  ctx.fill();
  ctx.restore();
}

/** Metal gradient helper. */
export function metal(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, tint = '#c9d3de'): CanvasGradient {
  return linGrad(ctx, x0, y0, x1, y1, [
    [0, shade(tint, 0.22)],
    [0.28, tint],
    [0.55, shade(tint, -0.28)],
    [0.78, shade(tint, 0.1)],
    [1, shade(tint, -0.4)],
  ]);
}

/** Clip subsequent drawing to an ellipse. */
export function withClip(ctx: Ctx, cx: number, cy: number, rx: number, ry: number, draw: () => void): void {
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.clip();
  draw();
  ctx.restore();
}

export interface BuildPalette extends CharacterPalette {
  isCustom?: boolean;
}

export function fallbackPalette(primary: string, secondary: string, glow: string): BuildPalette {
  return { primary, secondary, glow, dark: '#080b12' };
}

/** Draw a web / radial line pattern inside an ellipse clip. */
export function drawWebMaskPattern(ctx: Ctx, cx: number, cy: number, rx: number, ry: number, color: string): void {
  withClip(ctx, cx, cy, rx, ry, () => {
    const spokes = 20;
    for (let i = 0; i < spokes; i++) {
      const a = (i / spokes) * Math.PI * 2 + 0.08;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 40);
      ctx.lineTo(cx + Math.cos(a) * 420, cy - 40 + Math.sin(a) * 520);
      ctx.strokeStyle = color;
      ctx.lineWidth = 3.2;
      ctx.stroke();
    }
    for (let k = 1; k <= 8; k++) {
      const rr0 = k * 34;
      ctx.beginPath();
      for (let i = 0; i <= spokes; i++) {
        const a = (i / spokes) * Math.PI * 2 + 0.08;
        const sag = i % 2 === 0 ? 0.92 : 1.04;
        const x = cx + Math.cos(a) * rr0 * 0.75 * sag;
        const y = cy - 40 + Math.sin(a) * rr0 * sag;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.8;
      ctx.stroke();
    }
  });
}
