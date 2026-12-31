import {
  ART_FACE,
  curve,
  cutEyeHoles,
  drawWebMaskPattern,
  ellipse,
  glowDot,
  hexToRgba,
  line,
  linGrad,
  makeCanvas,
  metal,
  mirroredEllipse,
  mirroredPoly,
  poly,
  radGrad,
  rr,
  shade,
  withClip,
  type BuildPalette,
  type Ctx,
} from './core';

const CY = ART_FACE.eyeY;
const LX = ART_FACE.leftEyeX;
const RX = ART_FACE.rightEyeX;

/* ───────────────────────────── MARVEL ───────────────────────────── */

export function headDoom(ctx: Ctx, p: BuildPalette): void {
  // Hood
  ctx.beginPath();
  ctx.moveTo(58, 512);
  ctx.bezierCurveTo(42, 260, 88, 62, 256, 22);
  ctx.bezierCurveTo(424, 62, 470, 260, 454, 512);
  ctx.closePath();
  ctx.fillStyle = linGrad(ctx, 0, 30, 512, 512, [
    [0, '#1a6045'],
    [0.45, '#0d3728'],
    [1, '#04120c'],
  ]);
  ctx.fill();
  ctx.strokeStyle = p.primary;
  ctx.lineWidth = 7;
  ctx.stroke();

  // Inner hood shadow
  ellipse(ctx, 256, 276, 152, 206, radGrad(ctx, 256, 290, 40, 230, [
    [0, '#020806'],
    [1, '#010403'],
  ]));

  // Hood folds
  line(ctx, 92, 438, 140, 290, hexToRgba(p.primary, 0.35), 5);
  line(ctx, 420, 438, 372, 290, hexToRgba(p.primary, 0.35), 5);

  // Metal mask silhouette
  const mask = () => {
    ctx.beginPath();
    ctx.moveTo(184, 148);
    ctx.lineTo(328, 148);
    ctx.quadraticCurveTo(360, 198, 362, 274);
    ctx.quadraticCurveTo(360, 358, 330, 414);
    ctx.quadraticCurveTo(296, 442, 256, 444);
    ctx.quadraticCurveTo(216, 442, 182, 414);
    ctx.quadraticCurveTo(152, 358, 150, 274);
    ctx.quadraticCurveTo(152, 198, 184, 148);
    ctx.closePath();
  };
  mask();
  ctx.fillStyle = metal(ctx, 140, 140, 380, 450, '#b9c2cc');
  ctx.fill();
  ctx.strokeStyle = '#0b1116';
  ctx.lineWidth = 6;
  ctx.stroke();

  // Mask plates
  line(ctx, 256, 150, 256, 306, '#46515c', 5);
  line(ctx, 186, 212, 326, 212, '#5d6974', 4);
  line(ctx, 170, 300, 218, 316, '#3f4a54', 4);
  line(ctx, 342, 300, 294, 316, '#3f4a54', 4);
  line(ctx, 190, 372, 226, 332, '#3f4a54', 4);
  line(ctx, 322, 372, 286, 332, '#3f4a54', 4);

  // Eye slits glowing green
  const eye: Array<[number, number]> = [
    [178, 250],
    [238, 262],
    [234, 280],
    [182, 272],
  ];
  mirroredPoly(ctx, eye, '#03120b', p.glow, 4);
  mirroredPoly(ctx, [[186, 257], [232, 266], [231, 273], [188, 267]], p.glow);
  glowDot(ctx, LX - 18, CY - 2, 22, p.glow);
  glowDot(ctx, RX + 18, CY - 2, 22, p.glow);

  // Mouth grille
  rr(ctx, { x: 218, y: 344, w: 76, h: 36, r: 8, fill: '#0d1418', stroke: '#5d6974', lw: 4 });
  for (let i = 0; i < 5; i++) line(ctx, 230 + i * 13, 350, 230 + i * 13, 374, '#8d99a4', 4);

  // Rivets
  for (const [x, y] of [[180, 200], [332, 200], [170, 318], [342, 318], [194, 392], [318, 392]] as const) {
    ellipse(ctx, x, y, 4.5, 4.5, '#e3e9ee', '#303a42', 2);
  }
  glowDot(ctx, 256, 210, 18, p.glow);
}

