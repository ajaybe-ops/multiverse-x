/* Art registry: generates and caches all procedural canvases (heads, bodies, weapons,
 * summons, sigils, slashes, glows). Pure Canvas 2D — safe to call in workers/unit tests.
 */
import type { CharacterDef, CharacterPalette, WeaponKind } from '../types';
import {
  ART_FACE,
  ART_SIZE,
  curve,
  glowDot,
  ellipse,
  line,
  linGrad,
  radGrad,
  rr,
  poly,
  mirroredPoly,
  mirror,
  cutEyeHoles,
  drawWebMaskPattern,
  hexToRgba,
  withClip,
  makeCanvas,
  type Ctx,
  type BuildPalette,
} from './core';
import {
  headBatman,
  headDarkseid,
  headDoom,
  headFlash,
  headGreenLantern,
  headIronMan,
  headJoker,
  headLoki,
  headSpiderMan,
  headStrange,
  headSuperman,
  headThanos,
  headThor,
  headWanda,
} from './heads-marvel-dc';
import { headBroly, headFrieza, headGoku, headKakashi, headMadara, headNaruto, headSasuke, headVegeta } from './heads-anime1';
import {
  headAce,
  headGojo,
  headLuffy,
  headRengoku,
  headSukuna,
  headTanjiro,
  headToji,
  headZoro,
  headZenitsu,
} from './heads-anime2';
import { drawBody } from './body';

export { ART_FACE, ART_SIZE, BODY_ART, WEAPON_ART } from './core';
export { BODY_ART as BODY_LAYOUT } from './core';

const HEAD_DRAWERS: Record<string, (ctx: Ctx, p: BuildPalette) => void> = {
  doom: headDoom,
  ironman: headIronMan,
  thor: headThor,
  strange: headStrange,
  wanda: headWanda,
  thanos: headThanos,
  loki: headLoki,
  spiderman: headSpiderMan,
  batman: headBatman,
  superman: headSuperman,
  darkseid: headDarkseid,
  flash: headFlash,
  greenlantern: headGreenLantern,
  joker: headJoker,
  goku: headGoku,
  vegeta: headVegeta,
  frieza: headFrieza,
  broly: headBroly,
  naruto: headNaruto,
  sasuke: headSasuke,
  kakashi: headKakashi,
  madara: headMadara,
  gojo: headGojo,
  sukuna: headSukuna,
  toji: headToji,
  tanjiro: headTanjiro,
  zenitsu: headZenitsu,
  rengoku: headRengoku,
  luffy: headLuffy,
  zoro: headZoro,
  ace: headAce,
};

/* ───────────────────────────── Custom head ───────────────────────────── */

function drawCustomHair(ctx: Ctx, style: string, color: string, p: BuildPalette): void {
  const dark = '#000000';
  const light = hexToRgba('#ffffff', 0.45);
  const g = (x0: number, y0: number, x1: number, y1: number) =>
    linGrad(ctx, x0, y0, x1, y1, [
      [0, hexToRgba('#ffffff', 0.28)],
      [0.25, color],
      [0.75, color],
      [1, hexToRgba(dark, 0.55)],
    ]);
  switch (style) {
    case 'spiky': {
      const pts: Array<[number, number]> = [
        [136, 232], [98, 140], [156, 164], [132, 62], [188, 134], [204, 20], [236, 122],
        [258, 0], [280, 122], [314, 20], [328, 134], [386, 62], [362, 164], [418, 140],
        [378, 232], [348, 192], [308, 172], [256, 164], [204, 172], [164, 192],
      ];
      poly(ctx, pts, g(100, 0, 416, 232), dark, 6);
      for (const [x0, y0, x1, y1] of [[156, 188, 138, 108], [204, 168, 200, 58], [256, 160, 256, 40], [308, 168, 316, 58], [356, 188, 378, 108]] as const) line(ctx, x0, y0, x1, y1, light, 4);
      break;
    }
    case 'wild': {
      const pts: Array<[number, number]> = [
        [70, 512], [48, 360], [70, 260], [40, 150], [112, 172], [100, 50], [168, 112], [206, 14],
        [252, 98], [304, 10], [326, 106], [392, 42], [374, 144], [456, 120], [410, 262], [462, 330],
        [438, 512], [380, 380], [386, 210], [340, 108], [256, 74], [172, 108], [126, 210], [132, 380],
      ];
      poly(ctx, pts, g(50, 20, 460, 512), dark, 6);
      for (const [x0, y0, x1, y1] of [[100, 172, 116, 92], [146, 260, 112, 214], [400, 172, 386, 92], [368, 260, 402, 214], [96, 390, 128, 320], [416, 390, 384, 320]] as const) line(ctx, x0, y0, x1, y1, light, 5);
      break;
    }
    case 'long': {
      ctx.beginPath();
      ctx.moveTo(118, 512);
      ctx.bezierCurveTo(58, 380, 80, 160, 160, 92);
      ctx.bezierCurveTo(212, 42, 300, 42, 352, 92);
      ctx.bezierCurveTo(432, 160, 454, 380, 394, 512);
      ctx.lineTo(340, 512);
      ctx.bezierCurveTo(360, 360, 350, 180, 256, 118);
      ctx.bezierCurveTo(162, 180, 152, 360, 172, 512);
      ctx.closePath();
      ctx.fillStyle = g(90, 50, 420, 512);
      ctx.fill();
      ctx.strokeStyle = dark;
      ctx.lineWidth = 6;
      ctx.stroke();
      line(ctx, 136, 200, 112, 430, light, 5);
      line(ctx, 376, 200, 400, 430, light, 5);
      break;
    }
    case 'bob': {
      const pts: Array<[number, number]> = [
        [112, 398], [94, 276], [110, 160], [168, 86], [256, 56], [344, 86], [402, 160], [418, 276],
        [400, 398], [352, 398], [346, 236], [312, 190], [256, 174], [200, 190], [166, 236], [160, 398],
      ];
      poly(ctx, pts, g(100, 60, 412, 400), dark, 6);
      for (const x of [184, 220, 256, 292, 328]) line(ctx, x, 178, x, 230, hexToRgba('#000000', 0.35), 4);
      break;
    }
    case 'flame': {
      const pts: Array<[number, number]> = [
        [118, 286], [84, 170], [144, 184], [110, 76], [178, 140], [176, 22], [226, 118], [256, 0],
        [286, 118], [336, 22], [334, 140], [400, 76], [368, 184], [428, 170], [394, 286], [358, 214],
        [328, 172], [256, 156], [184, 172], [154, 214],
      ];
      poly(ctx, pts, g(84, 0, 428, 286), dark, 6);
      for (const [x0, y0, x1, y1] of [[152, 200, 122, 110], [198, 174, 190, 62], [256, 160, 256, 34], [314, 174, 322, 62], [360, 200, 390, 110]] as const) line(ctx, x0, y0, x1, y1, light, 5);
      break;
    }
    default:
      break;
  }
  // small palette highlight
  glowDot(ctx, 256, 140, 30, hexToRgba(p.glow, 0.4));
}

