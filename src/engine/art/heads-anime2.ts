import {
  ART_FACE,
  curve,
  ellipse,
  glowDot,
  hexToRgba,
  line,
  linGrad,
  metal,
  mirroredEllipse,
  mirroredPoly,
  poly,
  radGrad,
  rr,
  shade,
  type BuildPalette,
  type Ctx,
} from './core';

const CY = ART_FACE.eyeY;
const LX = ART_FACE.leftEyeX;
const RX = ART_FACE.rightEyeX;

/* ───────────────────────────── JUJUTSU KAISEN ───────────────────────────── */

export function headGojo(ctx: Ctx, p: BuildPalette): void {
  // Tall white spikes
  const hair: Array<[number, number]> = [
    [132, 236],
    [96, 156],
    [152, 168],
    [132, 74],
    [186, 140],
    [190, 30],
    [226, 124],
    [248, 0],
    [272, 118],
    [314, 12],
    [326, 130],
    [388, 54],
    [370, 160],
    [420, 146],
    [380, 236],
    [350, 196],
    [306, 176],
    [256, 166],
    [206, 176],
    [162, 196],
  ];
  poly(ctx, hair, linGrad(ctx, 96, 0, 420, 236, [[0, '#ffffff'], [0.45, '#e5edf8'], [0.8, '#b6c6dd'], [1, '#8199bd']]), '#5d7295', 6);
  for (const [x0, y0, x1, y1] of [
    [154, 186, 138, 110],
    [200, 166, 196, 54],
    [250, 158, 248, 26],
    [304, 164, 318, 40],
    [356, 186, 382, 92],
  ] as const) {
    line(ctx, x0, y0, x1, y1, hexToRgba('#ffffff', 0.95), 4);
  }
  // Side tufts
  mirroredPoly(ctx, [[132, 230], [158, 194], [162, 292], [142, 272]], '#e5edf8', '#5d7295', 4);

  // Black blindfold wrapping the eyes
  ctx.beginPath();
  ctx.moveTo(132, 244);
  ctx.quadraticCurveTo(256, 214, 380, 244);
  ctx.lineTo(386, 298);
  ctx.quadraticCurveTo(256, 270, 126, 298);
  ctx.closePath();
  ctx.fillStyle = linGrad(ctx, 126, 226, 386, 300, [[0, '#1f2635'], [0.3, '#0b0e16'], [0.55, '#171c28'], [0.8, '#080a10'], [1, '#1a2030']]);
  ctx.fill();
  ctx.strokeStyle = '#04060a';
  ctx.lineWidth = 6;
  ctx.stroke();
  // Folds
  line(ctx, 158, 254, 354, 258, hexToRgba('#47546e', 0.7), 4);
  line(ctx, 150, 274, 362, 278, hexToRgba('#2e384c', 0.8), 4);
  // Side straps
  line(ctx, 132, 250, 118, 320, '#0b0e16', 14);
  line(ctx, 380, 250, 394, 320, '#0b0e16', 14);
  // Blue glint leaking from beneath the blindfold
  ctx.save();
  ctx.globalAlpha = 0.55;
  glowDot(ctx, LX, CY, 26, p.glow);
  glowDot(ctx, RX, CY, 26, p.glow);
  ctx.restore();
}

