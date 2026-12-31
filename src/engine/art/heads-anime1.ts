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

/* ───────────────────────────── DRAGON BALL ───────────────────────────── */

export function headGoku(ctx: Ctx, p: BuildPalette): void {
  // Ultra Instinct silver spikes
  const hair: Array<[number, number]> = [
    [138, 226],
    [96, 128],
    [156, 156],
    [128, 48],
    [188, 130],
    [186, 18],
    [226, 126],
    [256, 0],
    [286, 126],
    [326, 18],
    [324, 130],
    [384, 48],
    [356, 156],
    [416, 128],
    [374, 226],
    [340, 188],
    [310, 168],
    [256, 160],
    [202, 168],
    [172, 188],
  ];
  poly(ctx, hair, linGrad(ctx, 110, 0, 400, 230, [[0, '#ffffff'], [0.45, '#d7e6fb'], [1, '#7f9dca']]), '#47628f', 6);
  // Inner spike lines
  const spikes: Array<[number, number, number, number]> = [
    [160, 184, 140, 84],
    [206, 166, 196, 52],
    [256, 160, 256, 34],
    [306, 166, 316, 52],
    [352, 184, 372, 84],
  ];
  for (const [x0, y0, x1, y1] of spikes) line(ctx, x0, y0, x1, y1, hexToRgba('#ffffff', 0.75), 4);
  // Sideburn wisps
  mirroredPoly(ctx, [[140, 218], [158, 196], [162, 274], [144, 258]], '#cfe0fa', '#5f7fae', 4);
  // Blue energy glint
  glowDot(ctx, 256, 130, 90, p.glow);
  glowDot(ctx, LX, CY, 30, '#dff1ff');
  glowDot(ctx, RX, CY, 30, '#dff1ff');
}

export function headVegeta(ctx: Ctx, p: BuildPalette): void {
  // Super Saiyan Blue flame hair with widow's peak
  const hair: Array<[number, number]> = [
    [136, 250],
    [100, 140],
    [158, 160],
    [140, 54],
    [192, 136],
    [212, 24],
    [244, 132],
    [256, 0],
    [268, 132],
    [300, 24],
    [320, 136],
    [372, 54],
    [354, 160],
    [412, 140],
    [376, 250],
    [352, 206],
    [322, 182],
    [292, 210],
    [270, 184],
    [256, 228],
    [242, 184],
    [220, 210],
    [190, 182],
    [160, 206],
  ];
  poly(ctx, hair, linGrad(ctx, 100, 0, 410, 250, [[0, '#e0f5ff'], [0.35, '#6fd6ff'], [0.7, '#1f6fe0'], [1, '#0c2f8a']]), '#0a1f5c', 6);
  for (const [x0, y0, x1, y1] of [
    [156, 190, 142, 92],
    [206, 180, 208, 64],
    [256, 190, 256, 44],
    [306, 180, 304, 64],
    [356, 190, 370, 92],
  ] as const) {
    line(ctx, x0, y0, x1, y1, hexToRgba('#b9ecff', 0.7), 4);
  }
  // Sideburns
  mirroredPoly(ctx, [[138, 246], [158, 206], [164, 306], [144, 284]], '#2f8ae6', '#0a1f5c', 4);
  glowDot(ctx, 256, 148, 96, p.glow);
  glowDot(ctx, LX, CY, 28, '#bfeaff');
  glowDot(ctx, RX, CY, 28, '#bfeaff');
}

