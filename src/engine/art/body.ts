/* Procedural body/outfit art for all characters, rendered to transparent 512x512 canvases.
 * Canonical geometry: shoulder joints at x=110 / x=402, y≈168; torso extends to y=512.
 */
import {
  BODY_ART,
  curve,
  ellipse,
  glowDot,
  hexToRgba,
  line,
  linGrad,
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

interface BodyStyle {
  base: string;
  base2: string;
  accent: string;
  trim: string;
  category:
    | 'suit'
    | 'armor'
    | 'gi'
    | 'jacket'
    | 'robe'
    | 'haori'
    | 'bare'
    | 'vest';
  cape?: string;
  emblem?: string;
  pattern?: 'web' | 'checker' | 'triangles' | 'plates' | 'robe' | 'cursed';
  collar?: 'high' | 'v' | 'round' | 'open';
  big?: boolean;
}

function styleFor(id: string, p: BuildPalette): BodyStyle {
  switch (id) {
    case 'ironman':
      return { base: '#b8141b', base2: '#6b070b', accent: '#f2c14e', trim: '#ffe08a', category: 'armor', emblem: 'reactor', pattern: 'plates' };
    case 'doom':
      return { base: '#1d5a3f', base2: '#0b2a1c', accent: '#8c98a4', trim: '#d7c27a', category: 'armor', cape: '#123a29', pattern: 'plates', collar: 'high' };
    case 'thor':
      return { base: '#1f2d4f', base2: '#0c1428', accent: '#c9d3de', trim: '#e6c15a', category: 'armor', cape: '#b3121c', pattern: 'plates' };
    case 'strange':
      return { base: '#1f3fa8', base2: '#0c1c55', accent: '#ffcf5a', trim: '#d7263d', category: 'robe', cape: '#a81a2a', pattern: 'robe', collar: 'high' };
    case 'wanda':
      return { base: '#8f1226', base2: '#3d0710', accent: '#ffcf5a', trim: '#ff5a6e', category: 'jacket', cape: '#5a0b18', collar: 'v' };
    case 'thanos':
      return { base: '#2f4fa8', base2: '#12215c', accent: '#ffcf4a', trim: '#ffe08a', category: 'armor', pattern: 'plates', big: true };
    case 'loki':
      return { base: '#14261c', base2: '#070f0b', accent: '#e6c15a', trim: '#3ddc84', category: 'armor', cape: '#0d3a26', pattern: 'plates', collar: 'high' };
    case 'spiderman':
      return { base: '#c8141c', base2: '#6b070c', accent: '#1f4fd6', trim: '#0a0304', category: 'suit', emblem: 'spider', pattern: 'web' };
    case 'batman':
      return { base: '#2a3142', base2: '#0d1119', accent: '#0a0d14', trim: '#ffcf4a', category: 'armor', cape: '#0a0d14', emblem: 'bat', pattern: 'plates' };
    case 'superman':
      return { base: '#1d4fd6', base2: '#0a2270', accent: '#d81b22', trim: '#ffcf4a', category: 'suit', cape: '#c8141c', emblem: 's' };
    case 'darkseid':
      return { base: '#3a3f4a', base2: '#14161c', accent: '#ff4b1f', trim: '#6a727f', category: 'armor', pattern: 'plates', emblem: 'omega', big: true };
    case 'flash':
      return { base: '#c8141c', base2: '#6b070c', accent: '#ffd23f', trim: '#fff2a8', category: 'suit', emblem: 'bolt' };
    case 'greenlantern':
      return { base: '#0c2418', base2: '#04100a', accent: '#2fd66a', trim: '#9dffc0', category: 'suit', emblem: 'lantern' };
    case 'joker':
      return { base: '#5a2a9c', base2: '#25104a', accent: '#2fbf5a', trim: '#ff7a18', category: 'vest', emblem: 'flower' };
    case 'goku':
      return { base: '#ff7a18', base2: '#a84300', accent: '#1d3f9c', trim: '#ffe0b8', category: 'gi', emblem: 'kanji' };
    case 'vegeta':
      return { base: '#1f4fd6', base2: '#0c2470', accent: '#f4f6fa', trim: '#e6c15a', category: 'armor', pattern: 'plates' };
    case 'frieza':
      return { base: '#e9e6f5', base2: '#8f89b8', accent: '#8b4dff', trim: '#ff4d6d', category: 'armor', pattern: 'plates' };
    case 'broly':
      return { base: '#d99a6c', base2: '#8a5230', accent: '#2fbf5a', trim: '#ffd24a', category: 'bare', big: true };
    case 'naruto':
      return { base: '#ff8a1f', base2: '#a84300', accent: '#141b33', trim: '#ffd24a', category: 'jacket', collar: 'high' };
    case 'sasuke':
      return { base: '#6f7790', base2: '#2b3047', accent: '#6b3fa0', trim: '#c9d1e0', category: 'jacket', collar: 'open' };
    case 'kakashi':
      return { base: '#1d2740', base2: '#0a0f1c', accent: '#3f7a4a', trim: '#8fa4c4', category: 'vest', collar: 'high' };
    case 'madara':
      return { base: '#7a1f2b', base2: '#34080e', accent: '#2a3358', trim: '#ffcf5a', category: 'armor', pattern: 'plates', big: true };
    case 'gojo':
      return { base: '#141821', base2: '#05070b', accent: '#2b3346', trim: '#8ff4ff', category: 'jacket', collar: 'high', emblem: 'none' };
    case 'sukuna':
      return { base: '#f0e9dc', base2: '#a89c88', accent: '#16101a', trim: '#ff4d5e', category: 'robe', pattern: 'cursed', collar: 'v' };
    case 'toji':
      return { base: '#1a1d24', base2: '#07090c', accent: '#2e3440', trim: '#5b6475', category: 'suit' };
    case 'tanjiro':
      return { base: '#101c18', base2: '#050b09', accent: '#1f8a70', trim: '#9de8cf', category: 'haori', pattern: 'checker', collar: 'v' };
    case 'zenitsu':
      return { base: '#3a2614', base2: '#150d06', accent: '#ffb02e', trim: '#fff2a8', category: 'haori', pattern: 'triangles', collar: 'v' };
    case 'rengoku':
      return { base: '#15171d', base2: '#050608', accent: '#fff7e6', trim: '#e62429', category: 'haori', collar: 'v' };
    case 'luffy':
      return { base: '#d7263d', base2: '#7a0d1c', accent: '#f2c14e', trim: '#ffe08a', category: 'vest', collar: 'open' };
    case 'zoro':
      return { base: '#123a26', base2: '#05150d', accent: '#2fbf5a', trim: '#b3323f', category: 'jacket', collar: 'open' };
    case 'ace':
      return { base: '#c98457', base2: '#7a4524', accent: '#ff7a18', trim: '#d7263d', category: 'bare' };
    default:
      return { base: p.primary, base2: p.dark, accent: p.secondary, trim: p.glow, category: 'armor', pattern: 'plates' };
  }
}

function torsoPath(ctx: Ctx, big: boolean): void {
  const w = big ? 30 : 0;
  ctx.beginPath();
  ctx.moveTo(178 - w * 0.4, 108);
  ctx.quadraticCurveTo(140 - w, 122, 86 - w, 178);
  ctx.bezierCurveTo(44 - w, 226, 26 - w * 0.6, 360, 14 - w, 512);
  ctx.lineTo(498 + w, 512);
  ctx.bezierCurveTo(486 + w * 0.6, 360, 468 + w, 226, 426 + w, 178);
  ctx.quadraticCurveTo(372 + w, 122, 334 + w * 0.4, 108);
  ctx.quadraticCurveTo(256, 146, 178 - w * 0.4, 108);
  ctx.closePath();
}

function drawCape(ctx: Ctx, color: string, spread = 1): void {
  ctx.beginPath();
  ctx.moveTo(150, 132);
  ctx.bezierCurveTo(70 - 20 * spread, 150, 20 - 30 * spread, 330, -30 * spread + 4, 512);
  ctx.lineTo(544 + 30 * spread - 4, 512);
  ctx.bezierCurveTo(494 + 30 * spread, 330, 442 + 20 * spread, 150, 362, 132);
  ctx.closePath();
  ctx.fillStyle = linGrad(ctx, 0, 130, 512, 512, [
    [0, shade(color, 0.12)],
    [0.45, color],
    [1, shade(color, -0.4)],
  ]);
  ctx.fill();
  ctx.strokeStyle = hexToRgba('#000000', 0.55);
  ctx.lineWidth = 6;
  ctx.stroke();
}

function drawChestEmblem(ctx: Ctx, kind: string, p: BuildPalette, style: BodyStyle): void {
  const cx = 256;
  const cy = 262;
  switch (kind) {
    case 'reactor': {
      ellipse(ctx, cx, cy - 46, 44, 44, radGrad(ctx, cx, cy - 46, 2, 46, [[0, '#ffffff'], [0.35, '#8ff4ff'], [0.7, '#2aa8ff'], [1, '#0a2a55']]), '#d9f6ff', 5);
      ctx.strokeStyle = '#fff6c9';
      ctx.lineWidth = 5;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(cx, cy - 46, 30, (i / 3) * Math.PI * 2, (i / 3) * Math.PI * 2 + 1.5);
        ctx.stroke();
      }
      glowDot(ctx, cx, cy - 46, 74, '#5fd8ff');
      break;
    }
    case 's': {
      poly(ctx, [[cx - 70, cy - 52], [cx + 70, cy - 52], [cx + 52, cy + 8], [cx + 22, cy + 8], [cx + 34, cy + 58], [cx - 34, cy + 58], [cx - 22, cy + 8], [cx - 52, cy + 8]], '#f2c14e', '#7a2a00', 5);
      poly(ctx, [[cx - 56, cy - 40], [cx + 56, cy - 40], [cx + 42, cy - 4], [cx + 12, cy - 4], [cx + 24, cy + 46], [cx - 24, cy + 46], [cx - 12, cy - 4], [cx - 42, cy - 4]], '#d81b22');
      // Stylized S
      ctx.strokeStyle = '#f2c14e';
      ctx.lineWidth = 13;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx + 22, cy - 24);
      ctx.bezierCurveTo(cx - 6, cy - 36, cx - 24, cy - 20, cx - 8, cy - 6);
      ctx.bezierCurveTo(cx + 18, cy + 4, cx + 24, cy + 24, cx - 2, cy + 34);
      ctx.bezierCurveTo(cx - 16, cy + 38, cx - 24, cy + 34, cx - 28, cy + 28);
      ctx.stroke();
      break;
    }
    case 'bat': {
      ellipse(ctx, cx, cy, 106, 94, '#10141d', '#2b3346', 6);
      ctx.fillStyle = '#05070c';
      ctx.beginPath();
      ctx.moveTo(cx, cy - 40);
      ctx.bezierCurveTo(cx + 12, cy - 26, cx + 22, cy - 46, cx + 34, cy - 52);
      ctx.bezierCurveTo(cx + 34, cy - 32, cx + 44, cy - 24, cx + 86, cy - 30);
      ctx.bezierCurveTo(cx + 66, cy - 8, cx + 60, cy + 12, cx + 66, cy + 34);
      ctx.bezierCurveTo(cx + 44, cy + 22, cx + 24, cy + 30, cx, cy + 48);
      ctx.bezierCurveTo(cx - 24, cy + 30, cx - 44, cy + 22, cx - 66, cy + 34);
      ctx.bezierCurveTo(cx - 60, cy + 12, cx - 66, cy - 8, cx - 86, cy - 30);
      ctx.bezierCurveTo(cx - 44, cy - 24, cx - 34, cy - 32, cx - 34, cy - 52);
      ctx.bezierCurveTo(cx - 22, cy - 46, cx - 12, cy - 26, cx, cy - 40);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'spider': {
      ctx.fillStyle = '#0a0304';
      ellipse(ctx, cx, cy, 20, 30, '#0a0304');
      ellipse(ctx, cx, cy - 34, 14, 16, '#0a0304');
      ctx.strokeStyle = '#0a0304';
      ctx.lineWidth = 9;
      ctx.lineCap = 'round';
      for (const dir of [-1, 1] as const) {
        for (let i = 0; i < 4; i++) {
          const y0 = cy - 20 + i * 16;
          ctx.beginPath();
          ctx.moveTo(cx + dir * 12, y0);
          ctx.lineTo(cx + dir * (58 + (i % 2) * 8), y0 - 26 + i * 18);
          ctx.lineTo(cx + dir * (84 + (i % 2) * 6), y0 - 6 + i * 22);
          ctx.stroke();
        }
      }
      break;
    }
    case 'bolt': {
      ellipse(ctx, cx, cy - 26, 82, 82, '#f4f6fa', '#d81b22', 6);
      poly(ctx, [[cx + 14, cy - 88], [cx - 32, cy - 30], [cx - 2, cy - 30], [cx - 18, cy + 24], [cx + 34, cy - 40], [cx + 2, cy - 40], [cx + 26, cy - 88]], '#ffd23f', '#7a4c00', 5);
      break;
    }
    case 'lantern': {
      ellipse(ctx, cx, cy - 26, 88, 88, '#f4fff8', '#0c2418', 6);
      ellipse(ctx, cx, cy - 26, 76, 76, '#12161f', '#2fd66a', 4);
      ctx.fillStyle = '#2fd66a';
      ctx.beginPath();
      ctx.moveTo(cx, cy - 68);
      ctx.bezierCurveTo(cx + 24, cy - 44, cx + 30, cy - 20, cx + 26, cy - 4);
      ctx.lineTo(cx - 26, cy - 4);
      ctx.bezierCurveTo(cx - 30, cy - 20, cx - 24, cy - 44, cx, cy - 68);
      ctx.fill();
      line(ctx, cx, cy - 68, cx, cy + 12, '#2fd66a', 8);
      line(ctx, cx - 40, cy + 14, cx + 40, cy + 14, '#2fd66a', 12);
      ellipse(ctx, cx, cy + 6, 8, 8, '#0c2418');
      glowDot(ctx, cx, cy - 26, 92, '#2fd66a');
      break;
    }
    case 'omega': {
      ellipse(ctx, cx, cy - 10, 74, 74, '#101216', '#ff4b1f', 6);
      ctx.strokeStyle = '#ff4b1f';
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.arc(cx, cy - 6, 36, Math.PI * 0.85, Math.PI * 1.85);
      ctx.stroke();
      line(ctx, cx - 36, cy + 22, cx + 36, cy + 22, '#ff4b1f', 12);
      glowDot(ctx, cx, cy - 10, 100, '#ff4b1f');
      break;
    }
    case 'kanji': {
      ellipse(ctx, cx, cy - 10, 64, 64, '#fff3e0', '#7a2a00', 7);
      ctx.strokeStyle = '#2a1206';
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      line(ctx, cx - 32, cy - 34, cx + 32, cy - 34, '#2a1206', 8);
      line(ctx, cx, cy - 48, cx, cy + 22, '#2a1206', 8);
      line(ctx, cx - 30, cy - 4, cx + 30, cy - 4, '#2a1206', 7);
      curve(ctx, [[cx - 30, cy + 10], [cx - 26, cy + 40]], '#2a1206', 7);
      curve(ctx, [[cx + 30, cy + 10], [cx + 26, cy + 40]], '#2a1206', 7);
      break;
    }
    case 'flower': {
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        ellipse(ctx, cx + Math.cos(a) * 28, cy + Math.sin(a) * 28, 20, 20, '#2fbf5a', '#0c3d1e', 4);
      }
      ellipse(ctx, cx, cy, 16, 16, '#ff7a18', '#6b2a00', 4);
      break;
    }
    default:
      break;
  }
}