export function headSukuna(ctx: Ctx, p: BuildPalette): void {
  // Pink spiky hair
  const hair: Array<[number, number]> = [
    [136, 226],
    [98, 122],
    [160, 156],
    [140, 44],
    [192, 128],
    [216, 14],
    [242, 120],
    [268, 2],
    [288, 120],
    [328, 16],
    [326, 128],
    [382, 46],
    [356, 156],
    [416, 124],
    [376, 226],
    [346, 190],
    [308, 170],
    [256, 162],
    [204, 170],
    [166, 190],
  ];
  poly(ctx, hair, linGrad(ctx, 98, 0, 416, 226, [[0, '#ffd0d8'], [0.35, '#ff8fa3'], [0.75, '#d94a63'], [1, '#7a1f33']]), '#4a0f1e', 6);
  for (const [x0, y0, x1, y1] of [
    [158, 180, 140, 98],
    [204, 164, 214, 50],
    [256, 158, 268, 34],
    [308, 164, 328, 48],
    [354, 180, 378, 100],
  ] as const) {
    line(ctx, x0, y0, x1, y1, hexToRgba('#ffe3e8', 0.7), 4);
  }
  // Sideburns
  mirroredPoly(ctx, [[136, 226], [158, 192], [162, 292], [140, 276]], '#e06a80', '#4a0f1e', 4);

  // Cursed markings (King of Curses)
  const ink = '#160d16';
  // Forehead lines
  line(ctx, 206, 188, 222, 206, ink, 6);
  line(ctx, 306, 188, 290, 206, ink, 6);
  curve(ctx, [[242, 198], [256, 208], [270, 198]], ink, 5);
  // Under-eye strikes
  const marks: Array<[number, number, number, number]> = [
    [178, 292, 234, 300],
    [180, 302, 230, 310],
    [334, 292, 278, 300],
    [332, 302, 282, 310],
  ];
  for (const [x0, y0, x1, y1] of marks) {
    line(ctx, x0, y0, x1, y1, ink, 6);
    line(ctx, x0 + (x0 < 256 ? -6 : 6), y0 + 14, x1 + (x0 < 256 ? -6 : 6), y1 + 12, ink, 5);
  }
  // Nose bridge
  line(ctx, 244, 280, 268, 280, ink, 5);
  // Extra eye slits beneath the eyes
  for (const ex of [LX + 2, RX - 2]) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(ex - 20, 326);
    ctx.quadraticCurveTo(ex, 314, ex + 20, 326);
    ctx.quadraticCurveTo(ex, 334, ex - 20, 326);
    ctx.closePath();
    ctx.fillStyle = '#1a0c12';
    ctx.fill();
    ctx.strokeStyle = '#ff4d5e';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();
  }
  // White kimono collar
  poly(ctx, [[128, 512], [160, 448], [226, 478], [256, 492], [286, 478], [352, 448], [384, 512]], linGrad(ctx, 128, 448, 384, 512, [[0, '#f5efe6'], [1, '#b8ad9e']]), '#3a2f28', 5);
  poly(ctx, [[226, 512], [256, 488], [286, 512]], '#181018', '#050308', 4);
  line(ctx, 176, 486, 220, 504, '#160d16', 5);
  line(ctx, 336, 486, 292, 504, '#160d16', 5);
}

export function headToji(ctx: Ctx, p: BuildPalette): void {
  // Short messy black hair
  const hair: Array<[number, number]> = [
    [140, 222],
    [132, 140],
    [162, 108],
    [180, 56],
    [218, 82],
    [250, 34],
    [278, 78],
    [314, 42],
    [334, 88],
    [374, 78],
    [384, 140],
    [386, 222],
    [360, 168],
    [320, 146],
    [256, 138],
    [192, 146],
    [158, 172],
  ];
  poly(ctx, hair, linGrad(ctx, 132, 34, 386, 222, [[0, '#2f3542'], [0.45, '#14171f'], [1, '#05070a']]), '#020304', 6);
  for (const [x0, y0, x1, y1] of [
    [164, 180, 164, 122],
    [204, 160, 194, 94],
    [252, 152, 252, 60],
    [306, 158, 320, 88],
    [350, 182, 356, 118],
  ] as const) {
    line(ctx, x0, y0, x1, y1, hexToRgba('#566075', 0.55), 4);
  }
  // Sideburns
  mirroredPoly(ctx, [[140, 218], [160, 180], [164, 286], [144, 264]], '#10131a', '#020304', 4);

  // Scar at the corner of the mouth
  line(ctx, 292, 336, 312, 366, '#8f3a3a', 6);
  line(ctx, 298, 340, 304, 348, '#ffd6d6', 2);

  // Tight black shirt collar
  poly(ctx, [[146, 512], [168, 444], [228, 472], [256, 480], [284, 472], [344, 444], [366, 512]], linGrad(ctx, 146, 444, 366, 512, [[0, '#252a33'], [1, '#07090d']]), '#020304', 6);
  curve(ctx, [[204, 470], [256, 488], [308, 470]], '#3f4858', 4);
  glowDot(ctx, LX, CY, 22, p.glow);
  glowDot(ctx, RX, CY, 22, p.glow);
}