export function headIronMan(ctx: Ctx, p: BuildPalette): void {
  // Red helmet shell
  ctx.beginPath();
  ctx.moveTo(256, 26);
  ctx.bezierCurveTo(356, 30, 390, 120, 386, 245);
  ctx.bezierCurveTo(388, 350, 346, 428, 290, 458);
  ctx.lineTo(222, 458);
  ctx.bezierCurveTo(166, 428, 124, 350, 126, 245);
  ctx.bezierCurveTo(122, 120, 156, 30, 256, 26);
  ctx.closePath();
  ctx.fillStyle = linGrad(ctx, 120, 30, 400, 460, [
    [0, '#ff5a45'],
    [0.35, '#c4141b'],
    [0.72, '#8e0a10'],
    [1, '#4a0306'],
  ]);
  ctx.fill();
  ctx.strokeStyle = '#230406';
  ctx.lineWidth = 7;
  ctx.stroke();

  // Red crest and cheeks highlight
  poly(ctx, [[226, 40], [286, 40], [272, 150], [240, 150]], '#ff8a72', '#4a0306', 4);
  poly(ctx, [[140, 250], [176, 232], [174, 332], [146, 320]], '#e02a2f');
  poly(ctx, [[372, 250], [336, 232], [338, 332], [366, 320]], '#e02a2f');

  // Ear discs
  mirroredEllipse(ctx, 132, 282, 24, 34, metal(ctx, 110, 250, 160, 320, '#d5dbe1'), '#1c2228', 5);
  mirroredEllipse(ctx, 132, 282, 11, 16, '#ffc53d', '#5d430a', 3);

  // Gold faceplate
  const face = () => {
    ctx.beginPath();
    ctx.moveTo(256, 132);
    ctx.lineTo(300, 158);
    ctx.lineTo(322, 222);
    ctx.lineTo(336, 300);
    ctx.lineTo(308, 364);
    ctx.lineTo(272, 414);
    ctx.lineTo(240, 414);
    ctx.lineTo(204, 364);
    ctx.lineTo(176, 300);
    ctx.lineTo(190, 222);
    ctx.lineTo(212, 158);
    ctx.closePath();
  };
  face();
  ctx.fillStyle = metal(ctx, 170, 140, 350, 420, '#f7c548');
  ctx.fill();
  ctx.strokeStyle = '#5f3c06';
  ctx.lineWidth = 6;
  ctx.stroke();

  // Brow
  line(ctx, 194, 230, 250, 244, '#7a520a', 5);
  line(ctx, 318, 230, 262, 244, '#7a520a', 5);
  line(ctx, 256, 136, 256, 242, '#8a5e0d', 4);

  // Eye slits — bright arc reactor blue
  const eye: Array<[number, number]> = [
    [188, 250],
    [242, 262],
    [238, 282],
    [192, 274],
  ];
  mirroredPoly(ctx, eye, '#f4feff', '#39c8ff', 7);
  glowDot(ctx, LX - 8, CY, 40, '#8ff4ff');
  glowDot(ctx, RX + 8, CY, 40, '#8ff4ff');

  // Cheek grooves + mouth slit
  line(ctx, 214, 316, 232, 368, '#8a5e0d', 4);
  line(ctx, 298, 316, 280, 368, '#8a5e0d', 4);
  rr(ctx, { x: 226, y: 344, w: 60, h: 14, r: 7, fill: '#2b1804', stroke: '#ffe08a', lw: 3 });
  rr(ctx, { x: 230, y: 372, w: 52, h: 22, r: 8, fill: '#d49b24', stroke: '#6e4808', lw: 4 });

  // Neck plates
  poly(ctx, [[210, 430], [302, 430], [320, 480], [192, 480]], metal(ctx, 190, 430, 320, 480, '#c9d0d8'), '#2a1010', 4);
  line(ctx, 256, 432, 256, 478, '#4f5862', 4);
  glowDot(ctx, LX - 8, CY, 26, '#ffffff');
  glowDot(ctx, RX + 8, CY, 26, '#ffffff');
}

export function headThor(ctx: Ctx, p: BuildPalette): void {
  // Wings
  const wing: Array<[number, number]> = [
    [148, 196],
    [118, 150],
    [82, 40],
    [112, 88],
    [142, 52],
    [150, 118],
    [180, 92],
    [172, 176],
  ];
  mirroredPoly(ctx, wing, metal(ctx, 60, 40, 190, 200, '#d7e0ea'), '#3a4652', 5);
  for (const f of [0.35, 0.62]) {
    line(ctx, 140, 180, 90 + f * 70, 70 + f * 45, '#7f8d9c', 4);
    line(ctx, 360, 180, 422 - f * 70, 70 + f * 45, '#7f8d9c', 4);
  }

  // Dome
  ctx.beginPath();
  ctx.moveTo(150, 222);
  ctx.bezierCurveTo(150, 108, 204, 62, 256, 62);
  ctx.bezierCurveTo(308, 62, 362, 108, 362, 222);
  ctx.closePath();
  ctx.fillStyle = metal(ctx, 150, 70, 362, 222, '#cfd9e3');
  ctx.fill();
  ctx.strokeStyle = '#26323e';
  ctx.lineWidth = 6;
  ctx.stroke();

  // Gold brow rim
  rr(ctx, { x: 140, y: 198, w: 232, h: 26, r: 12, fill: linGrad(ctx, 140, 198, 372, 224, [[0, '#ffe08a'], [0.5, '#e2a62e'], [1, '#a56b12']]), stroke: '#5f3c06', lw: 4 });
  poly(ctx, [[236, 200], [256, 150], [276, 200]], '#ffd76a', '#6b4408', 4);
  ellipse(ctx, 256, 190, 10, 13, '#8fd3ff', '#1b4c7a', 3);
  line(ctx, 256, 70, 256, 152, '#8493a3', 4);
  // Cheek guards
  mirroredPoly(ctx, [[152, 224], [180, 224], [176, 318], [158, 300]], metal(ctx, 150, 224, 184, 318, '#c5d0db'), '#2a3642', 4);
  glowDot(ctx, 256, 190, 18, '#bfe6ff');
}

