/* Animated stand-in feed used when no camera is available (or when the user picks the demo feed).
 * It renders a synthetic presenter so the studio, tracking pipeline and effects remain testable
 * on machines without a webcam; it is always labelled "DEMO FEED" in the UI. */
export class DemoFeed {
  readonly canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private raf = 0;
  private t0 = performance.now();
  private running = false;
  private stars: Array<{ x: number; y: number; r: number; p: number; s: number }> = [];

  constructor(width = 1280, height = 720) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = width;
    this.canvas.height = height;
    this.ctx = this.canvas.getContext('2d', { alpha: false })!;
    let seed = 1337;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < 90; i++) {
      this.stars.push({ x: rnd() * width, y: rnd() * height, r: 0.6 + rnd() * 2.2, p: rnd() * 6.28, s: 0.4 + rnd() * 1.6 });
    }
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.t0 = performance.now();
    const loop = () => {
      if (!this.running) return;
      this.draw((performance.now() - this.t0) / 1000);
      this.raf = requestAnimationFrame(loop);
    };
    this.draw(0);
    this.raf = requestAnimationFrame(loop);
  }

  stop(): void {
    this.running = false;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  private draw(t: number): void {
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;
    const cx = W * 0.5;
    const horizon = H * 0.7;

    // Sky
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#0b0a26');
    sky.addColorStop(0.45, '#1a1145');
    sky.addColorStop(0.7, '#2b1560');
    sky.addColorStop(1, '#07061a');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    // Nebula glow orbs
    for (let i = 0; i < 3; i++) {
      const ox = cx + Math.cos(t * 0.17 + i * 2.1) * W * 0.28;
      const oy = H * 0.34 + Math.sin(t * 0.23 + i * 1.4) * H * 0.12;
      const g = ctx.createRadialGradient(ox, oy, 0, ox, oy, W * 0.3);
      const cols = ['124,58,237', '6,182,212', '236,72,153'];
      g.addColorStop(0, `rgba(${cols[i]},0.34)`);
      g.addColorStop(1, `rgba(${cols[i]},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }

    // Stars
    for (const s of this.stars) {
      const a = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(t * s.s + s.p));
      ctx.fillStyle = `rgba(220,235,255,${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(s.x, (s.y + t * 4 * s.s) % horizon, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Planet with ring
    const pr = H * 0.17;
    const px = W * 0.77;
    const py = H * 0.24;
    const pg = ctx.createRadialGradient(px - pr * 0.35, py - pr * 0.35, pr * 0.1, px, py, pr);
    pg.addColorStop(0, '#8fd8ff');
    pg.addColorStop(0.45, '#4c6fff');
    pg.addColorStop(1, '#1a1250');
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-0.38);
    ctx.strokeStyle = 'rgba(180,220,255,0.55)';
    ctx.lineWidth = Math.max(2, H * 0.006);
    ctx.beginPath();
    ctx.ellipse(0, 0, pr * 1.65, pr * 0.38, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Neon horizon grid
    const gridG = ctx.createLinearGradient(0, horizon, 0, H);
    gridG.addColorStop(0, 'rgba(34,211,238,0.0)');
    gridG.addColorStop(1, 'rgba(34,211,238,0.35)');
    ctx.fillStyle = gridG;
    ctx.fillRect(0, horizon, W, H - horizon);
    ctx.strokeStyle = 'rgba(139,92,246,0.55)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i <= 14; i++) {
      const u = i / 14;
      const y = horizon + Math.pow(u, 2.1) * (H - horizon);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }
    for (let i = -12; i <= 12; i++) {
      ctx.beginPath();
      ctx.moveTo(cx + i * W * 0.018, horizon);
      ctx.lineTo(cx + i * W * 0.16, H);
      ctx.stroke();
    }

    // Horizon glow line
    const hg = ctx.createLinearGradient(0, 0, W, 0);
    hg.addColorStop(0, 'rgba(34,211,238,0)');
    hg.addColorStop(0.5, 'rgba(220,240,255,0.9)');
    hg.addColorStop(1, 'rgba(34,211,238,0)');
    ctx.fillStyle = hg;
    ctx.fillRect(0, horizon - 2, W, 4);

    // Presenter silhouette
    const sway = Math.sin(t * 0.9) * W * 0.008;
    const bob = Math.sin(t * 1.8) * H * 0.006;
    const shY = horizon - H * 0.1 + bob; // shoulder line
    const headR = H * 0.105;
    const headX = cx + sway;
    const headY = shY - headR * 1.35 + bob * 0.5;

    // Body fill
    const bodyGrad = ctx.createLinearGradient(0, headY - headR, 0, H);
    bodyGrad.addColorStop(0, '#1b1f3a');
    bodyGrad.addColorStop(1, '#070912');
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.moveTo(cx - W * 0.19, H);
    ctx.quadraticCurveTo(cx - W * 0.185, shY - H * 0.02, cx - W * 0.11 + sway * 0.4, shY - H * 0.035);
    ctx.quadraticCurveTo(cx - W * 0.035, shY - H * 0.07, headX - headR * 0.52, headY + headR * 0.55);
    ctx.lineTo(headX + headR * 0.52, headY + headR * 0.55);
    ctx.quadraticCurveTo(cx + W * 0.035, shY - H * 0.07, cx + W * 0.11 + sway * 0.4, shY - H * 0.035);
    ctx.quadraticCurveTo(cx + W * 0.185, shY - H * 0.02, cx + W * 0.19, H);
    ctx.closePath();
    ctx.fill();

    // Rim lights on body
    ctx.strokeStyle = 'rgba(34,211,238,0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - W * 0.19, H);
    ctx.quadraticCurveTo(cx - W * 0.185, shY - H * 0.02, cx - W * 0.11 + sway * 0.4, shY - H * 0.035);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(168,85,247,0.6)';
    ctx.beginPath();
    ctx.moveTo(cx + W * 0.19, H);
    ctx.quadraticCurveTo(cx + W * 0.185, shY - H * 0.02, cx + W * 0.11 + sway * 0.4, shY - H * 0.035);
    ctx.stroke();

    // Waving arm (raised, palm outward)
    const shoulderR = { x: cx + W * 0.115, y: shY - H * 0.02 };
    const elbow = { x: shoulderR.x + W * 0.095, y: shoulderR.y - H * 0.105 + Math.sin(t * 2.4) * H * 0.012 };
    const hand = { x: elbow.x + W * 0.035 + Math.sin(t * 3.2) * W * 0.028, y: elbow.y - H * 0.125 + Math.cos(t * 3.2) * H * 0.018 };
    ctx.strokeStyle = '#161a32';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = H * 0.058;
    ctx.beginPath();
    ctx.moveTo(shoulderR.x, shoulderR.y);
    ctx.lineTo(elbow.x, elbow.y);
    ctx.lineTo(hand.x, hand.y);
    ctx.stroke();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = 'rgba(34,211,238,0.5)';
    ctx.beginPath();
    ctx.moveTo(shoulderR.x + H * 0.022, shoulderR.y - H * 0.01);
    ctx.lineTo(elbow.x + H * 0.018, elbow.y - H * 0.014);
    ctx.stroke();
    // Palm + fingers
    ctx.fillStyle = '#1c2140';
    ctx.beginPath();
    ctx.arc(hand.x, hand.y, H * 0.036, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1c2140';
    ctx.lineWidth = H * 0.014;
    for (let f = 0; f < 4; f++) {
      const ang = -1.95 + f * 0.3 + Math.sin(t * 3.2 + f) * 0.08;
      const len = H * (f === 1 || f === 2 ? 0.062 : 0.05);
      ctx.beginPath();
      ctx.moveTo(hand.x + Math.cos(ang) * H * 0.024, hand.y + Math.sin(ang) * H * 0.024);
      ctx.lineTo(hand.x + Math.cos(ang) * len, hand.y + Math.sin(ang) * len);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(hand.x - H * 0.02, hand.y + H * 0.004);
    ctx.lineTo(hand.x - H * 0.052 + Math.sin(t * 3.2) * 4, hand.y - H * 0.024);
    ctx.stroke();

    // Head
    const hg2 = ctx.createRadialGradient(headX - headR * 0.3, headY - headR * 0.3, headR * 0.1, headX, headY, headR);
    hg2.addColorStop(0, '#3a4166');
    hg2.addColorStop(0.6, '#1c2140');
    hg2.addColorStop(1, '#0c0f20');
    ctx.fillStyle = hg2;
    ctx.beginPath();
    ctx.ellipse(headX, headY, headR * 0.86, headR, 0, 0, Math.PI * 2);
    ctx.fill();
    // Rim light on head
    ctx.strokeStyle = 'rgba(190,230,255,0.75)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(headX, headY, headR * 0.86, headR, 0, Math.PI * 1.05, Math.PI * 1.72);
    ctx.stroke();
    // Subtle visor glow (where the face overlay lands)
    ctx.fillStyle = 'rgba(120,200,255,0.22)';
    ctx.beginPath();
    ctx.ellipse(headX, headY + headR * 0.02, headR * 0.56, headR * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // Watermark
    ctx.font = `600 ${Math.round(H * 0.03)}px "Bahnschrift", "Segoe UI", sans-serif`;
    ctx.fillStyle = 'rgba(220,230,255,0.6)';
    ctx.fillText('MULTIVERSE X  ·  DEMO FEED', W * 0.025, H * 0.06);
  }
}