/* ───────────────────────────── DEMON SLAYER ───────────────────────────── */

export function headTanjiro(ctx: Ctx, p: BuildPalette): void {
  // Burgundy spiky hair
  const hair: Array<[number, number]> = [
    [128, 286],
    [100, 192],
    [146, 176],
    [118, 88],
    [176, 134],
    [190, 26],
    [228, 118],
    [256, 4],
    [286, 118],
    [322, 26],
    [336, 134],
    [394, 88],
    [366, 176],
    [414, 192],
    [386, 286],
    [356, 226],
    [328, 326],
    [298, 228],
    [256, 202],
    [214, 228],
    [184, 326],
    [154, 226],
  ];
  poly(ctx, hair, linGrad(ctx, 100, 4, 414, 326, [[0, '#c2475a'], [0.4, '#7a1f2b'], [0.8, '#451019'], [1, '#22070c']]), '#160408', 6);
  for (const [x0, y0, x1, y1] of [
    [152, 190, 138, 118],
    [200, 166, 196, 64],
    [256, 158, 256, 44],
    [312, 166, 320, 64],
    [360, 190, 378, 118],
  ] as const) {
    line(ctx, x0, y0, x1, y1, hexToRgba('#d96a7a', 0.6), 4);
  }
  // Sideburns
  line(ctx, 180, 240, 190, 302, '#7a1f2b', 12);
  line(ctx, 332, 240, 322, 302, '#7a1f2b', 12);

  // Forehead scar
  poly(ctx, [[188, 158], [210, 146], [232, 168], [222, 198], [206, 180], [194, 194], [184, 176]], hexToRgba('#8a1a1a', 0.85), '#4a0707', 3);

  // Hanafuda earrings
  for (const [x, rot] of [[142, -0.16], [370, 0.16]] as const) {
    ctx.save();
    ctx.translate(x, 330);
    ctx.rotate(rot);
    rr(ctx, { x: -17, y: -34, w: 34, h: 76, r: 5, fill: linGrad(ctx, -17, -34, 17, 42, [[0, '#fff8ec'], [1, '#dccbb4']]), stroke: '#2a1414', lw: 4 });
    ellipse(ctx, 0, 2, 10, 10, '#d7263d', '#7a0d20', 2);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      line(ctx, Math.cos(a) * 12, 2 + Math.sin(a) * 12, Math.cos(a) * 16, 2 + Math.sin(a) * 16, '#d7263d', 3);
    }
    line(ctx, -17, -12, 17, -12, '#b3323f', 3);
    ctx.restore();
  }

  // Green checkered haori collar
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(122, 512);
  ctx.lineTo(150, 440);
  ctx.lineTo(214, 468);
  ctx.lineTo(256, 478);
  ctx.lineTo(298, 468);
  ctx.lineTo(362, 440);
  ctx.lineTo(390, 512);
  ctx.closePath();
  ctx.clip();
  ctx.fillStyle = '#0f1a17';
  ctx.fillRect(100, 430, 312, 90);
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 14; x++) {
      if ((x + y) % 2 === 0) {
        ctx.fillStyle = '#1f8a70';
        ctx.fillRect(112 + x * 22, 434 + y * 22, 23, 23);
      }
    }
  }
  ctx.restore();
  ctx.strokeStyle = '#06100d';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(122, 512);
  ctx.lineTo(150, 440);
  ctx.lineTo(214, 468);
  ctx.lineTo(256, 478);
  ctx.lineTo(298, 468);
  ctx.lineTo(362, 440);
  ctx.lineTo(390, 512);
  ctx.stroke();
  poly(ctx, [[220, 512], [256, 482], [292, 512]], '#141820', '#05070b', 4);
  glowDot(ctx, LX, CY, 24, p.glow);
  glowDot(ctx, RX, CY, 24, p.glow);
}