export function headStrange(ctx: Ctx, p: BuildPalette): void {
  // Swept silver-black hair at the temples
  const hair: Array<[number, number]> = [
    [150, 190],
    [126, 120],
    [176, 98],
    [206, 62],
    [256, 48],
    [308, 64],
    [340, 98],
    [388, 120],
    [362, 190],
    [350, 128],
    [310, 104],
    [256, 88],
    [202, 104],
    [162, 128],
  ];
  poly(ctx, hair, linGrad(ctx, 120, 50, 390, 200, [[0, '#d7dce3'], [0.5, '#5b6470'], [1, '#202630']]), '#171c22', 4);
  // Temple streaks
  mirroredPoly(ctx, [[148, 170], [170, 146], [174, 262], [154, 300], [142, 236]], '#c7cdd6', '#59626d', 3);
  // Goatee
  poly(ctx, [[226, 322], [286, 322], [278, 356], [256, 396], [234, 356]], linGrad(ctx, 226, 322, 286, 396, [[0, '#3d4249'], [1, '#15181c']]), '#0d0f12', 3);
  line(ctx, 238, 336, 250, 330, '#c7cdd6', 3);
  line(ctx, 274, 336, 262, 330, '#c7cdd6', 3);

  // Cloak collar
  mirroredPoly(ctx, [[86, 512], [66, 424], [128, 384], [196, 430], [170, 512]], linGrad(ctx, 66, 384, 196, 512, [[0, '#2f6bff'], [1, '#122b78']]), '#0a153f', 5);
  mirroredPoly(ctx, [[104, 512], [96, 442], [138, 414], [170, 448], [150, 512]], '#d7263d', '#6b0f1c', 4);
  // Gold clasps
  mirroredEllipse(ctx, 150, 432, 12, 12, '#ffcf5a', '#6b4408', 3);
}

export function headWanda(ctx: Ctx, p: BuildPalette): void {
  // Flowing auburn hair
  ctx.beginPath();
  ctx.moveTo(118, 512);
  ctx.bezierCurveTo(58, 380, 80, 160, 160, 92);
  ctx.bezierCurveTo(212, 42, 300, 42, 352, 92);
  ctx.bezierCurveTo(432, 160, 454, 380, 394, 512);
  ctx.closePath();
  ctx.fillStyle = linGrad(ctx, 90, 50, 420, 512, [[0, '#6b2a1c'], [0.5, '#3b130e'], [1, '#1c0706']]);
  ctx.fill();
  ctx.strokeStyle = '#120404';
  ctx.lineWidth = 6;
  ctx.stroke();
  line(ctx, 138, 180, 112, 420, '#8a3a25', 5);
  line(ctx, 374, 180, 400, 420, '#8a3a25', 5);

  // Crown / tiara
  const crown: Array<[number, number]> = [
    [138, 188],
    [176, 138],
    [212, 166],
    [238, 118],
    [256, 84],
    [274, 118],
    [300, 166],
    [336, 138],
    [374, 188],
    [338, 202],
    [300, 190],
    [256, 200],
    [212, 190],
    [174, 202],
  ];
  poly(ctx, crown, linGrad(ctx, 138, 84, 374, 202, [[0, '#ff5a6e'], [0.45, '#d81b3c'], [1, '#7a0d20']]), '#ffcf5a', 5);
  ellipse(ctx, 256, 158, 16, 20, radGrad(ctx, 256, 158, 2, 22, [[0, '#ffe6ea'], [0.5, '#ff4d6d'], [1, '#8a0d24']]), '#ffcf5a', 4);
  mirroredPoly(ctx, [[186, 150], [204, 124], [214, 160], [196, 172]], '#ff8a9a');
  glowDot(ctx, 256, 158, 26, '#ff4d6d');
}