export function headFrieza(ctx: Ctx, p: BuildPalette): void {
  // White cranial dome (final form)
  ctx.beginPath();
  ctx.moveTo(126, 300);
  ctx.bezierCurveTo(104, 180, 142, 66, 256, 36);
  ctx.bezierCurveTo(370, 66, 408, 180, 386, 300);
  ctx.bezierCurveTo(356, 224, 316, 190, 256, 180);
  ctx.bezierCurveTo(196, 190, 156, 224, 126, 300);
  ctx.closePath();
  ctx.fillStyle = linGrad(ctx, 120, 40, 392, 300, [[0, '#ffffff'], [0.38, '#eceaf7'], [0.75, '#b7b3d6'], [1, '#75719f']]);
  ctx.fill();
  ctx.strokeStyle = '#2a2452';
  ctx.lineWidth = 6;
  ctx.stroke();
  // Shine
  curve(ctx, [[178, 130], [206, 84], [252, 62]], '#ffffff', 9);
  // Purple center crown
  poly(ctx, [[226, 184], [246, 74], [256, 44], [266, 74], [286, 184], [256, 200]], linGrad(ctx, 226, 44, 286, 200, [[0, '#c79bff'], [0.5, '#8b4dff'], [1, '#4b1fa8']]), '#2a106b', 5);
  ellipse(ctx, 256, 112, 10, 20, radGrad(ctx, 256, 112, 1, 22, [[0, '#ffd0dc'], [0.5, '#ff4d6d'], [1, '#8f1530']]), '#ff8fa3', 3);
  // Purple temple plates
  mirroredPoly(ctx, [[130, 292], [164, 212], [190, 184], [178, 282], [152, 320]], linGrad(ctx, 130, 184, 190, 320, [[0, '#b787ff'], [1, '#5a2cc0']]), '#2a106b', 5);
  mirroredEllipse(ctx, 168, 252, 13, 30, '#8b4dff', '#2a106b', 4, -0.3);
  // Ear pods
  mirroredEllipse(ctx, 118, 316, 20, 38, '#eceaf7', '#2a2452', 5, -0.15);
  // Neck/cheek hints
  curve(ctx, [[196, 404], [208, 448], [246, 478]], '#8b4dff', 5);
  curve(ctx, [[316, 404], [304, 448], [266, 478]], '#8b4dff', 5);
  glowDot(ctx, 256, 112, 30, p.glow);
}

export function headBroly(ctx: Ctx, p: BuildPalette): void {
  // Wild green-yellow hair
  const hair: Array<[number, number]> = [
    [126, 270],
    [72, 190],
    [136, 190],
    [84, 100],
    [162, 142],
    [138, 42],
    [198, 120],
    [206, 4],
    [242, 112],
    [272, 0],
    [290, 116],
    [334, 18],
    [332, 132],
    [404, 54],
    [380, 152],
    [446, 112],
    [402, 206],
    [444, 208],
    [386, 280],
    [354, 214],
    [310, 182],
    [256, 172],
    [202, 182],
    [158, 214],
  ];
  poly(ctx, hair, linGrad(ctx, 80, 0, 440, 280, [[0, '#e6ff9c'], [0.35, '#a6ff5a'], [0.7, '#2fbf5a'], [1, '#0c6b38']]), '#0b4026', 6);
  for (const [x0, y0, x1, y1] of [
    [150, 200, 106, 126],
    [192, 178, 168, 80],
    [236, 172, 226, 46],
    [276, 172, 288, 44],
    [322, 178, 352, 76],
    [362, 200, 408, 124],
  ] as const) {
    line(ctx, x0, y0, x1, y1, hexToRgba('#f3ffcf', 0.7), 4);
  }
  // Sideburns
  mirroredPoly(ctx, [[132, 262], [158, 214], [160, 320], [140, 304]], '#4bd66a', '#0b4026', 4);
  // Green fur pelt collar
  ctx.beginPath();
  ctx.moveTo(64, 512);
  for (let i = 0; i <= 16; i++) {
    const x = 64 + i * 24;
    const top = i % 2 === 0 ? 424 : 396;
    ctx.lineTo(x, top);
    ctx.lineTo(x + 12, i % 2 === 0 ? 448 : 420);
  }
  ctx.lineTo(448, 512);
  ctx.closePath();
  ctx.fillStyle = linGrad(ctx, 64, 396, 448, 512, [[0, '#3fbf5a'], [0.5, '#1b6b36'], [1, '#082815']]);
  ctx.fill();
  ctx.strokeStyle = '#052012';
  ctx.lineWidth = 6;
  ctx.stroke();
  // Gold necklace
  ctx.strokeStyle = '#ffd24a';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(256, 430, 70, 0.15, Math.PI - 0.15);
  ctx.stroke();
  glowDot(ctx, 256, 140, 80, p.glow);
}

/* ───────────────────────────── NARUTO ───────────────────────────── */