export function drawBody(ctx: Ctx, id: string, p: BuildPalette): void {
  const st = styleFor(id, p);
  const big = Boolean(st.big);

  // 1) Cape behind the torso
  if (st.cape) drawCape(ctx, st.cape, id === 'doom' || id === 'strange' ? 0.8 : 1);

  // 2) Base torso silhouette
  torsoPath(ctx, big);
  ctx.fillStyle = linGrad(ctx, 40, 110, 470, 512, [
    [0, shade(st.base, 0.16)],
    [0.35, st.base],
    [0.75, st.base2],
    [1, shade(st.base2, -0.3)],
  ]);
  ctx.fill();
  ctx.strokeStyle = hexToRgba('#000000', 0.72);
  ctx.lineWidth = 7;
  ctx.stroke();

  // Subtle body shading (pectoral shadow + shoulder highlights)
  ctx.save();
  torsoPath(ctx, big);
  ctx.clip();
  ctx.fillStyle = radGrad(ctx, 170, 230, 10, 150, [[0, hexToRgba('#ffffff', 0.16)], [1, hexToRgba('#ffffff', 0)]]);
  ctx.fillRect(0, 100, 512, 420);
  ctx.fillStyle = radGrad(ctx, 350, 230, 10, 150, [[0, hexToRgba('#ffffff', 0.1)], [1, hexToRgba('#ffffff', 0)]]);
  ctx.fillRect(0, 100, 512, 420);
  ctx.fillStyle = linGrad(ctx, 0, 380, 0, 512, [[0, hexToRgba('#000000', 0)], [1, hexToRgba('#000000', 0.55)]]);
  ctx.fillRect(0, 360, 512, 160);
  ctx.restore();

  // 3) Category-specific construction
  switch (st.category) {
    case 'suit': {
      if (st.pattern === 'web') {
        // Blue side panels
        poly(ctx, [[16, 512], [80, 300], [150, 250], [176, 512]], linGrad(ctx, 16, 250, 176, 512, [[0, '#2b63e6'], [1, '#0a2270']]), '#061238', 5);
        poly(ctx, [[496, 512], [432, 300], [362, 250], [336, 512]], linGrad(ctx, 336, 250, 496, 512, [[0, '#2b63e6'], [1, '#0a2270']]), '#061238', 5);
        // Web pattern across red chest
        withClip(ctx, 256, 300, 200, 220, () => {
          for (let i = -8; i <= 8; i++) {
            line(ctx, 256 + i * 36, 90, 256 + i * 62, 520, hexToRgba('#1b0508', 0.7), 3.5);
          }
          for (let k = 0; k < 8; k++) {
            ctx.beginPath();
            ctx.ellipse(256, 90, k * 44 + 30, k * 62 + 30, 0, 0, Math.PI * 2);
            ctx.strokeStyle = hexToRgba('#1b0508', 0.65);
            ctx.lineWidth = 3.5;
            ctx.stroke();
          }
        });
        // Red centre panel re-overlay
        poly(ctx, [[178, 108], [334, 108], [300, 512], [212, 512]], hexToRgba('#c8141c', 0.55));
      }
      if (id === 'superman') {
        // Red belt hint + blue highlights
        line(ctx, 190, 470, 322, 470, '#f2c14e', 12);
      }
      if (id === 'flash') {
        // Gold lightning seams along arms
        ctx.strokeStyle = '#ffd23f';
        ctx.lineWidth = 8;
        for (const sx of [1, -1]) {
          ctx.beginPath();
          const baseX = 256 + sx * 150;
          ctx.moveTo(baseX, 180);
          ctx.lineTo(baseX + sx * 18, 250);
          ctx.lineTo(baseX - sx * 12, 280);
          ctx.lineTo(baseX + sx * 28, 360);
          ctx.lineTo(baseX + sx * 4, 400);
          ctx.stroke();
        }
      }
      if (id === 'greenlantern') {
        // Green shoulder bands
        mirroredPoly(ctx, [[82, 180], [150, 128], [178, 190], [120, 236]], '#1f8a4a', '#0c2418', 5);
        mirroredPoly(ctx, [[60, 300], [104, 190], [136, 260], [96, 400]], '#1f8a4a', '#0c2418', 4);
      }
      break;
    }
    case 'armor': {
      if (st.pattern === 'plates') {
        // Shoulder pauldrons
        const pauldron: Array<[number, number]> = big
          ? [[60, 168], [140, 108], [196, 128], [186, 222], [132, 272], [58, 250]]
          : [[80, 172], [148, 116], [190, 134], [178, 214], [136, 252], [76, 232]];
        mirroredPoly(ctx, pauldron, linGrad(ctx, 60, 110, 200, 270, [[0, shade(st.base, 0.3)], [0.5, st.base], [1, shade(st.base2, -0.1)]]), '#05070b', 6);
        // Pauldron inner line
        mirroredPoly(ctx, pauldron.map(([x, y]) => [256 + (x - 256) * 0.7, 150 + (y - 150) * 0.62] as [number, number]), hexToRgba(st.trim, 0.55), hexToRgba('#000000', 0.5), 4);
        // Inner chest V plate
        poly(ctx, [[186, 120], [256, 178], [326, 120], [300, 260], [256, 322], [212, 260]], linGrad(ctx, 190, 120, 320, 320, [[0, shade(st.accent, 0.25)], [0.5, st.accent], [1, shade(st.accent, -0.4)]]), '#05070b', 6);
        // Ab plates
        for (let i = 0; i < 3; i++) {
          const y = 344 + i * 52;
          curve(ctx, [[196, y], [256, y + 18], [316, y]], hexToRgba('#000000', 0.55), 6);
          line(ctx, 256, y - 6, 256, y + 22, hexToRgba('#000000', 0.45), 5);
        }
        // Collar
        poly(ctx, [[196, 112], [256, 158], [316, 112], [300, 84], [256, 124], [212, 84]], stubColor(st, 0.2), '#05070b', 5);
      }
      if (id === 'vegeta') {
        // White saiyan chest armor overlay
        poly(ctx, [[176, 124], [256, 178], [336, 124], [352, 214], [306, 300], [256, 340], [206, 300], [160, 214]], linGrad(ctx, 170, 120, 340, 340, [[0, '#ffffff'], [0.55, '#d9dee8'], [1, '#8f97a8']]), '#2a2f3a', 6);
        poly(ctx, [[196, 150], [256, 194], [316, 150], [326, 210], [292, 274], [256, 300], [220, 274], [186, 210]], linGrad(ctx, 190, 150, 322, 300, [[0, '#ffd76a'], [1, '#c98a1a']]), '#5f3c06', 5);
        for (const y of [360, 424, 486]) curve(ctx, [[188, y], [256, y + 22], [324, y]], hexToRgba('#0a1a4a', 0.6), 7);
      }
      if (id === 'ironman') {
        // Gold sub-plates on chest & ribs
        poly(ctx, [[186, 300], [256, 330], [326, 300], [310, 400], [256, 434], [202, 400]], linGrad(ctx, 200, 300, 312, 430, [[0, '#ffd76a'], [1, '#c98a1a']]), '#5f3c06', 5);
        mirroredPoly(ctx, [[118, 280], [158, 300], [146, 430], [100, 420]], linGrad(ctx, 100, 280, 158, 430, [[0, '#ffd76a'], [1, '#b87612']]), '#5f3c06', 4);
      }
      if (id === 'doom') {
        // Gold clasps + belt
        line(ctx, 150, 420, 362, 420, '#d7c27a', 18);
        mirroredEllipse(ctx, 128, 196, 20, 20, radGrad(ctx, 126, 194, 2, 20, [[0, '#fff3c0'], [0.6, '#d7c27a'], [1, '#6b5216']]), '#3d2c08', 4);
      }
      if (id === 'thanos' || id === 'darkseid') {
        // Massive gold trim & shoulder ridges
        ctx.strokeStyle = id === 'thanos' ? '#ffcf4a' : '#ff4b1f';
        ctx.lineWidth = 9;
        ctx.beginPath();
        ctx.moveTo(70, 232);
        ctx.quadraticCurveTo(130, 150, 196, 134);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(442, 232);
        ctx.quadraticCurveTo(382, 150, 316, 134);
        ctx.stroke();
        line(ctx, 256, 180, 256, 470, hexToRgba('#000000', 0.35), 6);
      }
      if (id === 'frieza') {
        // Purple bio-armor sections
        poly(ctx, [[170, 300], [256, 336], [342, 300], [330, 420], [256, 462], [182, 420]], linGrad(ctx, 180, 300, 334, 460, [[0, '#c79bff'], [0.5, '#8b4dff'], [1, '#4b1fa8']]), '#2a106b', 6);
        mirroredPoly(ctx, [[104, 220], [176, 150], [200, 190], [176, 300], [104, 300]], linGrad(ctx, 104, 150, 200, 300, [[0, '#c79bff'], [1, '#6b34d6']]), '#2a106b', 5);
        mirroredPoly(ctx, [[380, 260], [430, 300], [420, 420], [372, 400]], '#8b4dff', '#2a106b', 5);
      }
      if (id === 'madara') {
        // Layered samurai plates
        for (let i = 0; i < 4; i++) {
          const y = 300 + i * 50;
          poly(ctx, [[150 - i * 8, y], [256, y + 28], [362 + i * 8, y], [352 + i * 8, y + 40], [256, y + 70], [160 - i * 8, y + 40]], linGrad(ctx, 150, y, 362, y + 70, [[0, '#b83a48'], [1, '#5a121c']]), '#1c0308', 6);
        }
        line(ctx, 256, 130, 256, 520, '#ffcf5a', 9);
      }
      if (id === 'batman') {
        // Utility belt hint + armor seams
        line(ctx, 170, 460, 342, 460, '#0c0f16', 24);
        for (const x of [206, 256, 306]) rr(ctx, { x: x - 18, y: 448, w: 36, h: 26, r: 6, fill: '#c9a24a', stroke: '#3a2c08', lw: 3 });
      }
      break;
    }
    case 'gi': {
      // Blue undershirt V
      poly(ctx, [[196, 108], [256, 186], [316, 108], [336, 180], [256, 300], [176, 180]], linGrad(ctx, 180, 110, 334, 300, [[0, '#2b56c9'], [1, '#122a70']]), '#061233', 6);
      // Gi lapels
      poly(ctx, [[176, 108], [206, 110], [262, 290], [236, 322], [172, 180]], linGrad(ctx, 170, 108, 262, 322, [[0, '#ffa347'], [1, '#d9600c']]), '#5c2600', 6);
      poly(ctx, [[336, 108], [306, 110], [250, 290], [276, 322], [340, 180]], linGrad(ctx, 250, 108, 340, 322, [[0, '#ffa347'], [1, '#d9600c']]), '#5c2600', 6);
      // Blue belt
      line(ctx, 120, 468, 392, 468, '#1d3f9c', 34);
      line(ctx, 120, 458, 392, 458, '#4a72e0', 5);
      curve(ctx, [[232, 472], [250, 512]], '#1d3f9c', 24);
      curve(ctx, [[280, 472], [262, 512]], '#1d3f9c', 24);
      // Wristbands
      mirroredPoly(ctx, [[34, 420], [96, 400], [106, 462], [46, 486]], '#1d3f9c', '#061233', 5);
      break;
    }
    case 'jacket': {
      if (id === 'naruto') {
        // Black panels + orange jacket + zipper
        mirroredPoly(ctx, [[148, 150], [190, 126], [196, 330], [154, 470], [120, 420]], '#141b33', '#05070e', 6);
        mirroredPoly(ctx, [[364, 150], [322, 126], [316, 330], [358, 470], [392, 420]], '#141b33', '#05070e', 6);
        line(ctx, 256, 180, 256, 512, '#ffd24a', 8);
        // High collar rim
        poly(ctx, [[178, 108], [206, 68], [256, 104], [306, 68], [334, 108], [300, 146], [256, 128], [212, 146]], linGrad(ctx, 180, 68, 336, 146, [[0, '#ffa347'], [1, '#d9600c']]), '#5c2600', 6);
        line(ctx, 160, 450, 352, 450, '#141b33', 14);
      } else if (id === 'sasuke') {
        // Open chest + high collar + rope belt
        poly(ctx, [[206, 118], [256, 300], [306, 118], [286, 108], [256, 170], [226, 108]], linGrad(ctx, 210, 110, 300, 300, [[0, '#e0b28c'], [1, '#a86e48']]), '#3d1c0c', 5);
        mirroredPoly(ctx, [[140, 132], [196, 108], [204, 320], [168, 512], [96, 512], [130, 300]], linGrad(ctx, 100, 110, 200, 500, [[0, '#8a92ac'], [1, '#3d445c']]), '#10131c', 6);
        mirroredPoly(ctx, [[372, 132], [316, 108], [308, 320], [344, 512], [416, 512], [382, 300]], linGrad(ctx, 316, 110, 412, 500, [[0, '#8a92ac'], [1, '#3d445c']]), '#10131c', 6);
        // Purple rope belt
        ctx.strokeStyle = '#7a48b8';
        ctx.lineWidth = 30;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(110, 486);
        ctx.quadraticCurveTo(256, 446, 402, 486);
        ctx.stroke();
        ctx.strokeStyle = '#b78ae8';
        ctx.lineWidth = 6;
        for (let i = 0; i < 9; i++) {
          const x = 136 + i * 30;
          line(ctx, x, 464, x + 12, 494, '#b78ae8', 5);
        }
      } else if (id === 'gojo') {
        // High collar coat with buttons
        poly(ctx, [[176, 112], [196, 52], [256, 86], [316, 52], [336, 112], [304, 146], [256, 122], [208, 146]], linGrad(ctx, 180, 52, 332, 146, [[0, '#2b3346'], [1, '#0a0d14']]), '#020306', 6);
        line(ctx, 256, 130, 256, 512, '#05070b', 8);
        for (let i = 0; i < 4; i++) ellipse(ctx, 256, 230 + i * 74, 9, 9, '#3a455c', '#05070b', 3);
        mirroredPoly(ctx, [[70, 300], [122, 250], [124, 420], [78, 500]], '#252c3d', '#05070b', 5);
      } else if (id === 'zoro') {
        // Open dark green coat + red sash + chest scar
        poly(ctx, [[206, 116], [256, 290], [306, 116], [288, 106], [256, 168], [224, 106]], linGrad(ctx, 210, 110, 300, 290, [[0, '#e0b28c'], [1, '#a86e48']]), '#3d1c0c', 5);
        line(ctx, 232, 160, 280, 270, '#8f3a3a', 6);
        mirroredPoly(ctx, [[136, 126], [196, 110], [210, 300], [176, 512], [92, 512], [124, 300]], linGrad(ctx, 100, 110, 204, 500, [[0, '#1f5a3c'], [1, '#071a10']]), '#02100a', 6);
        mirroredPoly(ctx, [[376, 126], [316, 110], [302, 300], [336, 512], [420, 512], [388, 300]], linGrad(ctx, 308, 110, 412, 500, [[0, '#1f5a3c'], [1, '#071a10']]), '#02100a', 6);
        line(ctx, 110, 470, 402, 470, '#b3323f', 34);
      } else {
        // Wanda: red jacket with V neckline + gold trim
        poly(ctx, [[196, 112], [256, 280], [316, 112], [290, 108], [256, 160], [222, 108]], linGrad(ctx, 200, 110, 312, 280, [[0, '#f0d0c0'], [1, '#b88a78']]), '#5a2a24', 4);
        poly(ctx, [[150, 130], [198, 112], [262, 300], [212, 380], [140, 250]], linGrad(ctx, 150, 112, 262, 380, [[0, '#ff5a6e'], [1, '#8f1226']]), '#3d0710', 6);
        poly(ctx, [[362, 130], [314, 112], [250, 300], [300, 380], [372, 250]], linGrad(ctx, 250, 112, 372, 380, [[0, '#ff5a6e'], [1, '#8f1226']]), '#3d0710', 6);
        line(ctx, 256, 300, 256, 512, '#ffcf5a', 8);
      }
      break;
    }
    case 'vest': {
      if (id === 'joker') {
        // Orange shirt + green vest + purple lapels
        poly(ctx, [[196, 112], [256, 250], [316, 112], [330, 200], [256, 330], [182, 200]], linGrad(ctx, 190, 112, 322, 330, [[0, '#ffb347'], [0.6, '#ff7a18'], [1, '#b84a08']]), '#5c2600', 5);
        mirroredPoly(ctx, [[140, 130], [196, 112], [236, 280], [220, 512], [86, 512], [96, 300]], linGrad(ctx, 96, 112, 236, 512, [[0, '#2fbf5a'], [1, '#0c5a2a']]), '#063d1a', 6);
        mirroredPoly(ctx, [[372, 130], [316, 112], [276, 280], [292, 512], [426, 512], [416, 300]], linGrad(ctx, 276, 112, 416, 512, [[0, '#2fbf5a'], [1, '#0c5a2a']]), '#063d1a', 6);
        mirroredPoly(ctx, [[74, 190], [140, 130], [150, 300], [96, 500], [44, 500]], linGrad(ctx, 60, 130, 150, 500, [[0, '#8f3fd6'], [1, '#3b0e63']]), '#22063a', 6);
        mirroredPoly(ctx, [[438, 190], [372, 130], [362, 300], [416, 500], [468, 500]], linGrad(ctx, 362, 130, 452, 500, [[0, '#8f3fd6'], [1, '#3b0e63']]), '#22063a', 6);
        for (const y of [260, 320, 380, 440]) ellipse(ctx, 148, y, 8, 8, '#ffd24a', '#5c3a08', 3);
        ellipse(ctx, 364, 440, 16, 16, '#2fbf5a');
      } else if (id === 'luffy') {
        // Open red vest, bare chest, scar
        poly(ctx, [[186, 114], [256, 330], [326, 114], [322, 130], [256, 380], [190, 130]], linGrad(ctx, 190, 118, 322, 380, [[0, '#e8b88e'], [1, '#a86e48']]), '#3d1c0c', 6);
        line(ctx, 210, 210, 302, 258, '#8f3a3a', 8);
        line(ctx, 226, 196, 226, 232, '#8f3a3a', 6);
        line(ctx, 254, 212, 254, 246, '#8f3a3a', 6);
        line(ctx, 282, 226, 282, 258, '#8f3a3a', 6);
        mirroredPoly(ctx, [[136, 128], [190, 112], [236, 300], [228, 440], [128, 420], [112, 280]], linGrad(ctx, 112, 112, 236, 440, [[0, '#ff5a6e'], [1, '#a81a2c']]), '#4a0a12', 6);
        mirroredPoly(ctx, [[376, 128], [322, 112], [276, 300], [284, 440], [384, 420], [400, 280]], linGrad(ctx, 276, 112, 400, 440, [[0, '#ff5a6e'], [1, '#a81a2c']]), '#4a0a12', 6);
        // Yellow sash
        line(ctx, 120, 470, 392, 470, '#f2c14e', 32);
        curve(ctx, [[300, 474], [330, 512]], '#f2c14e', 24);
      } else {
        // Kakashi flak vest over dark blues
        mirroredPoly(ctx, [[120, 150], [190, 122], [200, 330], [160, 440], [84, 420], [86, 280]], linGrad(ctx, 86, 122, 200, 440, [[0, '#4a8f58'], [1, '#1d4a2a']]), '#0c2614', 6);
        mirroredPoly(ctx, [[392, 150], [322, 122], [312, 330], [352, 440], [428, 420], [426, 280]], linGrad(ctx, 312, 122, 426, 440, [[0, '#4a8f58'], [1, '#1d4a2a']]), '#0c2614', 6);
        poly(ctx, [[180, 120], [256, 170], [332, 120], [344, 300], [256, 360], [168, 300]], linGrad(ctx, 170, 120, 344, 360, [[0, '#4a8f58'], [1, '#1d4a2a']]), '#0c2614', 6);
        for (const y of [220, 280]) {
          line(ctx, 196, y, 316, y, '#0c2614', 6);
          rr(ctx, { x: 210, y: y + 14, w: 38, h: 36, r: 5, fill: '#2a5a36', stroke: '#0c2614', lw: 4 });
          rr(ctx, { x: 264, y: y + 14, w: 38, h: 36, r: 5, fill: '#2a5a36', stroke: '#0c2614', lw: 4 });
        }
      }
      break;
    }
    case 'robe': {
      // Crossed robes (Strange / Sukuna)
      if (id === 'sukuna') {
        // White kimono with black collar and obi sash
        poly(ctx, [[176, 108], [206, 96], [320, 300], [296, 512], [150, 512], [160, 240]], linGrad(ctx, 160, 100, 310, 512, [[0, '#fbf6ec'], [1, '#c9bda6']]), '#3a2f28', 6);
        poly(ctx, [[336, 108], [306, 96], [192, 300], [216, 512], [362, 512], [352, 240]], linGrad(ctx, 200, 100, 360, 512, [[0, '#fbf6ec'], [1, '#c9bda6']]), '#3a2f28', 6);
        poly(ctx, [[196, 112], [256, 186], [316, 112], [304, 134], [256, 224], [208, 134]], linGrad(ctx, 196, 112, 316, 224, [[0, '#2a2230'], [1, '#0c0810']]), '#050308', 5);
        line(ctx, 90, 430, 422, 430, '#16101a', 56);
        line(ctx, 90, 412, 422, 412, '#3a3040', 6);
        line(ctx, 256, 190, 256, 512, '#1a1420', 8);
        // Cursed black markings
        for (const [x, y, x2, y2] of [[180, 250, 220, 330], [332, 250, 292, 330], [200, 480, 242, 456], [312, 480, 270, 456]] as const) line(ctx, x, y, x2, y2, '#160d16', 8);
      } else {
        // Blue mystic robes with red cloak + gold sash
        poly(ctx, [[176, 108], [256, 200], [336, 108], [352, 200], [256, 340], [160, 200]], linGrad(ctx, 170, 110, 342, 340, [[0, '#3a62d6'], [1, '#10246b']]), '#06123a', 6);
        mirroredPoly(ctx, [[120, 136], [186, 108], [212, 250], [176, 512], [70, 512], [86, 280]], linGrad(ctx, 70, 108, 212, 512, [[0, '#3a62d6'], [1, '#0c1c55']]), '#06123a', 6);
        mirroredPoly(ctx, [[392, 136], [326, 108], [300, 250], [336, 512], [442, 512], [426, 280]], linGrad(ctx, 300, 108, 442, 512, [[0, '#3a62d6'], [1, '#0c1c55']]), '#06123a', 6);
        line(ctx, 256, 200, 256, 512, '#ffcf5a', 8);
        line(ctx, 130, 430, 382, 430, '#ffcf5a', 30);
        // Red cloak collar / mantle
        mirroredPoly(ctx, [[86, 170], [120, 90], [186, 108], [150, 220], [92, 250]], linGrad(ctx, 86, 90, 186, 250, [[0, '#d7263d'], [1, '#6b0c1c']]), '#3a060e', 6);
        mirroredPoly(ctx, [[426, 170], [392, 90], [326, 108], [362, 220], [420, 250]], linGrad(ctx, 326, 90, 426, 250, [[0, '#d7263d'], [1, '#6b0c1c']]), '#3a060e', 6);
        // Cloak clasps
        mirroredEllipse(ctx, 128, 152, 17, 17, radGrad(ctx, 126, 150, 2, 17, [[0, '#fff3c0'], [0.6, '#e6b845'], [1, '#7a5a12']]), '#3d2c08', 4);
      }
      break;
    }
    case 'haori': {
      // Demon Slayer haori over dark uniform
      poly(ctx, [[204, 120], [256, 320], [308, 120], [288, 108], [256, 170], [224, 108]], linGrad(ctx, 208, 112, 300, 320, [[0, '#2f3b52'], [1, '#0a0f1a']]), '#04070d', 5);
      if (id === 'tanjiro') {
        // Checkered green/black haori panels
        const drawPanel = (pts: Array<[number, number]>) => {
          ctx.save();
          ctx.beginPath();
          pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
          ctx.closePath();
          ctx.clip();
          ctx.fillStyle = '#0d1a16';
          ctx.fillRect(0, 80, 512, 440);
          for (let gy = 0; gy < 16; gy++) for (let gx = 0; gx < 18; gx++) {
            if ((gx + gy) % 2 === 0) {
              ctx.fillStyle = '#1f8a70';
              ctx.fillRect(gx * 34 - 20, gy * 34 + 70, 35, 35);
            }
          }
          ctx.restore();
        };
        drawPanel([[128, 120], [198, 102], [214, 300], [190, 512], [64, 512], [98, 280]]);
        drawPanel([[384, 120], [314, 102], [298, 300], [322, 512], [448, 512], [414, 280]]);
        mirroredPoly(ctx, [[128, 120], [198, 102], [214, 300], [190, 512], [64, 512], [98, 280]], undefined, '#04100d', 6);
        mirroredPoly(ctx, [[384, 120], [314, 102], [298, 300], [322, 512], [448, 512], [414, 280]], undefined, '#04100d', 6);
        line(ctx, 176, 470, 206, 470, '#e8dcc4', 12);
      } else if (id === 'zenitsu') {
        const drawPanel = (pts: Array<[number, number]>) => {
          ctx.save();
          ctx.beginPath();
          pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
          ctx.closePath();
          ctx.clip();
          ctx.fillStyle = linGrad(ctx, 60, 100, 450, 500, [[0, '#fff2a8'], [0.5, '#ffb02e'], [1, '#d9740a']]);
          ctx.fillRect(0, 80, 512, 440);
          ctx.fillStyle = '#fff8e0';
          for (let gy = 0; gy < 12; gy++) for (let gx = 0; gx < 12; gx++) {
            const cx = gx * 52 + (gy % 2) * 26;
            const cy = gy * 46 + 80;
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            ctx.lineTo(cx + 22, cy + 36);
            ctx.lineTo(cx - 22, cy + 36);
            ctx.closePath();
            ctx.fill();
          }
          ctx.restore();
        };
        drawPanel([[128, 120], [198, 102], [214, 300], [190, 512], [64, 512], [98, 280]]);
        drawPanel([[384, 120], [314, 102], [298, 300], [322, 512], [448, 512], [414, 280]]);
        mirroredPoly(ctx, [[128, 120], [198, 102], [214, 300], [190, 512], [64, 512], [98, 280]], undefined, '#5c3000', 6);
        mirroredPoly(ctx, [[384, 120], [314, 102], [298, 300], [322, 512], [448, 512], [414, 280]], undefined, '#5c3000', 6);
        for (const y of [250, 320, 390]) ellipse(ctx, 256, y, 10, 10, '#ffd24a', '#5c3000', 3);
      } else {
        // Rengoku: white flame cape with red/gold hem
        const drawPanel = (pts: Array<[number, number]>) => {
          ctx.save();
          ctx.beginPath();
          pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
          ctx.closePath();
          ctx.clip();
          ctx.fillStyle = linGrad(ctx, 60, 100, 450, 512, [[0, '#fff9ec'], [0.55, '#efe2cc'], [1, '#c9b492']]);
          ctx.fillRect(0, 80, 512, 440);
          // Flame tongues along hem & inner edge
          for (let i = 0; i < 7; i++) {
            const x = 52 + i * 30;
            poly(ctx, [[x, 420], [x + 10, 370], [x + 20, 404], [x + 30, 356], [x + 44, 430], [x + 30, 512], [x, 512]], i % 2 === 0 ? '#ff7a18' : '#e62429');
          }
          for (let i = 0; i < 7; i++) {
            const x = 330 + i * 30;
            poly(ctx, [[x, 420], [x + 10, 370], [x + 20, 404], [x + 30, 356], [x + 44, 430], [x + 30, 512], [x, 512]], i % 2 === 0 ? '#e62429' : '#ff7a18');
          }
          ctx.restore();
        };
        drawPanel([[112, 118], [198, 100], [214, 300], [190, 512], [48, 512], [84, 270]]);
        drawPanel([[400, 118], [314, 100], [298, 300], [322, 512], [464, 512], [428, 270]]);
        mirroredPoly(ctx, [[112, 118], [198, 100], [214, 300], [190, 512], [48, 512], [84, 270]], undefined, '#4a2c14', 6);
        mirroredPoly(ctx, [[400, 118], [314, 100], [298, 300], [322, 512], [464, 512], [428, 270]], undefined, '#4a2c14', 6);
        for (const y of [250, 320, 390]) ellipse(ctx, 256, y, 11, 11, '#ffcf4a', '#5c3a08', 3);
      }
      break;
    }
    case 'bare': {
      if (id === 'broly') {
        // Green pelt over massive shoulders
        mirroredPoly(ctx, [[38, 512], [54, 300], [104, 190], [170, 148], [190, 240], [160, 330], [140, 512]], linGrad(ctx, 54, 148, 170, 512, [[0, '#4bd66a'], [1, '#0c4a24']]), '#052012', 7);
        mirroredPoly(ctx, [[474, 512], [458, 300], [408, 190], [342, 148], [322, 240], [352, 330], [372, 512]], linGrad(ctx, 342, 148, 458, 512, [[0, '#4bd66a'], [1, '#0c4a24']]), '#052012', 7);
        // Pectoral lines
        curve(ctx, [[190, 250], [226, 300], [254, 270]], hexToRgba('#3d1c0c', 0.55), 8);
        curve(ctx, [[322, 250], [286, 300], [258, 270]], hexToRgba('#3d1c0c', 0.55), 8);
        line(ctx, 256, 270, 256, 380, hexToRgba('#3d1c0c', 0.45), 7);
        // Gold necklace
        ctx.strokeStyle = '#ffd24a';
        ctx.lineWidth = 12;
        ctx.beginPath();
        ctx.arc(256, 200, 78, 0.2, Math.PI - 0.2);
        ctx.stroke();
        rr(ctx, { x: 232, y: 268, w: 48, h: 38, r: 6, fill: '#ffd24a', stroke: '#7a5208', lw: 4 });
      } else {
        // Ace: shirtless + red bead necklace
        curve(ctx, [[190, 240], [226, 292], [254, 266]], hexToRgba('#7a4524', 0.6), 8);
        curve(ctx, [[322, 240], [286, 292], [258, 266]], hexToRgba('#7a4524', 0.6), 8);
        line(ctx, 256, 266, 256, 372, hexToRgba('#7a4524', 0.45), 7);
        ctx.strokeStyle = '#b81a1e';
        ctx.lineWidth = 16;
        ctx.beginPath();
        ctx.arc(256, 180, 92, 0.15, Math.PI - 0.15);
        ctx.stroke();
        for (let i = 0; i < 9; i++) {
          const a = 0.28 + (i / 8) * (Math.PI - 0.56);
          ellipse(ctx, 256 + Math.cos(a) * 92, 180 + Math.sin(a) * 92, 8, 8, '#ff5a5e', '#5a0608', 2);
        }
      }
      break;
    }
    default:
      break;
  }

  // 4) Emblem on top
  if (st.emblem && st.emblem !== 'none') drawChestEmblem(ctx, st.emblem, p, st);

  // 5) Global rim light + glow accents using palette
  ctx.save();
  torsoPath(ctx, big);
  ctx.clip();
  const rim = ctx.createLinearGradient(0, 100, 512, 300);
  rim.addColorStop(0, hexToRgba(p.glow, 0.3));
  rim.addColorStop(0.25, hexToRgba(p.glow, 0));
  rim.addColorStop(0.75, hexToRgba(p.glow, 0));
  rim.addColorStop(1, hexToRgba(p.glow, 0.22));
  ctx.fillStyle = rim;
  ctx.fillRect(0, 80, 512, 440);
  // custom colour wash for user-created armor
  if (id === 'gojo' || id === 'doom' || id === 'superman') {
    ctx.fillStyle = hexToRgba(p.primary, 0.12);
    ctx.fillRect(0, 80, 512, 440);
  }
  ctx.restore();
  ctx.save();
  torsoPath(ctx, big);
  ctx.strokeStyle = hexToRgba(p.glow, 0.55);
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();
}

function stubColor(st: BodyStyle, amt: number): string {
  return shade(st.base, amt);
}

export { BODY_ART };