export function headThanos(ctx: Ctx, p: BuildPalette): void {
  // Purple-gold helmet cap
  ctx.beginPath();
  ctx.moveTo(150, 214);
  ctx.bezierCurveTo(146, 104, 202, 54, 256, 52);
  ctx.bezierCurveTo(310, 54, 366, 104, 362, 214);
  ctx.quadraticCurveTo(256, 160, 150, 214);
  ctx.closePath();
  ctx.fillStyle = linGrad(ctx, 150, 52, 362, 220, [[0, '#a778ff'], [0.5, '#5a34c4'], [1, '#2a1768']]);
  ctx.fill();
  ctx.strokeStyle = '#ffcf4a';
  ctx.lineWidth = 6;
  ctx.stroke();

  // Gold ridges
  curve(ctx, [[190, 160], [190, 96], [224, 66]], '#ffcf4a', 6);
  curve(ctx, [[322, 160], [322, 96], [288, 66]], '#ffcf4a', 6);
  line(ctx, 256, 56, 256, 190, '#ffcf4a', 7);
  mirroredPoly(ctx, [[160, 202], [204, 178], [214, 196], [172, 222]], '#ffcf4a', '#5d400a', 3);
  mirroredPoly(ctx, [[352, 202], [308, 178], [298, 196], [340, 222]], '#ffcf4a', '#5d400a', 3);

  // Chin ridges / cheek guards
  const chin = (x: number) => [x, 362, x + 28, 352, x + 22, 420, x - 8, 406];
  mirroredPoly(ctx, [[176, 356], [204, 344], [200, 418], [172, 400]], '#6b4bd6', '#23154f', 4);
  line(ctx, 190, 360, 184, 402, '#ffcf4a', 4);
  line(ctx, 322, 360, 328, 402, '#ffcf4a', 4);
  // Chin grooves (subtle, leaving real mouth visible)
  curve(ctx, [[232, 404], [240, 432]], '#ffcf4a', 4);
  curve(ctx, [[280, 404], [272, 432]], '#ffcf4a', 4);
  glowDot(ctx, 256, 108, 24, '#ffcf4a');
}

export function headLoki(ctx: Ctx, p: BuildPalette): void {
  // Long black hair behind
  ctx.beginPath();
  ctx.moveTo(136, 512);
  ctx.bezierCurveTo(88, 360, 104, 140, 188, 96);
  ctx.bezierCurveTo(240, 68, 300, 76, 336, 100);
  ctx.bezierCurveTo(414, 156, 430, 360, 376, 512);
  ctx.closePath();
  ctx.fillStyle = linGrad(ctx, 100, 80, 420, 512, [[0, '#262a36'], [1, '#08090e']]);
  ctx.fill();
  ctx.strokeStyle = '#050609';
  ctx.lineWidth = 6;
  ctx.stroke();

  // Curved golden horns
  const horn = (): void => {
    ctx.beginPath();
    ctx.moveTo(168, 160);
    ctx.bezierCurveTo(110, 132, 42, 62, 20, 6);
    ctx.bezierCurveTo(74, 42, 128, 62, 186, 102);
    ctx.closePath();
  };
  for (const flip of [false, true]) {
    ctx.save();
    if (flip) {
      ctx.translate(512, 0);
      ctx.scale(-1, 1);
    }
    horn();
    ctx.fillStyle = linGrad(ctx, 20, 10, 186, 160, [[0, '#fff0a8'], [0.45, '#e8c547'], [1, '#8f6a12']]);
    ctx.fill();
    ctx.strokeStyle = '#4a3205';
    ctx.lineWidth = 6;
    ctx.stroke();
    line(ctx, 176, 138, 54, 30, '#fff6cf', 4);
    ctx.restore();
  }

  // Helmet cap
  ctx.beginPath();
  ctx.moveTo(158, 206);
  ctx.bezierCurveTo(156, 116, 204, 76, 256, 76);
  ctx.bezierCurveTo(308, 76, 356, 116, 354, 206);
  ctx.quadraticCurveTo(256, 152, 158, 206);
  ctx.closePath();
  ctx.fillStyle = linGrad(ctx, 158, 76, 354, 206, [[0, '#fff0a8'], [0.5, '#d4a72c'], [1, '#7a5a0d']]);
  ctx.fill();
  ctx.strokeStyle = '#443005', ctx.lineWidth = 6;
  ctx.stroke();
  line(ctx, 256, 78, 256, 168, '#fff4c2', 5);
  rr(ctx, { x: 236, y: 178, w: 40, h: 30, r: 8, fill: '#0d5a36', stroke: '#e8c547', lw: 4 });
  ellipse(ctx, 256, 193, 11, 11, radGrad(ctx, 256, 193, 1, 12, [[0, '#d9ffe8'], [0.5, '#3ddc84'], [1, '#0b5a36']]));
  // Cheek guards
  mirroredPoly(ctx, [[156, 204], [184, 210], [180, 304], [158, 288]], linGrad(ctx, 156, 204, 184, 304, [[0, '#ffe58a'], [1, '#8f6a12']]), '#4a3205', 4);
  glowDot(ctx, 256, 193, 24, '#3ddc84');
}