function drawCustomMask(ctx: Ctx, mask: string, p: BuildPalette): void {
  const LX = ART_FACE.leftEyeX;
  const RX = ART_FACE.rightEyeX;
  const CY = ART_FACE.eyeY;
  switch (mask) {
    case 'visor': {
      // Tech visor + temple pieces
      poly(ctx, [[146, 232], [196, 220], [256, 244], [316, 220], [366, 232], [374, 292], [318, 304], [256, 276], [194, 304], [138, 292]], linGrad(ctx, 138, 220, 374, 304, [[0, hexToRgba(p.glow, 0.95)], [0.5, p.secondary], [1, p.primary]]), '#0a0d16', 6);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      line(ctx, 156, 250, 230, 250, hexToRgba('#ffffff', 0.75), 4);
      line(ctx, 282, 250, 356, 250, hexToRgba('#ffffff', 0.75), 4);
      ctx.restore();
      line(ctx, 140, 262, 112, 300, '#1b2233', 12);
      line(ctx, 372, 262, 400, 300, '#1b2233', 12);
      ellipse(ctx, 112, 302, 12, 12, p.glow, '#0a0d16', 3);
      ellipse(ctx, 400, 302, 12, 12, p.glow, '#0a0d16', 3);
      glowDot(ctx, LX, CY, 30, p.glow);
      glowDot(ctx, RX, CY, 30, p.glow);
      break;
    }
    case 'hood': {
      ctx.beginPath();
      ctx.moveTo(58, 512);
      ctx.bezierCurveTo(42, 260, 88, 62, 256, 22);
      ctx.bezierCurveTo(424, 62, 470, 260, 454, 512);
      ctx.lineTo(392, 512);
      ctx.bezierCurveTo(410, 320, 396, 150, 256, 104);
      ctx.bezierCurveTo(116, 150, 102, 320, 120, 512);
      ctx.closePath();
      ctx.fillStyle = linGrad(ctx, 60, 30, 450, 512, [[0, p.primary], [0.5, p.dark], [1, '#020308']]);
      ctx.fill();
      ctx.strokeStyle = p.secondary;
      ctx.lineWidth = 6;
      ctx.stroke();
      // mystic trim around the face
      ctx.strokeStyle = hexToRgba(p.glow, 0.85);
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(256, 280, 150, 196, 0, 0, Math.PI * 2);
      ctx.stroke();
      // forehead sigil
      ellipse(ctx, 256, 100, 20, 20, radGrad(ctx, 256, 100, 1, 20, [[0, '#ffffff'], [0.5, p.glow], [1, p.primary]]), p.glow, 3);
      glowDot(ctx, 256, 100, 34, p.secondary);
      break;
    }
    case 'crown': {
      const pts: Array<[number, number]> = [
        [134, 190], [166, 132], [206, 168], [232, 92], [256, 140], [280, 92], [306, 168], [346, 132], [378, 190],
        [340, 208], [300, 196], [256, 208], [212, 196], [172, 208],
      ];
      poly(ctx, pts, linGrad(ctx, 134, 92, 378, 208, [[0, p.glow], [0.45, p.secondary], [1, p.primary]]), p.dark, 6);
      for (const [x, y] of [[166, 132], [232, 92], [280, 92], [346, 132]] as const) {
        ellipse(ctx, x, y, 9, 9, radGrad(ctx, x - 2, y - 2, 0, 10, [[0, '#ffffff'], [1, p.glow]]), p.dark, 2);
      }
      ellipse(ctx, 256, 174, 17, 21, radGrad(ctx, 256, 174, 2, 22, [[0, '#ffffff'], [0.5, p.glow], [1, p.primary]]), p.secondary, 4);
      glowDot(ctx, 256, 160, 46, p.glow);
      break;
    }
    case 'horns': {
      for (const flip of [false, true]) {
        ctx.save();
        if (flip) {
          ctx.translate(512, 0);
          ctx.scale(-1, 1);
        }
        ctx.beginPath();
        ctx.moveTo(158, 178);
        ctx.bezierCurveTo(110, 150, 52, 96, 26, 16);
        ctx.bezierCurveTo(86, 54, 146, 76, 200, 118);
        ctx.closePath();
        ctx.fillStyle = linGrad(ctx, 26, 16, 200, 178, [[0, p.glow], [0.4, p.primary], [1, '#140812']]);
        ctx.fill();
        ctx.strokeStyle = '#07030a';
        ctx.lineWidth = 6;
        ctx.stroke();
        for (let i = 0; i < 3; i++) line(ctx, 150 - i * 26, 148 - i * 18, 124 - i * 24, 120 - i * 22, hexToRgba('#ffffff', 0.4), 4);
        ctx.restore();
      }
      // Brow ridge + cheek marks
      curveBrow(ctx, p.dark);
      mirroredPoly(ctx, [[170, 306], [216, 316], [204, 352], [176, 340]], hexToRgba(p.primary, 0.7), hexToRgba('#000000', 0.5), 4);
      glowDot(ctx, LX, CY, 28, p.glow);
      glowDot(ctx, RX, CY, 28, p.glow);
      break;
    }
    case 'oni': {
      // Fierce half mask covering lower face
      ctx.beginPath();
      ctx.moveTo(176, 300);
      ctx.quadraticCurveTo(256, 284, 336, 300);
      ctx.bezierCurveTo(348, 380, 318, 446, 256, 470);
      ctx.bezierCurveTo(194, 446, 164, 380, 176, 300);
      ctx.closePath();
      ctx.fillStyle = linGrad(ctx, 170, 290, 342, 470, [[0, p.glow], [0.4, p.primary], [1, shadeDark(p.primary)]]);
      ctx.fill();
      ctx.strokeStyle = '#0a0510';
      ctx.lineWidth = 6;
      ctx.stroke();
      // Fangs & mouth slit
      line(ctx, 190, 388, 322, 388, '#150510', 8);
      for (const x of [206, 230, 282, 306]) {
        poly(ctx, [[x - 8, 388], [x + 8, 388], [x, 416]], '#fff6e6', '#3a2410', 2);
      }
      mirroredPoly(ctx, [[184, 318], [216, 332], [190, 356], [210, 356], [184, 380], [188, 350], [170, 342]], p.secondary, '#150510', 3);
      mirrorBrow(ctx, p);
      break;
    }
    case 'mask': {
      // Tactical lower mask
      ctx.beginPath();
      ctx.moveTo(190, 306);
      ctx.quadraticCurveTo(256, 292, 322, 306);
      ctx.bezierCurveTo(338, 368, 316, 432, 256, 462);
      ctx.bezierCurveTo(196, 432, 174, 368, 190, 306);
      ctx.closePath();
      ctx.fillStyle = linGrad(ctx, 180, 300, 332, 462, [[0, p.primary], [0.5, p.dark], [1, '#04060b']]);
      ctx.fill();
      ctx.strokeStyle = hexToRgba(p.secondary, 0.8);
      ctx.lineWidth = 5;
      ctx.stroke();
      // Vent ribbing
      for (let i = 0; i < 4; i++) line(ctx, 212 + i * 8, 352 + i * 20, 300 - i * 8, 352 + i * 20, hexToRgba(p.glow, 0.6), 4);
      ellipse(ctx, 256, 338, 12, 12, p.glow, '#04060b', 3);
      glowDot(ctx, 256, 338, 26, p.secondary);
      break;
    }
    case 'fox': {
      // Kitsune mask over upper face
      ctx.beginPath();
      ctx.moveTo(132, 152);
      ctx.lineTo(176, 78);
      ctx.lineTo(256, 128);
      ctx.lineTo(336, 78);
      ctx.lineTo(380, 152);
      ctx.quadraticCurveTo(380, 300, 256, 350);
      ctx.quadraticCurveTo(132, 300, 132, 152);
      ctx.closePath();
      ctx.fillStyle = linGrad(ctx, 130, 78, 382, 350, [[0, '#fffdf8'], [0.6, '#f0e8da'], [1, '#c9bda6']]);
      ctx.fill();
      ctx.strokeStyle = p.primary;
      ctx.lineWidth = 7;
      ctx.stroke();
      // Red markings
      mirroredPoly(ctx, [[148, 156], [190, 98], [182, 148], [160, 190]], p.primary, p.dark, 3);
      curveBrow(ctx, p.primary, 9);
      cutEyeHoles(ctx, CY, 30, 13, 0.18);
      mirroredEllipseStroke(ctx, LX, CY, 31, 14, p.dark, 5);
      // nose + whiskers
      poly(ctx, [[238, 306], [256, 290], [274, 306], [256, 322]], p.dark);
      for (const dir of [-1, 1] as const) {
        line(ctx, 256 + dir * 28, 316, 256 + dir * 70, 300, p.primary, 4);
        line(ctx, 256 + dir * 28, 322, 256 + dir * 72, 328, p.primary, 4);
      }
      glowDot(ctx, LX, CY, 26, p.glow);
      glowDot(ctx, RX, CY, 26, p.glow);
      break;
    }
    case 'halo': {
      // Astral halo ring above the head + star marks
      ctx.save();
      ctx.strokeStyle = p.glow;
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.ellipse(256, 78, 132, 34, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = hexToRgba('#ffffff', 0.85);
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(256, 78, 132, 34, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      glowDot(ctx, 256, 78, 90, p.secondary);
      // forehead star
      poly(ctx, [[256, 152], [263, 172], [284, 174], [268, 187], [273, 208], [256, 196], [239, 208], [244, 187], [228, 174], [249, 172]], p.glow, p.dark, 3);
      glowDot(ctx, LX, CY, 22, p.glow);
      glowDot(ctx, RX, CY, 22, p.glow);
      break;
    }
    default:
      break;
  }
}

function shadeDark(hex: string): string {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.padEnd(6, '0').slice(0, 6);
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return '#000000';
  const f = (v: number) => Math.max(0, Math.round(v * 0.35));
  return `rgb(${f((n >> 16) & 255)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

function curveBrow(ctx: Ctx, color: string, lw = 8): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(166, 232);
  ctx.quadraticCurveTo(206, 216, 244, 236);
  ctx.moveTo(346, 232);
  ctx.quadraticCurveTo(306, 216, 268, 236);
  ctx.stroke();
}

function mirrorBrow(ctx: Ctx, p: BuildPalette): void {
  curveBrow(ctx, p.dark);
  glowDot(ctx, ART_FACE.leftEyeX, ART_FACE.eyeY, 24, p.glow);
  glowDot(ctx, ART_FACE.rightEyeX, ART_FACE.eyeY, 24, p.glow);
}

function mirroredEllipseStroke(ctx: Ctx, cx: number, cy: number, rx: number, ry: number, color: string, lw: number): void {
  for (const x of [cx, 512 - cx]) {
    ctx.beginPath();
    ctx.ellipse(x, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    ctx.stroke();
  }
}

function drawCustomHead(ctx: Ctx, spec: string, p: BuildPalette): void {
  const [, mask = 'visor', hair = 'spiky', hairColor = '#e2e8f0'] = spec.split(':');
  drawCustomHair(ctx, hair, hairColor, p);
  // subtle face-frame glow lines
  ctx.save();
  ctx.globalAlpha = 0.55;
  ctx.strokeStyle = hexToRgba(p.glow, 0.5);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(256, 282, 156, 192, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
  drawCustomMask(ctx, mask, p);
}

/* ───────────────────────────── Weapons ───────────────────────────── */

function drawWeapon(ctx: Ctx, kind: WeaponKind, p: BuildPalette): void {
  const steel = (x0: number, y0: number, x1: number, y1: number) =>
    linGrad(ctx, x0, y0, x1, y1, [[0, '#ffffff'], [0.3, '#d7e0ea'], [0.62, '#8f9bab'], [0.85, '#e8eef5'], [1, '#5a6472']]);
  const gold = linGrad(ctx, 0, 100, 320, 450, [[0, '#fff3c0'], [0.4, '#e6b845'], [0.75, '#a8761a'], [1, '#5f3d08']]);
  switch (kind) {
    case 'stormbreaker': {
      // Handle
      rr(ctx, { x: 236, y: 160, w: 34, h: 310, r: 12, fill: linGrad(ctx, 236, 160, 270, 470, [[0, '#7a5a3a'], [0.5, '#4a3220'], [1, '#241408']]), stroke: '#1a0e06', lw: 5 });
      for (let i = 0; i < 7; i++) line(ctx, 236, 330 + i * 18, 270, 340 + i * 18, '#2a180c', 5);
      // Axe head (large right blade, small left)
      ctx.beginPath();
      ctx.moveTo(262, 150);
      ctx.lineTo(390, 70);
      ctx.quadraticCurveTo(460, 150, 420, 250);
      ctx.lineTo(262, 236);
      ctx.closePath();
      ctx.fillStyle = steel(260, 70, 460, 250);
      ctx.fill();
      ctx.strokeStyle = '#1a222c';
      ctx.lineWidth = 7;
      ctx.stroke();
      poly(ctx, [[262, 152], [190, 96], [150, 150], [176, 226], [262, 236]], steel(150, 96, 262, 236), '#1a222c', 7);
      // Runes
      for (const [x, y] of [[330, 140], [366, 172], [316, 196], [388, 196]] as const) {
        line(ctx, x - 12, y - 12, x + 12, y + 12, hexToRgba(p.glow, 0.9), 5);
        line(ctx, x + 12, y - 12, x - 12, y + 12, hexToRgba(p.glow, 0.9), 5);
      }
      line(ctx, 262, 140, 262, 250, '#c9d3de', 8);
      glowDot(ctx, 380, 160, 90, p.glow);
      break;
    }
    case 'scepter': {
      rr(ctx, { x: 242, y: 140, w: 28, h: 330, r: 12, fill: gold, stroke: '#4a3006', lw: 5 });
      for (const y of [214, 400]) {
        rr(ctx, { x: 232, y, w: 48, h: 22, r: 8, fill: gold, stroke: '#4a3006', lw: 4 });
      }
      // Gem housing
      poly(ctx, [[256, 30], [314, 96], [286, 160], [226, 160], [198, 96]], gold, '#4a3006', 6);
      ellipse(ctx, 256, 108, 26, 40, radGrad(ctx, 252, 100, 2, 40, [[0, '#ffffff'], [0.35, p.glow], [0.75, p.secondary], [1, '#0a1a4a']]), '#3a5a9a', 4);
      glowDot(ctx, 256, 108, 110, p.glow);
      break;
    }
    case 'gauntlet': {
      // Golden Infinity Gauntlet
      ctx.save();
      ctx.translate(256, 300);
      ctx.rotate(-0.12);
      rr(ctx, { x: -92, y: -40, w: 184, h: 170, r: 34, fill: gold, stroke: '#3d2604', lw: 8 });
      // Fingers
      for (let i = 0; i < 4; i++) {
        rr(ctx, { x: -92 + i * 46, y: -128 - (i === 1 || i === 2 ? 14 : 0), w: 44, h: 110, r: 20, fill: gold, stroke: '#3d2604', lw: 7 });
        for (const sx of [-1, 1]) line(ctx, -92 + i * 46 + 22 + sx * 11, -116, -92 + i * 46 + 22 + sx * 11, -88, '#8a5c10', 4);
      }
      rr(ctx, { x: -136, y: 20, w: 56, h: 110, r: 24, fill: gold, stroke: '#3d2604', lw: 7 });
      // Stones
      const stones: Array<[number, number, string]> = [
        [12, -88, '#8b4dff'], [58, -82, '#2fd66a'], [-46, 10, '#3aa8ff'], [18, 16, '#ffcf4a'],
        [82, 12, '#ff4d4d'], [-22, 70, '#ff9d1f'],
      ];
      for (const [x, y, c] of stones) {
        ellipse(ctx, x, y, 14, 14, radGrad(ctx, x - 3, y - 3, 1, 15, [[0, '#ffffff'], [0.4, c], [1, '#1a0a20']]), '#2a1a04', 3);
        glowDot(ctx, x, y, 34, c);
      }
      // Knuckle plates
      for (const x of [-70, -24, 22, 68]) {
        rr(ctx, { x: x - 16, y: 84, w: 32, h: 30, r: 8, fill: '#ffe08a', stroke: '#5f3d08', lw: 4 });
      }
      ctx.restore();
      glowDot(ctx, 256, 220, 210, p.glow);
      break;
    }
    case 'ring': {
      // Floating power ring with energy halo
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.ellipse(256, 240, 150 - i * 28, 150 - i * 28, 0, 0, Math.PI * 2);
        ctx.strokeStyle = hexToRgba(p.glow, 0.35 + i * 0.2);
        ctx.lineWidth = 8 - i * 2;
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.ellipse(256, 240, 108, 108, 0, 0, Math.PI * 2);
      ctx.strokeStyle = gold;
      ctx.lineWidth = 34;
      ctx.stroke();
      ctx.strokeStyle = '#5c3d08';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.ellipse(256, 240, 125, 125, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(256, 240, 91, 91, 0, 0, Math.PI * 2);
      ctx.stroke();
      // Emblem gem
      poly(ctx, [[256, 176], [316, 240], [256, 304], [196, 240]], radGrad(ctx, 250, 230, 2, 70, [[0, '#ffffff'], [0.4, p.glow], [0.8, p.secondary], [1, p.dark]]), p.dark, 5);
      glowDot(ctx, 256, 240, 190, p.glow);
      break;
    }
    case 'katana': {
      ctx.save();
      ctx.translate(256, 448);
      ctx.rotate(0.42);
      // Handle
      rr(ctx, { x: -15, y: -60, w: 30, h: 110, r: 8, fill: linGrad(ctx, -15, -60, 15, 50, [[0, '#3a2a4a'], [0.5, '#1a1028'], [1, '#08040e']]), stroke: '#05020a', lw: 4 });
      for (let i = 0; i < 6; i++) line(ctx, -15, -46 + i * 16, 15, -36 + i * 16, p.primary, 4);
      // Guard
      ellipse(ctx, 0, -66, 42, 12, gold, '#4a3006', 4);
      // Blade
      ctx.beginPath();
      ctx.moveTo(-17, -72);
      ctx.lineTo(-13, -430);
      ctx.lineTo(8, -476);
      ctx.lineTo(20, -420);
      ctx.lineTo(17, -72);
      ctx.closePath();
      ctx.fillStyle = linGrad(ctx, -17, -476, 20, -72, [[0, '#ffffff'], [0.4, '#dfe8f2'], [0.7, '#93a2b5'], [1, '#eef4fa']]);
      ctx.fill();
      ctx.strokeStyle = '#27303c';
      ctx.lineWidth = 4;
      ctx.stroke();
      // Edge glow line
      line(ctx, 3, -410, 5, -88, hexToRgba(p.glow, 0.95), 5);
      // Wave pattern
      for (let i = 0; i < 9; i++) curve(ctx, [[-10, -110 - i * 34], [0, -122 - i * 34], [6, -110 - i * 34]], hexToRgba('#3a4656', 0.55), 3);
      ctx.restore();
      glowDot(ctx, 110, 120, 120, p.glow);
      break;
    }
    case 'claws': {
      for (let i = 0; i < 3; i++) {
        const x = 150 + i * 106;
        const lean = (i - 1) * -46;
        ctx.beginPath();
        ctx.moveTo(x - 20, 440);
        ctx.quadraticCurveTo(x + lean * 0.4 - 16, 250, x + lean, 30 + Math.abs(i - 1) * 50);
        ctx.quadraticCurveTo(x + lean * 0.4 + 20, 260, x + 22, 440);
        ctx.closePath();
        ctx.fillStyle = steel(x - 20, 30, x + 22, 440);
        ctx.fill();
        ctx.strokeStyle = '#121820';
        ctx.lineWidth = 6;
        ctx.stroke();
        line(ctx, x + lean * 0.6, 110, x + 6, 400, hexToRgba(p.glow, 0.9), 5);
      }
      glowDot(ctx, 256, 200, 190, p.glow);
      break;
    }
    case 'gunbai': {
      rr(ctx, { x: 244, y: 250, w: 24, h: 220, r: 10, fill: linGrad(ctx, 244, 250, 268, 470, [[0, '#8a5c34'], [1, '#301a0a']]), stroke: '#160a04', lw: 5 });
      // Fan
      ellipse(ctx, 256, 180, 132, 156, linGrad(ctx, 120, 30, 392, 330, [[0, '#e8d8b8'], [0.5, '#b89464'], [1, '#6b4a28']]), '#2a1608', 8);
      ellipse(ctx, 256, 180, 100, 122, undefined, p.primary, 5);
      // Tomoe
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 - Math.PI / 2;
        const x = 256 + Math.cos(a) * 54;
        const y = 180 + Math.sin(a) * 66;
        ellipse(ctx, x, y, 20, 24, p.primary, p.dark, 4);
        ellipse(ctx, x + Math.cos(a) * 14, y + Math.sin(a) * 16, 8, 9, '#f5efe0');
      }
      ellipse(ctx, 256, 180, 18, 20, p.glow, p.dark, 4);
      glowDot(ctx, 256, 180, 170, p.glow);
      break;
    }
    case 'trident': {
      rr(ctx, { x: 242, y: 160, w: 28, h: 310, r: 12, fill: gold, stroke: '#4a3006', lw: 5 });
      for (const x of [186, 256, 326]) {
        poly(ctx, [[x - 16, 200], [x, 24], [x + 16, 200]], steel(x - 16, 24, x + 16, 200), '#3d2604', 5);
      }
      rr(ctx, { x: 166, y: 170, w: 180, h: 30, r: 12, fill: gold, stroke: '#4a3006', lw: 5 });
      ellipse(ctx, 256, 150, 20, 20, radGrad(ctx, 252, 146, 1, 22, [[0, '#ffffff'], [0.5, p.glow], [1, p.secondary]]), '#4a3006', 4);
      glowDot(ctx, 256, 140, 130, p.glow);
      break;
    }
    default:
      break;
  }
}

/* ───────────────────────────── Summons (spectral avatars) ───────────────────────────── */

function drawSummon(ctx: Ctx, kind: string, p: BuildPalette): void {
  const g = linGrad(ctx, 0, 0, 512, 640, [[0, hexToRgba('#ffffff', 0.85)], [0.3, p.glow], [0.7, p.primary], [1, hexToRgba(p.primary, 0.25)]]);
  const gd = linGrad(ctx, 0, 0, 512, 640, [[0, p.glow], [0.5, p.primary], [1, hexToRgba(p.dark, 0.6)]]);
  ctx.lineJoin = 'round';
  if (kind === 'nine_tails') {
    // Nine sweeping tails
    for (let i = 0; i < 9; i++) {
      const a = -1.25 + (i / 8) * 2.5;
      const bx = 150 + (i < 5 ? 0 : 212);
      const dir = i < 5 ? -1 : 1;
      ctx.beginPath();
      ctx.moveTo(256, 480);
      ctx.bezierCurveTo(
        256 + dir * (60 + i * 8), 420 - i * 12,
        256 + Math.sin(a) * 260, 300 + Math.cos(a) * 60,
        256 + Math.sin(a) * 240 + dir * 40, 20 + Math.abs(Math.cos(a)) * 90,
      );
      ctx.strokeStyle = gd;
      ctx.lineWidth = 46 - Math.abs(i - 4) * 1.5;
      ctx.lineCap = 'round';
      ctx.globalAlpha = 0.55;
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = hexToRgba(p.glow, 0.65);
      ctx.lineWidth = 8;
      ctx.stroke();
      void bx;
    }
    // Fox head silhouette
    const head: Array<[number, number]> = [[256, 40], [292, 40], [318, 10], [342, 84], [404, 140], [380, 220], [330, 278], [256, 330], [182, 278], [132, 220], [108, 140], [170, 84], [194, 10], [220, 40]];
    poly(ctx, head, g, hexToRgba('#ffffff', 0.7), 8);
    mirroredPoly(ctx, [[160, 150], [230, 170], [214, 200], [166, 188]], '#0a0d16', p.glow, 5);
    mirroredPoly(ctx, [[352, 150], [282, 170], [298, 200], [346, 188]], '#0a0d16', p.glow, 5);
    glowDot(ctx, 196, 176, 34, p.glow);
    glowDot(ctx, 316, 176, 34, p.glow);
    poly(ctx, [[236, 280], [256, 262], [276, 280], [256, 300]], p.dark);
    for (let i = 0; i < 3; i++) {
      line(ctx, 206, 292 + i * 12, 110 - i * 14, 280 + i * 22, hexToRgba(p.glow, 0.8), 6);
      line(ctx, 306, 292 + i * 12, 402 + i * 14, 280 + i * 22, hexToRgba(p.glow, 0.8), 6);
    }
    return;
  }
  if (kind === 'dragon') {
    // Coiling serpentine dragon around a vertical axis
    for (let pass = 0; pass < 2; pass++) {
      ctx.beginPath();
      for (let i = 0; i <= 60; i++) {
        const t = i / 60;
        const y = 620 - t * 560;
        const x = 256 + Math.sin(t * Math.PI * 3.2 + pass * 0.5) * (150 - t * 60);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = pass === 0 ? hexToRgba(p.primary, 0.75) : gd;
      ctx.lineWidth = pass === 0 ? 64 : 36;
      ctx.lineCap = 'round';
      ctx.stroke();
      if (pass === 1) {
        ctx.strokeStyle = hexToRgba('#ffffff', 0.5);
        ctx.lineWidth = 6;
        ctx.stroke();
      }
    }
    // Dragon head at top
    const hx = 256 + Math.sin(Math.PI * 3.2 + 0.5) * 90;
    const hy = 70;
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(-0.2);
    const head: Array<[number, number]> = [[-40, 40], [-110, -10], [-60, -46], [-20, -28], [10, -78], [26, -26], [70, -66], [64, -14], [128, 10], [62, 32], [40, 80], [0, 50], [-30, 86]];
    poly(ctx, head, g, hexToRgba('#ffffff', 0.75), 6);
    ellipse(ctx, 36, 4, 12, 8, '#0a0d16', p.glow, 3);
    glowDot(ctx, 36, 4, 24, p.glow);
    curve(ctx, [[70, 44], [96, 76], [84, 118]], hexToRgba(p.glow, 0.9), 7);
    ctx.restore();
    return;
  }
  if (kind === 'susanoo') {
    // Spectral samurai avatar
    // Shoulders & torso
    poly(ctx, [[70, 640], [96, 380], [150, 300], [362, 300], [416, 380], [442, 640]], gd, hexToRgba('#ffffff', 0.7), 8);
    // Pauldrons
    mirroredPoly(ctx, [[66, 380], [160, 280], [206, 320], [190, 440], [110, 470]], g, hexToRgba('#ffffff', 0.6), 7);
    // Helmet + mask
    poly(ctx, [[196, 230], [200, 140], [256, 84], [312, 140], [316, 230], [286, 286], [256, 306], [226, 286]], g, hexToRgba('#ffffff', 0.7), 8);
    // Crest (crescent)
    ctx.beginPath();
    ctx.moveTo(150, 96);
    ctx.quadraticCurveTo(256, -24, 362, 96);
    ctx.quadraticCurveTo(314, 44, 256, 40);
    ctx.quadraticCurveTo(198, 44, 150, 96);
    ctx.closePath();
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = hexToRgba('#ffffff', 0.7);
    ctx.lineWidth = 6;
    ctx.stroke();
    // Glowing eyes
    mirroredPoly(ctx, [[208, 170], [246, 180], [242, 198], [212, 192]], '#ffffff', p.glow, 5);
    mirroredPoly(ctx, [[304, 170], [266, 180], [270, 198], [300, 192]], '#ffffff', p.glow, 5);
    glowDot(ctx, 226, 184, 34, p.glow);
    glowDot(ctx, 286, 184, 34, p.glow);
    // Chest armor core + sword
    poly(ctx, [[226, 330], [286, 330], [300, 470], [256, 520], [212, 470]], hexToRgba(p.glow, 0.8), '#ffffff', 5);
    glowDot(ctx, 256, 400, 110, p.glow);
    ctx.save();
    ctx.translate(410, 470);
    ctx.rotate(0.16);
    rr(ctx, { x: -14, y: -330, w: 28, h: 380, r: 8, fill: linGrad(ctx, -14, -330, 14, 50, [[0, '#ffffff'], [0.5, p.glow], [1, p.primary]]), stroke: hexToRgba('#ffffff', 0.8), lw: 5 });
    rr(ctx, { x: -34, y: 40, w: 68, h: 20, r: 8, fill: p.glow, stroke: '#ffffff', lw: 4 });
    ctx.restore();
    return;
  }
  // Default: colossal armored titan avatar
  poly(ctx, [[40, 640], [80, 360], [150, 270], [362, 270], [432, 360], [472, 640]], gd, hexToRgba('#ffffff', 0.7), 9);
  mirroredPoly(ctx, [[24, 400], [140, 240], [212, 290], [196, 430], [86, 500]], g, hexToRgba('#ffffff', 0.65), 8);
  // Head with crown horns
  poly(ctx, [[188, 236], [190, 138], [226, 86], [256, 108], [286, 86], [322, 138], [324, 236], [290, 290], [256, 310], [222, 290]], g, hexToRgba('#ffffff', 0.75), 8);
  mirroredPoly(ctx, [[190, 140], [110, 84], [152, 36], [214, 86]], g, hexToRgba('#ffffff', 0.7), 7);
  // Eyes & core
  mirroredPoly(ctx, [[212, 174], [246, 184], [242, 202], [216, 196]], '#ffffff', p.glow, 5);
  mirroredPoly(ctx, [[300, 174], [266, 184], [270, 202], [296, 196]], '#ffffff', p.glow, 5);
  glowDot(ctx, 230, 188, 34, p.glow);
  glowDot(ctx, 282, 188, 34, p.glow);
  poly(ctx, [[256, 340], [300, 400], [256, 480], [212, 400]], hexToRgba(p.glow, 0.9), '#ffffff', 5);
  glowDot(ctx, 256, 410, 130, p.glow);
  for (let i = 0; i < 3; i++) curve(ctx, [[206, 520 + i * 36], [256, 544 + i * 36], [306, 520 + i * 36]], hexToRgba('#ffffff', 0.55), 7);
}

/* ───────────────────────────── FX textures ───────────────────────────── */

export function makeGlowCanvas(size = 128, inner = '#ffffff', mid = 'rgba(255,255,255,0.55)', outer = 'rgba(255,255,255,0)'): HTMLCanvasElement {
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner);
  g.addColorStop(0.28, mid);
  g.addColorStop(0.6, 'rgba(255,255,255,0.12)');
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return c;
}

export function makeSparkCanvas(size = 64): HTMLCanvasElement {
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d')!;
  const h = size / 2;
  const g = ctx.createRadialGradient(h, h, 0, h, h, h);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.3, 'rgba(255,255,255,0.7)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  // 4-point star cross
  ctx.globalCompositeOperation = 'lighter';
  for (const rot of [0, Math.PI / 2]) {
    ctx.save();
    ctx.translate(h, h);
    ctx.rotate(rot);
    ctx.beginPath();
    ctx.moveTo(-h, 0);
    ctx.quadraticCurveTo(0, -h * 0.12, h, 0);
    ctx.quadraticCurveTo(0, h * 0.12, -h, 0);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fill();
    ctx.restore();
  }
  return c;
}

export function makeRingCanvas(size = 256, thickness = 0.08): HTMLCanvasElement {
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d')!;
  const h = size / 2;
  const g = ctx.createRadialGradient(h, h, h * (1 - thickness * 2.4), h, h, h);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(0.55, 'rgba(255,255,255,0.25)');
  g.addColorStop(0.78, 'rgba(255,255,255,1)');
  g.addColorStop(0.9, 'rgba(255,255,255,0.55)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return c;
}

export function makeCrescentCanvas(w = 512, h = 256): HTMLCanvasElement {
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d')!;
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(-w * 0.46, 0);
  ctx.quadraticCurveTo(0, -h * 0.52, w * 0.46, 0);
  ctx.quadraticCurveTo(0, -h * 0.26, -w * 0.46, 0);
  ctx.closePath();
  const g = ctx.createLinearGradient(-w * 0.46, 0, w * 0.46, 0);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(0.25, 'rgba(255,255,255,0.85)');
  g.addColorStop(0.5, 'rgba(255,255,255,1)');
  g.addColorStop(0.75, 'rgba(255,255,255,0.85)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.shadowColor = 'rgba(255,255,255,0.9)';
  ctx.shadowBlur = 26;
  ctx.fill();
  ctx.restore();
  return c;
}

/** Intricate rotating sigil/mandala used by shields, domains, portals. */
export function makeMandalaCanvas(size = 512, variant: 'mandala' | 'rune' | 'portal' | 'seal' = 'mandala'): HTMLCanvasElement {
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d')!;
  const h = size / 2;
  ctx.translate(h, h);
  ctx.strokeStyle = '#ffffff';
  ctx.fillStyle = '#ffffff';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const circle = (r: number, lw: number) => {
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.lineWidth = lw;
    ctx.stroke();
  };
  if (variant === 'portal') {
    for (let i = 0; i < 7; i++) {
      ctx.beginPath();
      for (let k = 0; k <= 80; k++) {
        const t = k / 80;
        const a = t * Math.PI * 2 * 2.2 + (i / 7) * Math.PI * 2;
        const r = h * 0.08 + t * h * 0.84;
        const a2 = a + (1 - t) * 1.8;
        const x = Math.cos(a2) * r;
        const y = Math.sin(a2) * r;
        if (k === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.lineWidth = 10;
      ctx.globalAlpha = 0.35 + (i % 2) * 0.3;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    circle(h * 0.86, 8);
    circle(h * 0.56, 5);
    return c;
  }
  const petals = variant === 'seal' ? 4 : variant === 'rune' ? 8 : 12;
  circle(h * 0.94, 6);
  circle(h * 0.86, 2.5);
  circle(h * 0.58, 4);
  circle(h * 0.34, 3);
  circle(h * 0.14, 5);
  // Outer petals
  for (let i = 0; i < petals; i++) {
    const a = (i / petals) * Math.PI * 2;
    ctx.save();
    ctx.rotate(a);
    ctx.beginPath();
    ctx.moveTo(h * 0.34, 0);
    ctx.quadraticCurveTo(h * 0.58, -h * 0.2, h * 0.84, 0);
    ctx.quadraticCurveTo(h * 0.58, h * 0.2, h * 0.34, 0);
    ctx.lineWidth = 4;
    ctx.stroke();
    // tip gem
    ctx.beginPath();
    ctx.arc(h * 0.9, 0, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  // Interlaced star
  for (let star = 0; star < 2; star++) {
    ctx.beginPath();
    const n = variant === 'seal' ? 4 : 6;
    for (let i = 0; i <= n; i++) {
      const a = ((i * (variant === 'rune' ? 2 : 2)) / n) * Math.PI * 2 + star * Math.PI * 0.12;
      const x = Math.cos(a) * h * 0.58;
      const y = Math.sin(a) * h * 0.58;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.lineWidth = star === 0 ? 4 : 2;
    ctx.stroke();
  }
  // Runes around ring
  const runeCount = variant === 'seal' ? 12 : 24;
  ctx.lineWidth = 3;
  for (let i = 0; i < runeCount; i++) {
    const a = (i / runeCount) * Math.PI * 2;
    ctx.save();
    ctx.rotate(a);
    ctx.translate(h * 0.72, 0);
    ctx.beginPath();
    ctx.moveTo(-6, -8);
    ctx.lineTo(6, -2);
    ctx.lineTo(-4, 4);
    ctx.lineTo(6, 9);
    ctx.stroke();
    ctx.restore();
  }
  return c;
}

/** Soft noise/blur cloud streak for speed lines. */
export function makeSpeedLinesCanvas(w = 512, h = 512): HTMLCanvasElement {
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d')!;
  for (let i = 0; i < 46; i++) {
    const y = Math.random() * h;
    const x = Math.random() * w;
    const len = 90 + Math.random() * 300;
    const g = ctx.createLinearGradient(x, 0, x + len, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.85)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, len, 1 + Math.random() * 2.5);
    if (x + len > w) ctx.fillRect(x - w, y, len, 2);
  }
  return c;
}

/** Afterimage silhouette for speed effects and clones (simple glowing humanoid). */
export function makeAfterimageCanvas(): HTMLCanvasElement {
  const c = makeCanvas(256, 512);
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, 'rgba(255,255,255,0.0)');
  g.addColorStop(0.18, 'rgba(255,255,255,0.9)');
  g.addColorStop(0.8, 'rgba(255,255,255,0.55)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  // head
  ctx.beginPath();
  ctx.ellipse(128, 92, 46, 56, 0, 0, Math.PI * 2);
  ctx.fill();
  // shoulders/torso
  ctx.beginPath();
  ctx.moveTo(88, 152);
  ctx.quadraticCurveTo(128, 132, 168, 152);
  ctx.bezierCurveTo(222, 176, 240, 280, 232, 512);
  ctx.lineTo(24, 512);
  ctx.bezierCurveTo(16, 280, 34, 176, 88, 152);
  ctx.closePath();
  ctx.fill();
  return c;
}

/* ───────────────────────────── Caching API ───────────────────────────── */

const cache = new Map<string, HTMLCanvasElement>();
const MAX_CACHE = 160;

function cached(key: string, build: () => HTMLCanvasElement): HTMLCanvasElement {
  const hit = cache.get(key);
  if (hit) return hit;
  const made = build();
  if (cache.size >= MAX_CACHE) {
    const first = cache.keys().next().value;
    if (first) cache.delete(first);
  }
  cache.set(key, made);
  return made;
}

function palKey(c: CharacterPalette): string {
  return `${c.primary}${c.secondary}${c.glow}`;
}

function toBuildPalette(c: CharacterPalette): BuildPalette {
  return { ...c };
}

export function getHeadCanvas(headId: string, colors: CharacterPalette): HTMLCanvasElement {
  return cached(`h:${headId}:${palKey(colors)}`, () => {
    const c = makeCanvas(ART_SIZE, ART_SIZE);
    const ctx = c.getContext('2d')!;
    const p = toBuildPalette(colors);
    if (headId.startsWith('custom:')) {
      drawCustomHead(ctx, headId, p);
    } else {
      const fn = HEAD_DRAWERS[headId] ?? HEAD_DRAWERS[Object.keys(HEAD_DRAWERS)[0]];
      fn(ctx, p);
    }
    return c;
  });
}

export function getBodyCanvas(bodyId: string, colors: CharacterPalette): HTMLCanvasElement {
  return cached(`b:${bodyId}:${palKey(colors)}`, () => {
    const c = makeCanvas(ART_SIZE, ART_SIZE);
    const ctx = c.getContext('2d')!;
    drawBody(ctx, bodyId, toBuildPalette(colors));
    return c;
  });
}

export function getWeaponCanvas(kind: WeaponKind, colors: CharacterPalette): HTMLCanvasElement {
  return cached(`w:${kind}:${palKey(colors)}`, () => {
    const c = makeCanvas(ART_SIZE, ART_SIZE);
    const ctx = c.getContext('2d')!;
    drawWeapon(ctx, kind, toBuildPalette(colors));
    return c;
  });
}

export function getSummonCanvas(kind: string, colors: CharacterPalette): HTMLCanvasElement {
  return cached(`s:${kind}:${palKey(colors)}`, () => {
    const c = makeCanvas(512, 640);
    const ctx = c.getContext('2d')!;
    drawSummon(ctx, kind, toBuildPalette(colors));
    return c;
  });
}

export function getAirCanvas(colors: CharacterPalette): HTMLCanvasElement {
  return cached(`air:${palKey(colors)}`, () => {
    const c = makeCanvas(ART_SIZE, ART_SIZE);
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = linGrad(ctx, 0, 0, 512, 512, [[0, colors.glow], [0.5, colors.primary], [1, colors.secondary]]);
    ctx.fillRect(0, 0, 512, 512);
    // soft white cloud blobs
    for (let i = 0; i < 12; i++) {
      const x = 60 + Math.random() * 392;
      const y = 80 + Math.random() * 352;
      const r = 50 + Math.random() * 60;
      ctx.fillStyle = radGrad(ctx, x, y, 2, r, [[0, 'rgba(255,255,255,0.55)'], [1, 'rgba(255,255,255,0)']]);
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    ctx.strokeStyle = hexToRgba(colors.secondary, 0.5);
    ctx.lineWidth = 10;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.ellipse(256, 256, 90 + i * 40, 70 + i * 30, i * 0.7, 0, Math.PI * 1.3);
      ctx.stroke();
    }
    return c;
  });
}

export function getCharacterHeadThumb(character: CharacterDef): HTMLCanvasElement {
  return getHeadCanvas(character.art.head, character.colors);
}

const fxCache = new Map<string, HTMLCanvasElement>();
export function getFxCanvas(kind: 'glow' | 'spark' | 'ring' | 'crescent' | 'speedlines' | 'afterimage' | 'mandala' | 'rune' | 'portal' | 'seal'): HTMLCanvasElement {
  let c = fxCache.get(kind);
  if (c) return c;
  switch (kind) {
    case 'glow':
      c = makeGlowCanvas(128);
      break;
    case 'spark':
      c = makeSparkCanvas(64);
      break;
    case 'ring':
      c = makeRingCanvas(256);
      break;
    case 'crescent':
      c = makeCrescentCanvas(512, 256);
      break;
    case 'speedlines':
      c = makeSpeedLinesCanvas(512, 512);
      break;
    case 'afterimage':
      c = makeAfterimageCanvas();
      break;
    default:
      c = makeMandalaCanvas(512, kind);
      break;
  }
  fxCache.set(kind, c);
  return c;
}

export function clearArtCache(): void {
  cache.clear();
}

/** Small helper for tests: all built-in IDs that have dedicated head art. */
export const HEAD_ART_IDS = Object.keys(HEAD_DRAWERS);
export { cutEyeHoles, drawWebMaskPattern, withClip, hexToRgba, rr, poly, line, mirror };