export function headNaruto(ctx: Ctx, p: BuildPalette): void {
  // Spiky blond hair
  const hair: Array<[number, number]> = [
    [138, 234],
    [100, 150],
    [160, 172],
    [132, 92],
    [192, 144],
    [198, 46],
    [234, 134],
    [256, 22],
    [278, 134],
    [314, 46],
    [320, 144],
    [380, 92],
    [352, 172],
    [412, 150],
    [374, 234],
    [348, 196],
    [310, 178],
    [256, 172],
    [202, 178],
    [164, 196],
  ];
  poly(ctx, hair, linGrad(ctx, 100, 20, 410, 234, [[0, '#fff0a8'], [0.4, '#ffd24a'], [0.8, '#f29a1f'], [1, '#b35c00']]), '#6b3c00', 6);
  for (const [x0, y0, x1, y1] of [
    [160, 190, 136, 118],
    [204, 174, 200, 76],
    [256, 172, 256, 52],
    [308, 174, 312, 76],
    [352, 190, 376, 118],
  ] as const) {
    line(ctx, x0, y0, x1, y1, hexToRgba('#fff7cf', 0.65), 4);
  }
  // Side locks
  mirroredPoly(ctx, [[138, 230], [158, 192], [162, 300], [146, 278]], '#ffcf4a', '#6b3c00', 4);

  // Forehead protector cloth
  ctx.beginPath();
  ctx.moveTo(146, 188);
  ctx.quadraticCurveTo(256, 168, 366, 188);
  ctx.lineTo(362, 226);
  ctx.quadraticCurveTo(256, 208, 150, 226);
  ctx.closePath();
  ctx.fillStyle = linGrad(ctx, 146, 180, 366, 226, [[0, '#2b3f7a'], [0.5, '#16234a'], [1, '#0a1128']]);
  ctx.fill();
  ctx.strokeStyle = '#060b1c';
  ctx.lineWidth = 5;
  ctx.stroke();
  // Metal plate
  rr(ctx, { x: 186, y: 180, w: 140, h: 44, r: 10, fill: metal(ctx, 186, 180, 326, 224, '#c5d1de'), stroke: '#28323d', lw: 5 });
  // Leaf swirl
  ctx.strokeStyle = '#1c252e';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(256, 202, 14, -0.4, Math.PI * 1.5);
  ctx.stroke();
  line(ctx, 256, 202, 243, 214, '#1c252e', 5);
  line(ctx, 256, 202, 272, 190, '#1c252e', 5);
  // Rivets
  for (const x of [198, 232, 280, 314]) ellipse(ctx, x, 188, 3, 3, '#3a4652');

  // Whisker marks on cheeks
  for (const [x, y, dx, dy] of [
    [196, 332, -18, -4],
    [194, 344, -20, 2],
    [198, 356, -16, 8],
  ] as const) {
    line(ctx, x, y, x + dx, y + dy, '#6b3c1a', 5);
    line(ctx, 512 - x, y, 512 - x - dx, y + dy, '#6b3c1a', 5);
  }
  // Orange collar
  poly(ctx, [[124, 512], [152, 444], [212, 468], [256, 464], [300, 468], [360, 444], [388, 512]], linGrad(ctx, 124, 444, 388, 512, [[0, '#ff9a2b'], [1, '#b34a00']]), '#4a1d00', 5);
  poly(ctx, [[214, 512], [256, 466], [298, 512]], '#1c2748', '#080d1e', 4);
  glowDot(ctx, LX, CY, 28, p.glow);
  glowDot(ctx, RX, CY, 28, p.glow);
}