export function headSpiderMan(ctx: Ctx, p: BuildPalette): void {
  const cx = 256;
  // Neck + head mask silhouette
  ctx.beginPath();
  ctx.moveTo(186, 512);
  ctx.bezierCurveTo(184, 440, 144, 396, 138, 310);
  ctx.bezierCurveTo(126, 182, 178, 62, 256, 58);
  ctx.bezierCurveTo(334, 62, 386, 182, 374, 310);
  ctx.bezierCurveTo(368, 396, 328, 440, 326, 512);
  ctx.closePath();
  ctx.fillStyle = linGrad(ctx, 130, 60, 380, 512, [[0, '#ff4d55'], [0.4, '#d81b22'], [1, '#7a0a0f']]);
  ctx.fill();
  ctx.strokeStyle = '#230406';
  ctx.lineWidth = 8;
  ctx.stroke();

  drawWebMaskPattern(ctx, cx, 272, 122, 168, '#1b0508');
  // Extra web lines over neck
  for (let i = 0; i < 5; i++) line(ctx, 200 + i * 28, 420, 190 + i * 33, 512, '#1b0508', 3);

  // Big white lenses with thick black frames
  const eyeFrame: Array<[number, number]> = [
    [148, 248],
    [190, 226],
    [236, 248],
    [228, 292],
    [188, 314],
    [154, 286],
  ];
  mirroredPoly(ctx, eyeFrame, '#0a0304', '#0a0304', 10);
  const eyeFill: Array<[number, number]> = [
    [160, 252],
    [192, 238],
    [222, 252],
    [217, 284],
    [188, 299],
    [163, 279],
  ];
  for (const pts of [eyeFill, eyeFill.map(([x, y]) => [512 - x, y] as [number, number])]) {
    poly(ctx, pts, linGrad(ctx, 160, 238, 240, 300, [[0, '#ffffff'], [0.55, '#f4fbff'], [1, '#9bd7ff']]), '#0a0304', 5);
    glowDot(ctx, pts[1][0] + (pts[0][0] < 256 ? 14 : -14), 266, 26, '#bfe9ff');
  }
}

export function headBatman(ctx: Ctx, p: BuildPalette): void {
  // Cape shoulders
  poly(ctx, [[60, 512], [86, 408], [168, 442], [256, 420], [344, 442], [426, 408], [452, 512]], linGrad(ctx, 60, 408, 452, 512, [[0, '#1b2230'], [1, '#05070c']]), '#020306', 5);

  // Cowl silhouette with ears
  const cowl: Array<[number, number]> = [
    [156, 512],
    [152, 360],
    [138, 300],
    [150, 208],
    [134, 92],
    [96, 20],
    [166, 84],
    [204, 60],
    [256, 46],
    [308, 60],
    [346, 84],
    [416, 20],
    [378, 92],
    [362, 208],
    [374, 300],
    [360, 360],
    [356, 512],
  ];
  poly(ctx, cowl, linGrad(ctx, 100, 40, 400, 500, [[0, '#3a465e'], [0.35, '#1a2231'], [1, '#070a11']]), '#020306', 7);
  // Ear inner highlights
  line(ctx, 112, 42, 140, 96, '#52648a', 5);
  line(ctx, 400, 42, 372, 96, '#52648a', 5);
  // Brow ridges
  curve(ctx, [[150, 226], [202, 214], [250, 236]], '#05070c', 10);
  curve(ctx, [[362, 226], [310, 214], [262, 236]], '#05070c', 10);
  line(ctx, 256, 236, 256, 318, '#070a11', 9);
  // Cheek plates
  line(ctx, 162, 306, 186, 322, '#4d5d7e', 4);
  line(ctx, 350, 306, 326, 322, '#4d5d7e', 4);

  // Cut out eye holes and lower face
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  for (const ex of [LX - 4, RX + 4]) {
    ctx.beginPath();
    ctx.moveTo(ex - 31, CY + 4);
    ctx.quadraticCurveTo(ex, CY - 22, ex + 31, CY + 2);
    ctx.quadraticCurveTo(ex, CY + 20, ex - 31, CY + 4);
    ctx.closePath();
    ctx.fill();
  }
  // lower face opening (nose tip to chin)
  ctx.beginPath();
  ctx.moveTo(196, 318);
  ctx.quadraticCurveTo(256, 330, 316, 318);
  ctx.bezierCurveTo(326, 360, 310, 420, 256, 446);
  ctx.bezierCurveTo(202, 420, 186, 360, 196, 318);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  // Rim around the face opening
  curve(ctx, [[196, 318], [226, 326], [256, 328], [286, 326], [316, 318]], '#56678a', 4);
}