export function headZenitsu(ctx: Ctx, p: BuildPalette): void {
  // Yellow-orange bob with straight fringe
  const hair: Array<[number, number]> = [
    [114, 398],
    [96, 276],
    [112, 160],
    [170, 86],
    [256, 58],
    [342, 86],
    [400, 160],
    [416, 276],
    [398, 398],
    [358, 400],
    [344, 246],
    [318, 198],
    [286, 218],
    [256, 192],
    [226, 218],
    [194, 198],
    [168, 246],
    [154, 400],
  ];
  poly(ctx, hair, linGrad(ctx, 100, 60, 412, 400, [[0, '#fff2a8'], [0.35, '#ffd24a'], [0.7, '#ff9a1f'], [1, '#b35c00']]), '#5c3000', 6);
  // Fringe strand lines
  for (const [x, y1] of [
    [180, 250],
    [214, 238],
    [256, 214],
    [298, 238],
    [332, 250],
  ] as const) {
    line(ctx, x, 190, x, y1, hexToRgba('#b35c00', 0.55), 4);
  }
  // Highlights
  curve(ctx, [[144, 200], [176, 132], [238, 92]], '#fff7cf', 7);
  curve(ctx, [[368, 200], [336, 132], [274, 92]], '#fff7cf', 7);
  // Ear tufts
  mirroredPoly(ctx, [[118, 286], [148, 264], [152, 352], [122, 372]], '#ffb02e', '#5c3000', 4);
  // Brown uniform collar
  poly(ctx, [[120, 512], [154, 440], [214, 468], [256, 480], [298, 468], [358, 440], [392, 512]], linGrad(ctx, 120, 440, 392, 512, [[0, '#6b4a2a'], [1, '#2b1b0c']]), '#160c05', 5);
  poly(ctx, [[212, 512], [256, 480], [300, 512]], '#f2e6d0', '#5c4a32', 4);
  glowDot(ctx, LX, CY, 26, '#fff2a8');
  glowDot(ctx, RX, CY, 26, '#fff2a8');
}

export function headRengoku(ctx: Ctx, p: BuildPalette): void {
  // Flame-swept golden-red hair
  const hair: Array<[number, number]> = [
    [122, 272],
    [86, 176],
    [144, 180],
    [112, 88],
    [178, 138],
    [176, 34],
    [224, 118],
    [256, 2],
    [288, 118],
    [336, 34],
    [334, 138],
    [400, 88],
    [368, 180],
    [426, 176],
    [390, 272],
    [356, 208],
    [332, 170],
    [256, 156],
    [180, 170],
    [156, 208],
  ];
  poly(ctx, hair, linGrad(ctx, 90, 0, 420, 272, [[0, '#ffdf6a'], [0.35, '#ffb02e'], [0.7, '#e62429'], [1, '#8a0f14']]), '#4a0709', 6);
  // Flame streaks
  for (const [x0, y0, x1, y1] of [
    [152, 196, 124, 118],
    [196, 172, 192, 66],
    [256, 160, 256, 38],
    [316, 172, 320, 66],
    [360, 196, 388, 118],
  ] as const) {
    line(ctx, x0, y0, x1, y1, hexToRgba('#fff2a8', 0.75), 5);
  }
  // Thick fiery eyebrows
  curve(ctx, [[166, 236], [204, 222], [242, 238]], '#7a2a00', 11);
  curve(ctx, [[346, 236], [308, 222], [270, 238]], '#7a2a00', 11);

  // White cape collar with flame-red hem
  poly(ctx, [[84, 512], [112, 424], [182, 456], [256, 472], [330, 456], [400, 424], [428, 512]], linGrad(ctx, 84, 424, 428, 512, [[0, '#fff7e6'], [0.6, '#e8d8bd'], [1, '#b89a72']]), '#4a2c14', 6);
  // Flame tongues at the hem
  for (let i = 0; i < 6; i++) {
    const x = 104 + i * 56;
    poly(ctx, [[x, 512], [x + 16, 480], [x + 30, 500], [x + 42, 472], [x + 56, 512]], i % 2 === 0 ? '#e62429' : '#ff7a18', '#7a0d12', 3);
  }
  poly(ctx, [[214, 512], [256, 474], [298, 512]], '#1a1c24', '#05060a', 4);
  for (const x of [236, 276]) ellipse(ctx, x, 498, 5, 5, '#ffcf5a', '#6b4408', 2);
  glowDot(ctx, LX, CY, 30, '#ffb347');
  glowDot(ctx, RX, CY, 30, '#ffb347');
}