export function headSasuke(ctx: Ctx, p: BuildPalette): void {
  // Raven-black spiky hair with long bangs
  const hair: Array<[number, number]> = [
    [130, 300],
    [100, 196],
    [146, 176],
    [122, 88],
    [178, 132],
    [188, 30],
    [228, 116],
    [256, 6],
    [286, 116],
    [326, 30],
    [334, 132],
    [390, 88],
    [366, 176],
    [412, 196],
    [382, 300],
    [356, 232],
    [330, 238],
    [314, 336],
    [286, 236],
    [256, 206],
    [226, 236],
    [198, 336],
    [182, 238],
    [156, 232],
  ];
  poly(ctx, hair, linGrad(ctx, 100, 20, 410, 336, [[0, '#38446e'], [0.4, '#1b2138'], [1, '#080a12']]), '#03040a', 6);
  for (const [x0, y0, x1, y1] of [
    [154, 184, 140, 116],
    [202, 152, 194, 64],
    [256, 146, 256, 48],
    [310, 152, 320, 66],
    [354, 184, 372, 118],
  ] as const) {
    line(ctx, x0, y0, x1, y1, hexToRgba('#6f84c4', 0.65), 4);
  }
  line(ctx, 176, 240, 196, 310, hexToRgba('#50639e', 0.7), 4);
  line(ctx, 336, 240, 316, 310, hexToRgba('#50639e', 0.7), 4);

  // Sharingan irises
  for (const [ex, flip] of [[LX + 2, 1], [RX - 2, -1]] as const) {
    ellipse(ctx, ex, CY, 18, 18, radGrad(ctx, ex, CY, 1, 18, [[0, '#1a0204'], [0.42, '#3b0408'], [0.47, '#ff2d2d'], [0.85, '#b30f16'], [1, '#3a0205']]), '#160203', 3);
    ellipse(ctx, ex, CY, 5.5, 5.5, '#0b0102');
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.5;
      const tx = ex + Math.cos(a) * 11;
      const ty = CY + Math.sin(a) * 11;
      ctx.save();
      ctx.translate(tx, ty);
      ctx.rotate(a + 0.9);
      ctx.beginPath();
      ctx.arc(0, 0, 4.2, 0, Math.PI * 1.45);
      ctx.strokeStyle = '#120102';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();
    }
    glowDot(ctx, ex, CY, 28, '#ff3b3b');
  }
  // High collar
  poly(ctx, [[150, 512], [160, 440], [216, 464], [256, 472], [296, 464], [352, 440], [362, 512]], linGrad(ctx, 150, 440, 362, 512, [[0, '#777f99'], [1, '#2e3447']]), '#141826', 5);
  // Purple rope belt hint at bottom
  ellipse(ctx, 256, 506, 74, 20, '#6b3fa0', '#2c1550', 4);
  glowDot(ctx, LX, 312, 30, p.glow);
}

export function headKakashi(ctx: Ctx, p: BuildPalette): void {
  // Silver spiky hair swept to one side
  const hair: Array<[number, number]> = [
    [124, 300],
    [92, 198],
    [148, 190],
    [128, 96],
    [180, 142],
    [194, 36],
    [230, 128],
    [274, 22],
    [290, 130],
    [352, 44],
    [344, 140],
    [406, 98],
    [378, 190],
    [422, 208],
    [376, 278],
    [348, 210],
    [296, 186],
    [236, 186],
    [184, 206],
    [152, 250],
  ];
  poly(ctx, hair, linGrad(ctx, 92, 24, 420, 300, [[0, '#ffffff'], [0.4, '#cfd8e6'], [0.75, '#8b9bb4'], [1, '#4d5b73']]), '#232d3e', 6);
  for (const [x0, y0, x1, y1] of [
    [148, 190, 136, 126],
    [194, 166, 200, 66],
    [250, 160, 274, 50],
    [308, 164, 342, 70],
    [358, 188, 390, 124],
  ] as const) {
    line(ctx, x0, y0, x1, y1, hexToRgba('#ffffff', 0.8), 4);
  }
  mirroredPoly(ctx, [[134, 236], [160, 204], [164, 320], [142, 292]], '#aebbd0', '#232d3e', 4);

  // Face mask
  ctx.beginPath();
  ctx.moveTo(196, 312);
  ctx.quadraticCurveTo(226, 296, 256, 300);
  ctx.quadraticCurveTo(286, 296, 316, 312);
  ctx.bezierCurveTo(334, 366, 318, 428, 256, 462);
  ctx.bezierCurveTo(194, 428, 178, 366, 196, 312);
  ctx.closePath();
  ctx.fillStyle = linGrad(ctx, 190, 300, 320, 462, [[0, '#2f3b52'], [0.5, '#182133'], [1, '#0a0f1a']]);
  ctx.fill();
  ctx.strokeStyle = '#050912';
  ctx.lineWidth = 6;
  ctx.stroke();
  curve(ctx, [[206, 344], [256, 330], [306, 344]], '#45557a', 4);
  curve(ctx, [[220, 390], [256, 380], [292, 390]], '#34435f', 4);

  // Tilted forehead protector covering the left eye (viewer right)
  ctx.save();
  ctx.translate(294, 228);
  ctx.rotate(0.28);
  rr(ctx, { x: -90, y: -30, w: 180, h: 62, r: 12, fill: linGrad(ctx, -90, -30, 90, 32, [[0, '#27365f'], [1, '#0a1229']]), stroke: '#050912', lw: 5 });
  rr(ctx, { x: -62, y: -34, w: 128, h: 46, r: 10, fill: metal(ctx, -62, -34, 66, 12, '#c5d1de'), stroke: '#28323d', lw: 5 });
  ctx.strokeStyle = '#1c252e';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(2, -11, 12, -0.4, Math.PI * 1.5);
  ctx.stroke();
  line(ctx, 2, -11, -9, 0, '#1c252e', 4);
  line(ctx, 2, -11, 15, -20, '#1c252e', 4);
  ctx.restore();
  // Mask ties
  curve(ctx, [[360, 262], [390, 300], [376, 340]], '#16234a', 9);
  line(ctx, 368, 262, 404, 318, '#0d1733', 6);
  glowDot(ctx, LX, CY, 30, p.glow);
}