export function headSuperman(ctx: Ctx, p: BuildPalette): void {
  // Black hair with classic S-curl
  const hair: Array<[number, number]> = [
    [148, 214],
    [120, 118],
    [176, 82],
    [204, 44],
    [248, 64],
    [286, 36],
    [322, 78],
    [380, 94],
    [390, 190],
    [364, 214],
    [352, 148],
    [314, 130],
    [280, 162],
    [262, 196],
    [272, 166],
    [252, 144],
    [240, 176],
    [228, 144],
    [194, 128],
    [166, 156],
  ];
  poly(ctx, hair, linGrad(ctx, 120, 40, 390, 220, [[0, '#2c364f'], [0.5, '#111623'], [1, '#05070c']]), '#030408', 5);
  curve(ctx, [[270, 160], [280, 140], [266, 126]], '#52648a', 5);
  curve(ctx, [[184, 120], [214, 80], [250, 84]], '#3d4c6e', 5);
  line(ctx, 160, 186, 176, 144, '#394865', 4);
  line(ctx, 348, 186, 334, 146, '#394865', 4);
  // Neck + collar hint
  poly(ctx, [[196, 440], [316, 440], [350, 512], [162, 512]], '#2155d6', '#0c2468', 5);
  poly(ctx, [[218, 452], [294, 452], [306, 500], [206, 500]], '#d81b22', '#6b0c10', 4);
}

export function headDarkseid(ctx: Ctx, p: BuildPalette): void {
  // Stone helmet dome
  ctx.beginPath();
  ctx.moveTo(140, 256);
  ctx.bezierCurveTo(128, 130, 184, 54, 256, 52);
  ctx.bezierCurveTo(328, 54, 384, 130, 372, 256);
  ctx.lineTo(340, 300);
  ctx.lineTo(172, 300);
  ctx.closePath();
  ctx.fillStyle = linGrad(ctx, 130, 50, 380, 300, [[0, '#6a727f'], [0.45, '#3a3f4a'], [1, '#181a20']]);
  ctx.fill();
  ctx.strokeStyle = '#0b0c10';
  ctx.lineWidth = 7;
  ctx.stroke();

  // Heavy brow
  const brow: Array<[number, number]> = [
    [150, 222],
    [196, 200],
    [248, 236],
    [256, 250],
    [264, 236],
    [316, 200],
    [362, 222],
    [352, 256],
    [304, 236],
    [264, 266],
    [248, 266],
    [208, 236],
    [160, 256],
  ];
  poly(ctx, brow, linGrad(ctx, 150, 200, 362, 266, [[0, '#727b8a'], [1, '#2a2e36']]), '#0b0c10', 6);

  // Deep-set red eye sockets
  mirroredPoly(ctx, [[172, 254], [234, 262], [230, 286], [178, 282]], '#0a0606', '#ff4b1f', 4);
  mirroredPoly(ctx, [[184, 262], [226, 267], [224, 279], [188, 276]], '#ff4b1f');
  glowDot(ctx, LX - 10, CY + 4, 32, '#ff4b1f');
  glowDot(ctx, RX + 10, CY + 4, 32, '#ff4b1f');

  // Crack + cheek plates
  curve(ctx, [[256, 60], [244, 112], [262, 142], [250, 184]], '#14161b', 5);
  curve(ctx, [[232, 112], [218, 130]], '#14161b', 4);
  curve(ctx, [[286, 96], [302, 116]], '#14161b', 4);
  mirroredPoly(ctx, [[168, 300], [204, 300], [214, 398], [190, 430], [172, 380]], linGrad(ctx, 168, 300, 214, 430, [[0, '#5b6270'], [1, '#23262e']]), '#0b0c10', 5);
  // Chin stone grooves
  line(ctx, 226, 420, 238, 464, '#1b1d23', 6);
  line(ctx, 286, 420, 274, 464, '#1b1d23', 6);
  line(ctx, 256, 430, 256, 474, '#1b1d23', 6);
  // Forehead omega hint
  ctx.strokeStyle = '#8e97a6';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(256, 128, 24, 0.35, Math.PI * 2 - 0.35);
  ctx.stroke();
  line(ctx, 232, 142, 280, 142, '#8e97a6', 8);
}