/* ───────────────────────────── ONE PIECE ───────────────────────────── */

export function headLuffy(ctx: Ctx, p: BuildPalette): void {
  // Messy black hair peeking under the straw hat
  const hair: Array<[number, number]> = [
    [124, 250],
    [100, 190],
    [146, 200],
    [130, 140],
    [184, 178],
    [210, 128],
    [256, 172],
    [302, 128],
    [328, 178],
    [382, 140],
    [366, 200],
    [412, 190],
    [388, 250],
    [354, 218],
    [316, 226],
    [296, 312],
    [272, 226],
    [256, 210],
    [240, 226],
    [216, 312],
    [196, 226],
    [158, 218],
  ];
  poly(ctx, hair, linGrad(ctx, 100, 130, 412, 312, [[0, '#2b3140'], [0.5, '#12151d'], [1, '#050609']]), '#020304', 6);

  // Straw hat — brim, crown, red ribbon
  ellipse(ctx, 256, 182, 204, 54, linGrad(ctx, 52, 130, 460, 236, [[0, '#ffe08a'], [0.35, '#f2c14e'], [0.7, '#c58a24'], [1, '#7a4c0e']]), '#4a2c06', 7, -0.02);
  // Weave lines on brim
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(256, 182, 190, 44, 0, 0, Math.PI * 2);
  ctx.clip();
  for (let i = 0; i < 7; i++) {
    ctx.beginPath();
    ctx.ellipse(256, 160 + i * 10, 180, 40, -0.02, 0, Math.PI * 2);
    ctx.strokeStyle = hexToRgba('#8a5a12', 0.35);
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  ctx.restore();
  // Crown
  ctx.beginPath();
  ctx.moveTo(166, 178);
  ctx.bezierCurveTo(160, 116, 196, 74, 256, 72);
  ctx.bezierCurveTo(316, 74, 352, 116, 346, 178);
  ctx.quadraticCurveTo(256, 150, 166, 178);
  ctx.closePath();
  ctx.fillStyle = linGrad(ctx, 160, 72, 352, 180, [[0, '#ffe89c'], [0.4, '#f2c14e'], [0.8, '#b97c1c'], [1, '#7a4c0e']]);
  ctx.fill();
  ctx.strokeStyle = '#4a2c06';
  ctx.lineWidth = 7;
  ctx.stroke();
  // Red ribbon
  ctx.beginPath();
  ctx.moveTo(166, 166);
  ctx.quadraticCurveTo(256, 138, 346, 166);
  ctx.lineTo(346, 188);
  ctx.quadraticCurveTo(256, 160, 166, 188);
  ctx.closePath();
  ctx.fillStyle = '#e62429';
  ctx.fill();
  ctx.strokeStyle = '#6b0c10';
  ctx.lineWidth = 4;
  ctx.stroke();
  // Crown weave highlights
  line(ctx, 196, 118, 206, 166, hexToRgba('#fff2c2', 0.65), 4);
  line(ctx, 256, 96, 256, 156, hexToRgba('#fff2c2', 0.5), 4);
  line(ctx, 316, 118, 306, 166, hexToRgba('#fff2c2', 0.65), 4);

  // Scar under the eye
  curve(ctx, [[300, 292], [314, 298], [318, 310]], '#7a3a1a', 4);
  line(ctx, 303, 290, 305, 300, '#7a3a1a', 3);

  // Gear 5 white cloud scarf
  const clouds: Array<[number, number, number, number]> = [
    [128, 476, 54, 34],
    [182, 464, 50, 32],
    [246, 480, 62, 36],
    [310, 466, 56, 34],
    [374, 478, 56, 34],
  ];
  for (const [x, y, rx, ry] of clouds) {
    ellipse(ctx, x, y + 10, rx + 8, ry, '#c9a24a', '#8a5a12', 4);
    ellipse(ctx, x, y, rx, ry, '#fffdf5', '#d9c9a4', 3);
  }
  poly(ctx, [[236, 512], [256, 488], [276, 512]], '#e62429', '#6b0c10', 4);
  glowDot(ctx, LX, CY, 26, p.glow);
  glowDot(ctx, RX, CY, 26, p.glow);
}

export function headZoro(ctx: Ctx, p: BuildPalette): void {
  // Short green spiky hair
  const hair: Array<[number, number]> = [
    [138, 226],
    [126, 146],
    [160, 118],
    [166, 66],
    [202, 96],
    [224, 44],
    [256, 86],
    [288, 40],
    [310, 94],
    [350, 64],
    [352, 116],
    [386, 144],
    [376, 226],
    [354, 172],
    [316, 148],
    [256, 142],
    [196, 148],
    [158, 172],
  ];
  poly(ctx, hair, linGrad(ctx, 126, 40, 386, 228, [[0, '#9dffc0'], [0.35, '#2fbf5a'], [0.75, '#166b3a'], [1, '#062816']]), '#031a0d', 6);
  for (const [x0, y0, x1, y1] of [
    [164, 184, 158, 136],
    [204, 166, 204, 100],
    [256, 160, 260, 84],
    [308, 164, 314, 98],
    [350, 186, 356, 138],
  ] as const) {
    line(ctx, x0, y0, x1, y1, hexToRgba('#c9ffdc', 0.65), 4);
  }
  // Sideburns
  mirroredPoly(ctx, [[138, 224], [158, 186], [162, 280], [142, 264]], '#228f48', '#031a0d', 4);

  // Eye scar (Zoro's left eye, viewer right)
  line(ctx, 310, 232, 300, 302, '#8f3a3a', 5);
  line(ctx, 306, 238, 302, 266, '#ffd6d6', 2);

  // Three gold earrings on his left ear (viewer left)
  for (let i = 0; i < 3; i++) {
    const x = 132 - i * 6;
    const y = 322 + i * 16;
    line(ctx, x, y - 12, x, y, '#ffcf4a', 3);
    ellipse(ctx, x, y + 4, 5, 10, radGrad(ctx, x - 1, y + 2, 0, 10, [[0, '#fff6c9'], [0.5, '#ffcf4a'], [1, '#8a5a12']]), '#5c3a08', 2);
  }

  // Dark green coat collar + red sash peek
  poly(ctx, [[122, 512], [150, 442], [216, 470], [256, 482], [296, 470], [362, 442], [390, 512]], linGrad(ctx, 122, 442, 390, 512, [[0, '#1f5a3c'], [1, '#071a10']]), '#02100a', 6);
  poly(ctx, [[216, 512], [256, 482], [296, 512]], '#b3323f', '#4a0a12', 4);
  glowDot(ctx, LX, CY, 24, p.glow);
  glowDot(ctx, RX, CY, 24, p.glow);
}

export function headAce(ctx: Ctx, p: BuildPalette): void {
  // Black messy hair
  const hair: Array<[number, number]> = [
    [122, 264],
    [98, 196],
    [146, 204],
    [130, 146],
    [184, 180],
    [208, 132],
    [256, 172],
    [304, 132],
    [328, 180],
    [382, 146],
    [366, 204],
    [414, 196],
    [390, 264],
    [356, 226],
    [312, 322],
    [290, 226],
    [256, 208],
    [222, 226],
    [200, 322],
    [156, 226],
  ];
  poly(ctx, hair, linGrad(ctx, 100, 130, 414, 322, [[0, '#2b3140'], [0.5, '#12151d'], [1, '#050609']]), '#020304', 6);

  // Orange cowboy hat
  ellipse(ctx, 256, 184, 204, 54, linGrad(ctx, 52, 130, 460, 238, [[0, '#ffc266'], [0.35, '#ff7a18'], [0.72, '#c24a08'], [1, '#6b2402']]), '#3d1400', 7, -0.02);
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(256, 184, 190, 44, 0, 0, Math.PI * 2);
  ctx.clip();
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.ellipse(256, 158 + i * 12, 180, 38, -0.02, 0, Math.PI * 2);
    ctx.strokeStyle = hexToRgba('#7a2a00', 0.35);
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  ctx.restore();
  // Crown
  ctx.beginPath();
  ctx.moveTo(166, 178);
  ctx.bezierCurveTo(160, 112, 196, 68, 256, 66);
  ctx.bezierCurveTo(316, 68, 352, 112, 346, 178);
  ctx.quadraticCurveTo(256, 150, 166, 178);
  ctx.closePath();
  ctx.fillStyle = linGrad(ctx, 160, 66, 352, 180, [[0, '#ffb347'], [0.4, '#ff7a18'], [0.8, '#b8390a'], [1, '#6b2402']]);
  ctx.fill();
  ctx.strokeStyle = '#3d1400';
  ctx.lineWidth = 7;
  ctx.stroke();
  // Hat band
  ctx.beginPath();
  ctx.moveTo(166, 164);
  ctx.quadraticCurveTo(256, 136, 346, 164);
  ctx.lineTo(346, 188);
  ctx.quadraticCurveTo(256, 160, 166, 188);
  ctx.closePath();
  ctx.fillStyle = '#7a1608';
  ctx.fill();
  ctx.strokeStyle = '#2e0702';
  ctx.lineWidth = 4;
  ctx.stroke();
  // Red bead string + gold medallions
  for (let i = 0; i < 15; i++) {
    const t = i / 14;
    const x = 176 + t * 160;
    const y = 180 + Math.sin(t * Math.PI) * -17 + 6;
    ellipse(ctx, x, y, 5.5, 5.5, radGrad(ctx, x - 1, y - 1, 0, 6, [[0, '#ffb3a8'], [0.5, '#d7263d'], [1, '#6b0c10']]), '#3d0608', 1.5);
  }
  ellipse(ctx, 216, 170, 16, 16, radGrad(ctx, 214, 168, 1, 16, [[0, '#fff6c9'], [0.5, '#ffcf4a'], [1, '#8a5a12']]), '#4a2c06', 3);
  ellipse(ctx, 296, 170, 16, 16, radGrad(ctx, 294, 168, 1, 16, [[0, '#fff6c9'], [0.5, '#ffcf4a'], [1, '#8a5a12']]), '#4a2c06', 3);
  // Smiley marks on medallions
  line(ctx, 208, 168, 214, 168, '#4a2c06', 2.5);
  line(ctx, 218, 168, 224, 168, '#4a2c06', 2.5);
  curve(ctx, [[209, 174], [216, 179], [223, 174]], '#4a2c06', 2.5);
  line(ctx, 288, 168, 294, 168, '#4a2c06', 2.5);
  line(ctx, 298, 168, 304, 168, '#4a2c06', 2.5);
  curve(ctx, [[289, 174], [296, 179], [303, 174]], '#4a2c06', 2.5);

  // Freckles
  for (const [x, y] of [
    [196, 312], [208, 320], [184, 322], [322, 312], [310, 320], [334, 322], [240, 312], [276, 312],
  ] as const) {
    ellipse(ctx, x, y, 3, 3, hexToRgba('#8a4a2a', 0.75));
  }

  // Shirtless collar / necklace beads
  poly(ctx, [[116, 512], [150, 458], [218, 486], [256, 494], [294, 486], [362, 458], [396, 512]], linGrad(ctx, 116, 458, 396, 512, [[0, '#d99a6c'], [0.5, '#b87345'], [1, '#7a4524']]), '#3d1c0c', 5);
  ctx.strokeStyle = '#7a1608';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(256, 478, 86, 0.18, Math.PI - 0.18);
  ctx.stroke();
  glowDot(ctx, LX, CY, 26, '#ffb347');
  glowDot(ctx, RX, CY, 26, '#ffb347');
}