export function headMadara(ctx: Ctx, p: BuildPalette): void {
  // Massive spiky mane behind the shoulders
  const mane: Array<[number, number]> = [
    [70, 512],
    [46, 360],
    [74, 272],
    [42, 150],
    [108, 170],
    [98, 48],
    [164, 112],
    [204, 14],
    [246, 98],
    [300, 10],
    [320, 106],
    [386, 40],
    [370, 142],
    [454, 120],
    [412, 262],
    [462, 330],
    [434, 512],
  ];
  poly(ctx, mane, linGrad(ctx, 50, 20, 460, 512, [[0, '#2a3358'], [0.45, '#111524'], [1, '#05060b']]), '#020308', 7);
  for (const [x0, y0, x1, y1] of [
    [100, 170, 116, 92],
    [140, 250, 104, 210],
    [400, 170, 384, 92],
    [374, 252, 410, 208],
    [90, 390, 122, 320],
    [422, 390, 390, 320],
  ] as const) {
    line(ctx, x0, y0, x1, y1, hexToRgba('#4a5a91', 0.55), 5);
  }
  // Front bangs framing the face
  const bangs: Array<[number, number]> = [
    [148, 290],
    [136, 170],
    [184, 144],
    [188, 50],
    [230, 126],
    [256, 34],
    [282, 126],
    [328, 50],
    [328, 144],
    [376, 170],
    [364, 290],
    [344, 232],
    [322, 318],
    [292, 230],
    [256, 198],
    [220, 230],
    [190, 318],
    [168, 232],
  ];
  poly(ctx, bangs, linGrad(ctx, 136, 34, 380, 318, [[0, '#2f3a63'], [0.45, '#131829'], [1, '#070910']]), '#020308', 6);
  for (const [x0, y0, x1, y1] of [
    [162, 200, 164, 132],
    [210, 180, 224, 96],
    [256, 172, 256, 74],
    [302, 180, 288, 96],
    [350, 200, 350, 132],
  ] as const) {
    line(ctx, x0, y0, x1, y1, hexToRgba('#5a6da8', 0.6), 4);
  }
  // Rinnegan irises
  for (const ex of [LX + 2, RX - 2]) {
    ellipse(ctx, ex, CY, 18, 18, radGrad(ctx, ex, CY, 1, 18, [[0, '#12051c'], [0.35, '#3f2568'], [0.7, '#a06bff'], [1, '#3a1f66']]), '#0c0314', 3);
    for (const r of [13, 9, 5]) ellipse(ctx, ex, CY, r, r, undefined, '#d9c2ff', 2);
    ellipse(ctx, ex, CY, 2.4, 2.4, '#0b0212');
    glowDot(ctx, ex, CY, 28, '#b06bff');
  }
  // Red armor collar
  poly(ctx, [[84, 512], [116, 430], [186, 452], [226, 430], [256, 456], [286, 430], [326, 452], [396, 430], [428, 512]], linGrad(ctx, 84, 430, 428, 512, [[0, '#a8323f'], [0.5, '#6a1622'], [1, '#2c070d']]), '#1c0308', 6);
  line(ctx, 164, 474, 256, 496, '#ffcf5a', 5);
  line(ctx, 348, 474, 256, 496, '#ffcf5a', 5);
  mirroredPoly(ctx, [[116, 430], [176, 452], [162, 482], [104, 464]], '#c54a55', '#1c0308', 4);
  mirroredPoly(ctx, [[396, 430], [336, 452], [350, 482], [408, 464]], '#c54a55', '#1c0308', 4);
  // High collar behind neck
  mirroredPoly(ctx, [[176, 512], [184, 448], [232, 476], [214, 512]], '#7a1f2b', '#1c0308', 4);
}