export function headFlash(ctx: Ctx, p: BuildPalette): void {
  // Yellow lightning ear bolts
  const bolt: Array<[number, number]> = [
    [138, 214],
    [96, 190],
    [116, 244],
    [80, 254],
    [120, 292],
    [104, 252],
    [140, 250],
  ];
  mirroredPoly(ctx, bolt, linGrad(ctx, 80, 190, 140, 292, [[0, '#fff2a8'], [1, '#ffc21f']]), '#7a4c00', 5);

  // Cowl shell
  ctx.beginPath();
  ctx.moveTo(162, 462);
  ctx.bezierCurveTo(130, 402, 122, 322, 132, 248);
  ctx.bezierCurveTo(138, 122, 190, 48, 256, 44);
  ctx.bezierCurveTo(322, 48, 374, 122, 380, 248);
  ctx.bezierCurveTo(390, 322, 382, 402, 350, 462);
  ctx.lineTo(310, 500);
  ctx.lineTo(202, 500);
  ctx.closePath();
  ctx.fillStyle = linGrad(ctx, 130, 44, 384, 500, [[0, '#ff5a4a'], [0.4, '#d81b1b'], [0.8, '#8f0b0d'], [1, '#4d0405']]);
  ctx.fill();
  ctx.strokeStyle = '#220304';
  ctx.lineWidth = 7;
  ctx.stroke();

  // Gold cowl seams
  curve(ctx, [[162, 150], [256, 96], [350, 150]], '#ffd23f', 5);
  curve(ctx, [[150, 330], [178, 356]], '#ffd23f', 5);
  curve(ctx, [[362, 330], [334, 356]], '#ffd23f', 5);
  line(ctx, 256, 46, 256, 110, '#ffd23f', 6);

  // White/gold lenses
  const lens: Array<[number, number]> = [
    [166, 246],
    [204, 232],
    [242, 254],
    [230, 286],
    [188, 290],
    [162, 270],
  ];
  mirroredPoly(ctx, lens, linGrad(ctx, 166, 232, 240, 290, [[0, '#fffbe6'], [0.5, '#ffe37a'], [1, '#ffb347']]), '#7a2a00', 7);
  glowDot(ctx, LX - 6, CY + 2, 28, '#ffe37a');
  glowDot(ctx, RX + 6, CY + 2, 28, '#ffe37a');

  // Cheek lightning accents
  mirroredPoly(ctx, [[166, 310], [186, 318], [170, 344], [190, 352], [164, 384], [172, 350], [156, 342]], '#ffd23f');

  // Exposed mouth/chin opening
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.beginPath();
  ctx.moveTo(202, 332);
  ctx.quadraticCurveTo(256, 322, 310, 332);
  ctx.bezierCurveTo(308, 386, 288, 420, 256, 436);
  ctx.bezierCurveTo(224, 420, 204, 386, 202, 332);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  curve(ctx, [[202, 332], [256, 324], [310, 332]], '#ffd23f', 5);
}

export function headGreenLantern(ctx: Ctx, p: BuildPalette): void {
  // Brown swept hair
  const hair: Array<[number, number]> = [
    [146, 216],
    [126, 130],
    [180, 88],
    [206, 50],
    [256, 44],
    [306, 54],
    [342, 92],
    [386, 130],
    [366, 216],
    [350, 154],
    [308, 130],
    [256, 116],
    [204, 130],
    [162, 154],
  ];
  poly(ctx, hair, linGrad(ctx, 126, 44, 386, 220, [[0, '#6b4a2a'], [0.5, '#3c2917'], [1, '#1a1008']]), '#0f0904', 5);
  line(ctx, 196, 92, 240, 72, '#8f6a42', 5);
  line(ctx, 280, 70, 332, 100, '#8f6a42', 5);

  // Green domino mask (with real eyes cut out)
  const mask: Array<[number, number]> = [
    [150, 230],
    [194, 224],
    [256, 256],
    [318, 224],
    [362, 230],
    [372, 286],
    [326, 314],
    [282, 292],
    [256, 266],
    [230, 292],
    [186, 314],
    [140, 286],
  ];
  poly(ctx, mask, linGrad(ctx, 140, 224, 372, 314, [[0, '#3ddc84'], [0.5, '#18b85a'], [1, '#0b6b36']]), '#063d1e', 6);
  // Highlight edges
  curve(ctx, [[158, 236], [192, 230], [236, 252]], '#9dffc0', 4);
  curve(ctx, [[354, 236], [320, 230], [276, 252]], '#9dffc0', 4);
  cutEyeHoles(ctx, CY, 26, 12, 0.1);
  // Mask rim around eye holes
  mirroredEllipse(ctx, LX, CY, 27, 13, undefined, '#063d1e', 5, -0.1);
  // Small GL emblem on forehead
  ctx.strokeStyle = '#d9ffe8';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(256, 186, 13, 0, Math.PI * 2);
  ctx.stroke();
  line(ctx, 236, 186, 276, 186, '#d9ffe8', 4);
  line(ctx, 256, 172, 256, 200, '#d9ffe8', 4);
}

export function headJoker(ctx: Ctx, p: BuildPalette): void {
  // Green slicked hair
  const hair: Array<[number, number]> = [
    [130, 280],
    [104, 164],
    [150, 86],
    [220, 40],
    [306, 40],
    [370, 84],
    [408, 160],
    [386, 286],
    [358, 184],
    [316, 134],
    [256, 110],
    [194, 130],
    [154, 188],
  ];
  poly(ctx, hair, linGrad(ctx, 100, 40, 410, 290, [[0, '#a6ff6a'], [0.4, '#3ddc5a'], [1, '#0c6b2c']]), '#063d1a', 6);
  curve(ctx, [[176, 108], [232, 72], [292, 68]], '#d9ffb5', 5);
  curve(ctx, [[300, 78], [346, 112], [374, 168]], '#86ff8a', 5);
  // Side hair tufts
  mirroredPoly(ctx, [[128, 236], [164, 200], [152, 286], [116, 330]], '#1a9a44', '#063d1a', 4);

  // White face paint
  ctx.beginPath();
  ctx.moveTo(190, 158);
  ctx.quadraticCurveTo(256, 130, 322, 158);
  ctx.bezierCurveTo(350, 220, 352, 350, 314, 412);
  ctx.quadraticCurveTo(256, 454, 198, 412);
  ctx.bezierCurveTo(160, 350, 162, 220, 190, 158);
  ctx.closePath();
  ctx.fillStyle = linGrad(ctx, 180, 150, 330, 440, [[0, '#fffdf5'], [0.6, '#e9e4d8'], [1, '#bdb6aa']]);
  ctx.fill();
  ctx.strokeStyle = '#3a1a1a';
  ctx.lineWidth = 4;
  ctx.stroke();

  // Cut eye holes
  cutEyeHoles(ctx, CY, 26, 13, 0.14);
  // Dark eye rims + green eyeshadow
  mirroredEllipse(ctx, LX, CY, 32, 19, hexToRgba('#7b2cbf', 0.55), '#3a1a3a', 4, -0.14);
  mirroredEllipse(ctx, LX, CY, 26, 13, undefined, '#140a14', 6, -0.14);

  // Green eyebrows
  curve(ctx, [[168, 232], [206, 216], [240, 230]], '#2fbf5a', 8);
  curve(ctx, [[344, 232], [306, 216], [272, 230]], '#2fbf5a', 8);
  // Nose
  curve(ctx, [[248, 292], [256, 306], [266, 294]], '#b3323f', 5);
  // Glasgow smile
  const smile = () => {
    ctx.beginPath();
    ctx.moveTo(176, 330);
    ctx.quadraticCurveTo(256, 392, 336, 330);
  };
  smile();
  ctx.strokeStyle = '#7a0d20';
  ctx.lineWidth = 23;
  ctx.lineCap = 'round';
  ctx.stroke();
  smile();
  ctx.strokeStyle = '#e62429';
  ctx.lineWidth = 13;
  ctx.lineCap = 'round';
  ctx.stroke();
  curve(ctx, [[184, 342], [204, 366]], '#9b1a2c', 6);
  curve(ctx, [[328, 342], [308, 366]], '#9b1a2c', 6);
  // Purple collar
  poly(ctx, [[122, 512], [142, 442], [210, 468], [256, 480], [302, 468], [370, 442], [390, 512]], linGrad(ctx, 122, 442, 390, 512, [[0, '#8f3fd6'], [1, '#3b0e63']]), '#22063a', 5);
  // Green vest V
  poly(ctx, [[214, 512], [256, 476], [298, 512]], '#3ddc5a', '#063d1a', 4);
  poly(ctx, [[238, 512], [256, 488], [274, 512]], '#ff7a18', '#6b2a00', 3);
}

/** Small helper used for a couple of stray forehead marks. */
export function drawMark(ctx: Ctx, x: number, y: number, size: number, color: string): void {
  poly(ctx, [[x, y], [x - size * 0.7, y - size], [x + size * 0.2, y - size * 0.35], [x + size, y - size * 0.8]], color);
}

export { makeCanvas };
