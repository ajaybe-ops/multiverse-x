/* GLSL shaders for the base compositor, beams, portals, slashes and domain overlays. */

export const BASE_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const NOISE = /* glsl */ `
float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 345.45));
  p += dot(p, p + 34.345);
  return fract(p.x * p.y);
}
float hash11(float p) {
  p = fract(p * 0.1031);
  p *= p + 33.33;
  p *= p + p;
  return fract(p);
}
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * vnoise(p);
    p = p * 2.03 + vec2(17.3, 9.1);
    a *= 0.5;
  }
  return v;
}
`;

export const BASE_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tVideo;
uniform sampler2D tMask;
uniform float uTime;
uniform float uAspect;
uniform float uMirror;
uniform float uHasVideo;
uniform float uHasMask;
uniform float uAuraPower;
uniform float uAuraMode;
uniform float uBgMode;
uniform float uGrade;
uniform float uBgFx;
uniform float uFlash;
uniform float uTransform;
uniform float uGlitch;
uniform float uDim;
uniform float uBypass;
uniform float uDomain;
uniform float uDomainMode;
uniform float uSpeed;
uniform float uRim;
uniform float uViewAspect;
uniform vec3 uPrimary;
uniform vec3 uSecondary;
uniform vec3 uGlow;
uniform vec3 uDark;
uniform vec3 uBg;
uniform vec3 uFlashColor;
uniform vec3 uTransformColor;
${NOISE}

vec3 auraTint(int mode, vec2 p, float t) {
  float n = fbm(vec2(p.x * 3.0 + t * 0.4, p.y * 3.0 - t * 0.8));
  if (mode == 0) return mix(vec3(1.0, 0.35, 0.06), vec3(1.0, 0.86, 0.35), n);
  if (mode == 1) return mix(vec3(0.35, 0.8, 1.0), vec3(0.95, 0.98, 1.0), step(0.55, n));
  if (mode == 2) return mix(uGlow, vec3(1.0, 0.96, 0.82), 0.55) * (0.8 + 0.4 * n);
  if (mode == 3) return mix(vec3(0.95, 0.12, 0.25), vec3(1.0, 0.3, 0.75), n);
  if (mode == 4) return mix(vec3(0.45, 0.3, 1.0), vec3(0.55, 0.9, 1.0), n);
  if (mode == 5) return mix(vec3(1.0, 0.75, 0.12), vec3(1.0, 0.98, 0.7), smoothstep(0.5, 0.8, n));
  if (mode == 6) return mix(vec3(0.1, 0.5, 1.0), vec3(0.55, 0.95, 1.0), n);
  if (mode == 7) return mix(vec3(0.35, 0.1, 0.6), vec3(0.2, 0.95, 0.9), smoothstep(0.6, 0.9, n));
  if (mode == 8) return mix(vec3(0.12, 0.05, 0.25), vec3(0.55, 0.25, 0.95), n * 0.6);
  if (mode == 9) return mix(uPrimary, vec3(0.3, 0.9, 1.0), n);
  if (mode == 10) return mix(vec3(0.15, 0.55, 1.0), vec3(0.8, 0.96, 1.0), n);
  if (mode == 11) return mix(vec3(0.85, 0.08, 0.1), vec3(1.0, 0.55, 0.25), n);
  return mix(uPrimary, uGlow, n);
}

vec3 background(int mode, vec2 p, float t) {
  vec2 q = vec2((p.x - 0.5) * uAspect, p.y - 0.5);
  float r = length(q);
  float a = atan(q.y, q.x);
  if (mode == 1) {
    // tinted cosmos
    float n = fbm(q * 2.2 + vec2(t * 0.05, -t * 0.03));
    float n2 = fbm(q * 4.5 - vec2(t * 0.08, t * 0.04) + n * 2.0);
    vec3 c = mix(uDark * 0.8, uPrimary * 0.42, smoothstep(0.35, 0.85, n * 0.7 + n2 * 0.5));
    c = mix(c, uBg * 0.8, smoothstep(0.75, 0.0, r) * 0.55);
    float stars = pow(hash21(floor(p * 420.0) + floor(t * 2.0) * 0.0), 34.0);
    c += vec3(stars) * (0.5 + 0.5 * sin(t * 3.0 + hash21(floor(p * 420.0)) * 40.0));
    c += uGlow * 0.18 * smoothstep(0.55, 0.0, r) * (0.6 + 0.4 * sin(t * 1.2));
    return c;
  }
  if (mode == 2) {
    // void vortex
    float sw = sin(a * 3.0 + r * 9.0 - t * 0.9 + fbm(q * 3.0) * 3.0) * 0.5 + 0.5;
    vec3 c = mix(vec3(0.012, 0.008, 0.03), mix(uPrimary, uSecondary, sw) * 0.5, smoothstep(0.65, 0.0, r) * (0.35 + sw * 0.55));
    c += vec3(0.6, 0.45, 1.0) * 0.22 * smoothstep(0.28, 0.0, r);
    return c;
  }
  if (mode == 3) {
    // speed force tunnel
    float ang = a * 26.0 + sin(r * 14.0 - t * 20.0) * 0.6;
    float streak = pow(hash11(floor(ang * 2.0) + 3.0), 4.0);
    float dash = smoothstep(0.2, 0.9, fract(r * 2.2 - t * 3.2 + hash11(floor(ang * 2.0)) * 4.0));
    vec3 c = mix(vec3(0.03, 0.015, 0.02), uBg * 0.9, smoothstep(0.8, 0.05, r));
    c += mix(uPrimary, uGlow, 0.5) * streak * dash * (1.0 - smoothstep(0.35, 0.95, r)) * 2.4;
    c += vec3(1.0, 0.85, 0.3) * 0.14 * smoothstep(0.2, 0.0, r);
    return c;
  }
  if (mode == 4) {
    // storm sky
    float n = fbm(vec2(q.x * 2.2 + t * 0.12, q.y * 2.6 - t * 0.22));
    vec3 c = mix(vec3(0.015, 0.02, 0.05), uPrimary * 0.45, smoothstep(0.35, 0.9, n));
    float bolt = smoothstep(0.045, 0.0, abs(sin(q.x * 18.0 + n * 8.0 + t * 0.6) * 0.5 + (n - 0.5) * 2.0));
    float flick = step(0.82, hash11(floor(t * 8.0))) * (0.5 + 0.5 * sin(t * 50.0));
    c += mix(uSecondary, vec3(0.85, 0.95, 1.0), 0.6) * bolt * flick * 1.6;
    return c;
  }
  if (mode == 5) {
    // inferno
    float n = fbm(vec2(q.x * 3.0, q.y * 2.4 - t * 1.6));
    float n2 = fbm(vec2(q.x * 5.0 + n, q.y * 4.0 - t * 2.6));
    float fire = smoothstep(0.35, 0.95, n * 0.6 + n2 * 0.6 + smoothstep(0.55, -0.4, q.y) * 0.45);
    vec3 c = mix(vec3(0.05, 0.008, 0.01), vec3(0.95, 0.28, 0.04), fire);
    c = mix(c, vec3(1.0, 0.85, 0.45), smoothstep(0.75, 1.05, fire + n2 * 0.35));
    c += mix(uSecondary, vec3(1.0, 0.3, 0.1), 0.5) * 0.25 * fire;
    // embers
    float emb = pow(hash21(floor(vec2(p.x * 160.0 + sin(t + p.y * 9.0), (p.y + t * 0.15) * 160.0))), 26.0);
    c += vec3(1.0, 0.6, 0.2) * emb * 6.0;
    return c;
  }
  if (mode == 6) {
    // deep space nebula
    float n = fbm(q * 2.4 + vec2(t * 0.04, 0.0));
    float n2 = fbm(q * 3.6 - n * 1.5);
    vec3 c = mix(vec3(0.01, 0.01, 0.05), uPrimary * 0.55, smoothstep(0.3, 0.9, n));
    c = mix(c, uSecondary * 0.6, smoothstep(0.45, 1.0, n2) * 0.65);
    vec2 sp = floor(p * vec2(260.0 * uAspect, 260.0));
    float star = pow(hash21(sp), 44.0);
    c += vec3(0.9, 0.95, 1.0) * star * 9.0 * (0.6 + 0.4 * sin(t * 2.0 + hash21(sp) * 30.0));
    c += uGlow * 0.12 * smoothstep(0.7, 0.0, r);
    return c;
  }
  if (mode == 7) {
    // detective noir scan-room
    vec2 g = abs(fract(q * vec2(10.0, 6.0)) - 0.5);
    float line = smoothstep(0.48, 0.5, max(g.x, g.y));
    float scan = 0.5 + 0.5 * sin(p.y * 220.0 - t * 8.0);
    vec3 c = mix(vec3(0.01, 0.03, 0.04), uPrimary * 0.25 + vec3(0.03, 0.1, 0.12), smoothstep(0.0, 0.9, fbm(q * 3.0 + t * 0.05)));
    c += uGlow * line * 0.22;
    c += uSecondary * 0.05 * scan;
    return c;
  }
  return vec3(0.02, 0.025, 0.04);
}

vec3 gradePixel(vec3 c, int g) {
  float lum = dot(c, vec3(0.299, 0.587, 0.114));
  // base contrast/saturation
  c = mix(vec3(lum), c, 1.12);
  c = (c - 0.5) * 1.06 + 0.5;
  if (g == 1) { // marvel: punchy warm reds, teal shadows
    c = mix(c, c * vec3(1.1, 0.98, 0.94) + vec3(0.02, 0.0, 0.0), 0.7);
    c += vec3(-0.02, 0.01, 0.04) * (1.0 - lum) * 0.7;
  } else if (g == 2) { // dark / gotham
    c = mix(vec3(lum), c, 0.72);
    c = (c - 0.5) * 1.22 + 0.46;
    c *= vec3(0.86, 0.94, 1.08);
    c += vec3(0.0, 0.02, 0.05) * (1.0 - lum);
  } else if (g == 3) { // anime
    c = mix(vec3(lum), c, 1.3);
    c = (c - 0.5) * 1.18 + 0.52;
    c = pow(max(c, 0.0), vec3(0.94));
  } else if (g == 4) { // dragonball: vivid warm
    c = mix(vec3(lum), c, 1.28);
    c = (c - 0.5) * 1.12 + 0.52;
    c *= vec3(1.08, 1.02, 0.94);
  } else if (g == 5) { // naruto: crisp
    c = mix(vec3(lum), c, 1.16);
    c = (c - 0.5) * 1.1 + 0.5;
    c *= vec3(1.02, 1.0, 0.97);
  } else if (g == 6) { // cursed: cold shadows, magenta mid
    c = mix(c, c * vec3(0.92, 0.88, 1.1), 0.7);
    c += vec3(0.04, -0.02, 0.05) * (0.5 - abs(lum - 0.5));
    c = (c - 0.5) * 1.14 + 0.48;
  } else if (g == 7) { // demon / taisho
    c = mix(vec3(lum), c, 1.08);
    c *= vec3(1.06, 0.98, 0.92);
    c = (c - 0.5) * 1.1 + 0.5;
  } else if (g == 8) { // pirate: golden
    c *= vec3(1.08, 1.0, 0.88);
    c = mix(vec3(lum), c, 1.12);
  } else if (g == 9) { // detective: desat teal
    c = mix(vec3(lum), c, 0.6);
    c *= vec3(0.88, 1.0, 1.06);
    c = (c - 0.5) * 1.2 + 0.44;
  } else if (g == 10) { // void: violet tint + contrast
    c = mix(vec3(lum), c, 1.02);
    c = (c - 0.5) * 1.14 + 0.5;
    c = c * vec3(0.94, 0.92, 1.1) + vec3(0.02, 0.0, 0.05);
  } else if (g == 11) { // inferno: warm crush
    c *= vec3(1.14, 0.96, 0.86);
    c = (c - 0.5) * 1.12 + 0.48;
  } else if (g == 12) { // chaos
    c = mix(vec3(lum), c, 1.24);
    c *= vec3(1.06, 0.94, 1.08);
    c = (c - 0.5) * 1.14 + 0.5;
  }
  return clamp(c, 0.0, 1.4);
}

vec3 domainLook(int mode, vec2 p, float t, vec3 col) {
  vec2 q = vec2((p.x - 0.5) * uAspect, p.y - 0.5);
  float r = length(q);
  float a = atan(q.y, q.x);
  if (mode == 0) {
    // Unlimited Void — starfield + churning purple/blue
    float n = fbm(q * 3.0 + vec2(t * 0.1, t * 0.06));
    vec3 sky = mix(vec3(0.03, 0.02, 0.1), vec3(0.3, 0.35, 1.0), n * 0.8);
    vec2 sp = floor(p * vec2(300.0 * uAspect, 300.0));
    float star = pow(hash21(sp + floor(t * 3.0) * 0.1), 40.0);
    sky += vec3(0.9, 0.95, 1.0) * star * 10.0;
    float ring = smoothstep(0.03, 0.0, abs(r - 0.32 - 0.03 * sin(t * 2.0)));
    col = mix(col, col * vec3(0.55, 0.6, 0.95) + sky, 0.58);
    col += vec3(0.5, 0.7, 1.0) * ring * 0.5;
  } else if (mode == 1) {
    // Malevolent Shrine — blood sky, black shrine silhouette
    vec3 sky = mix(vec3(0.25, 0.01, 0.02), vec3(0.75, 0.1, 0.06), fbm(q * 2.0 + vec2(t * 0.05, 0.0)));
    float pillar = step(0.72, hash21(vec2(floor(p.x * 14.0), 2.0))) * step(0.52, p.y) * 0.6;
    vec3 shrine = vec3(0.03, 0.0, 0.01) + pillar * vec3(0.25, 0.02, 0.02);
    // roof line
    float roof = smoothstep(0.03, 0.0, abs(p.y - 0.22 - abs(p.x - 0.5) * 0.5));
    col = mix(col, col * vec3(0.72, 0.42, 0.4) + sky * 0.72 + shrine * 0.55, 0.62);
    col = mix(col, vec3(0.02), roof * 0.8);
  } else if (mode == 2) {
    // detective board — teal schematic overlay
    vec2 g = abs(fract(q * vec2(14.0, 9.0)) - 0.5);
    float grid = smoothstep(0.47, 0.5, max(g.x, g.y));
    float scan = 0.5 + 0.5 * sin(p.y * 260.0 - t * 10.0);
    col = col * vec3(0.62, 0.86, 0.95) + vec3(0.0, 0.06, 0.08);
    col += uGlow * grid * 0.25 + uSecondary * scan * 0.05;
  } else if (mode == 3) {
    // chaos realm
    float sw = sin(a * 5.0 + r * 16.0 - t * 2.0 + fbm(q * 4.0) * 4.0) * 0.5 + 0.5;
    col = mix(col * vec3(0.9, 0.55, 0.95), col * vec3(1.1, 0.7, 0.9) + mix(vec3(0.5, 0.05, 0.2), vec3(1.0, 0.25, 0.75), sw) * 0.8, 0.62);
  } else if (mode == 4) {
    // inferno domain
    float fire = fbm(vec2(q.x * 4.0, q.y * 3.0 - t * 2.2));
    vec3 fl = mix(vec3(0.3, 0.03, 0.0), vec3(1.0, 0.55, 0.12), smoothstep(0.35, 0.9, fire));
    col = mix(col * vec3(1.05, 0.78, 0.66) + fl * 0.55, fl, smoothstep(0.55, 0.95, fire + smoothstep(0.4, -0.3, q.y) * 0.5) * 0.65);
  } else if (mode == 5) {
    // cosmic domain
    float n = fbm(q * 3.2 + vec2(t * 0.08, 0.0));
    float n2 = fbm(q * 5.0 - n + vec2(0.0, t * 0.05));
    vec3 neb = mix(vec3(0.05, 0.02, 0.2), mix(uPrimary, vec3(0.3, 0.7, 1.0), n2), smoothstep(0.3, 0.9, n));
    float star = pow(hash21(floor(p * vec2(280.0 * uAspect, 280.0))), 40.0);
    col = mix(col, col * 0.55 + neb * 0.95, 0.6);
    col += vec3(1.0, 0.95, 0.85) * star * 8.0;
  } else {
    // purgatory — pale storm clouds
    float n = fbm(q * 3.0 + vec2(t * 0.15, -t * 0.05));
    vec3 cloud = mix(vec3(0.06, 0.07, 0.1), vec3(0.72, 0.76, 0.85), smoothstep(0.3, 0.9, n));
    col = mix(col * vec3(0.7, 0.74, 0.82) + cloud * 0.55, cloud, 0.35);
  }
  return col;
}

void main() {
  vec2 uv = vUv;
  float mx = uMirror > 0.5 ? 1.0 - uv.x : uv.x;
  vec3 raw = uHasVideo > 0.5 ? texture2D(tVideo, vec2(mx, uv.y)).rgb : vec3(0.015, 0.018, 0.03);

  if (uBypass > 0.5) {
    gl_FragColor = vec4(raw, 1.0);
    return;
  }

  // Mask (NOTE: DataTexture row 0 = top of image, so v is flipped)
  vec2 muv = vec2(mx, 1.0 - uv.y);
  float m = 1.0;
  if (uHasMask > 0.5) {
    m = texture2D(tMask, muv).r;
    m = smoothstep(0.18, 0.82, m);
  }

  // Subject with grade + optional chromatic glitch
  vec3 subj;
  if (uGlitch > 0.01) {
    float off = 0.012 * uGlitch;
    vec3 rC = texture2D(tVideo, vec2(mx + off, uv.y)).rgb;
    vec3 bC = texture2D(tVideo, vec2(mx - off, uv.y)).rgb;
    subj = vec3(rC.r, raw.g, bC.b);
  } else {
    subj = raw;
  }
  subj = gradePixel(subj, int(uGrade + 0.5));

  // Background
  vec3 bg = raw;
  int bm = int(uBgMode + 0.5);
  if (uBgFx > 0.5) {
    if (bm > 0) bg = background(bm, vec2(mx, uv.y), uTime);
    else bg = background(1, vec2(mx, uv.y), uTime);
    vec3 col = mix(bg, subj, m);
    // Darken the backdrop near the subject for readability and separation
    col = mix(col, col * 0.82, (1.0 - m) * 0.5);
    bg = col;
  } else {
    bg = subj;
  }
  vec3 col = bg;

  // ── Aura: silhouette rim fire driven by mask sampling around the pixel ──
  if (uHasMask > 0.5 && uAuraPower > 0.01) {
    vec2 p = vec2(mx * uAspect, uv.y);
    float t = uTime;
    int am = int(uAuraMode + 0.5);
    vec3 ac = auraTint(am, p, t);
    // radial distance of aura from silhouette, modulated by noise so it licks like flames
    float n = fbm(vec2(p.x * 4.5, p.y * 4.5 - t * 1.4));
    float n2 = fbm(vec2(p.x * 9.0 + 3.0, p.y * 9.0 - t * 2.6));
    float radius = (0.014 + 0.05 * n + 0.03 * n2) * (0.75 + 0.55 * uAuraPower);
    float band = 0.0;
    float edge = 0.0;
    for (int i = 0; i < 8; i++) {
      float ang = float(i) * 0.785398 + n * 1.5;
      vec2 off = vec2(cos(ang) / uAspect, sin(ang)) * radius;
      float s = texture2D(tMask, muv - vec2(off.x * (uMirror > 0.5 ? 1.0 : 1.0), off.y)).r;
      band = max(band, s);
      edge = max(edge, abs(s - m) > 0.35 ? 1.0 : 0.0);
    }
    // also upward-biased flame tongues
    float up = texture2D(tMask, muv - vec2(0.0, radius * 1.6)).r;
    float tongue = texture2D(tMask, muv - vec2((n - 0.5) * 0.05, radius * 2.3)).r;
    float outside = (1.0 - m);
    float glow = band * outside * 0.85 + up * outside * 0.45 + tongue * outside * 0.3 + edge * 0.35;
    glow *= (0.6 + 0.8 * n) * uAuraPower;
    vec3 auraCol = ac * glow * 1.7;
    // inner silhouette rim light
    float rim = m * (1.0 - m) * 4.0;
    col += auraCol + ac * rim * 0.35 * uAuraPower;
    // sparks riding the aura
    float spark = pow(hash21(floor(vec2(p.x * 90.0, (p.y - t * 0.35) * 90.0))), 28.0);
    col += ac * spark * outside * band * 14.0 * uAuraPower * step(0.45, n2 + 0.45);
    // extra mode signatures
    if (am == 1 || am == 5 || am == 10) {
      float bolt = smoothstep(0.03, 0.0, abs(sin(p.y * 26.0 + n * 10.0 + t * 9.0) * 0.4 + (n2 - 0.5) * 2.0));
      col += vec3(0.75, 0.94, 1.0) * bolt * band * outside * 1.6 * uAuraPower;
    }
    if (am == 2) {
      float ray = pow(0.5 + 0.5 * sin(atan(p.y - 0.5, p.x - 0.5 * uAspect) * 20.0 + t * 0.7), 6.0);
      col += ac * ray * band * outside * 0.9 * uAuraPower;
    }
  }

  // ── Speed lines (speed force / overdrive) ──
  if (uSpeed > 0.01) {
    vec2 q = vec2((mx - 0.5) * uAspect, uv.y - 0.5);
    float a = atan(q.y, q.x);
    float r = length(q);
    float id = floor((a / 6.2831853 + 0.5) * 90.0 + sin(t_speed(uTime, r)) * 0.3);
    float streak = pow(hash11(id * 1.37 + 5.0), 5.0);
    float dash = smoothstep(0.35, 0.95, fract(r * 2.4 - uTime * 2.6 + hash11(id) * 3.0));
    col += vec3(1.0, 0.92, 0.65) * streak * dash * smoothstep(0.08, 0.5, r) * uSpeed * 1.8;
  }

  // ── Domain overlay ──
  if (uDomain > 0.01) {
    vec3 d = domainLook(int(uDomainMode + 0.5), vec2(mx, uv.y), uTime, col);
    col = mix(col, d, uDomain);
    float edgeFade = smoothstep(0.0, 0.18, uv.x) * smoothstep(1.0, 0.82, uv.x) * smoothstep(0.0, 0.12, uv.y) * smoothstep(1.0, 0.88, uv.y);
    col = mix(col * (1.0 - 0.25 * uDomain), col, edgeFade);
  }

  // ── Transformation sequence energy ──
  if (uTransform > 0.01) {
    vec2 q = vec2((uv.x - 0.5) * uAspect, uv.y - 0.5);
    float r = length(q);
    float a = atan(q.y, q.x);
    float ring = sin(r * 34.0 - uTime * 16.0) * 0.5 + 0.5;
    float rings = pow(ring, 5.0) * (1.0 - smoothstep(0.15, 0.75, r)) * uTransform;
    float rays = pow(0.5 + 0.5 * sin(a * 22.0 + uTime * 5.0), 12.0) * smoothstep(0.75, 0.05, r) * uTransform;
    float streak = pow(0.5 + 0.5 * sin(a * 46.0 - uTime * 12.0), 8.0) * smoothstep(0.1, 0.6, r) * uTransform;
    col += uTransformColor * (rings * 0.85 + rays * 0.6) + vec3(1.0) * streak * 0.35;
    col = mix(col, uTransformColor, smoothstep(0.85, 1.0, uTransform) * 0.18);
  }

  // ── Flash ──
  if (uFlash > 0.005) {
    col = mix(col, uFlashColor, clamp(uFlash, 0.0, 1.0));
    col += vec3(0.25) * smoothstep(0.6, 1.0, uFlash);
  }

  // ── Vignette + dim ──
  vec2 vq = vec2((uv.x - 0.5) * uViewAspect, uv.y - 0.5);
  float vig = smoothstep(0.42, 0.95, length(vq));
  col *= 1.0 - 0.42 * vig;
  col *= 1.0 - 0.3 * uDim;

  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

// helper referenced above (kept tiny to avoid duplicated trig)
const SPEED_FN = '';
export const BASE_FRAG_FULL = BASE_FRAG.replace('t_speed(uTime, r)', '(uTime * 0.7 + r * 3.0)');

/* ───────────────────────────── Overlay effect shaders ───────────────────────────── */

export const FX_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const BEAM_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform float uTime;
uniform float uProgress;
uniform float uPower;
uniform vec3 uColorA;
uniform vec3 uColorB;
uniform float uCore;
${NOISE}
void main() {
  float y = vUv.y - 0.5;
  float wob = (vnoise(vec2(vUv.x * 14.0 - uTime * 14.0, 1.0)) - 0.5) * 0.16;
  float d = abs(y + wob * (1.0 - uCore * 0.8));
  float width = mix(0.42, 0.16, uCore) * uPower;
  float body = smoothstep(width, 0.0, d);
  float core = smoothstep(width * 0.4, 0.0, d);
  float flow = fbm(vec2(vUv.x * 9.0 - uTime * 9.0, y * 8.0 + uTime * 2.0));
  float flicker = 0.82 + 0.18 * sin(uTime * 42.0 + vUv.x * 20.0);
  float head = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.9, vUv.x);
  float tail = smoothstep(1.0 - uProgress * 1.15, 1.0 - uProgress * 0.75, vUv.x);
  float alpha = (body * (0.55 + flow * 0.6) + core * 1.2) * head * (1.0 - tail * 0.0) * flicker;
  vec3 col = mix(uColorA, uColorB, flow) * alpha + vec3(1.0) * core * 0.9 * head;
  gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
}
`;

export const PORTAL_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform float uTime;
uniform float uOpen;
uniform vec3 uColorA;
uniform vec3 uColorB;
${NOISE}
void main() {
  vec2 p = vUv - 0.5;
  float r = length(p) * 2.0;
  float a = atan(p.y, p.x);
  float edge = smoothstep(1.0, 0.94, r) * smoothstep(0.0, 0.06, r);
  float sw = fbm(vec2(a * 2.2 + r * 5.0 - uTime * 2.4, r * 4.0 - uTime * 1.6));
  float arm = pow(0.5 + 0.5 * sin(a * 3.0 + r * 8.0 - uTime * 4.0 + sw * 4.0), 3.0);
  float coreR = 0.22 * uOpen;
  float core = smoothstep(coreR, 0.0, r);
  vec3 col = mix(uColorA, uColorB, sw) * (0.35 + arm * 1.3) * edge;
  col += vec3(1.0) * core * (0.8 + 0.4 * sin(uTime * 20.0));
  col += mix(uColorB, vec3(1.0), 0.5) * pow(smoothstep(0.86, 1.0, r), 3.0) * smoothstep(1.0, 0.95, r) * 2.0;
  col *= smoothstep(0.0, 0.25, uOpen);
  float alpha = clamp((edge * (0.45 + arm * 0.8) + core) * uOpen, 0.0, 1.0);
  gl_FragColor = vec4(col, alpha);
}
`;

export const RING_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform float uTime;
uniform float uProgress;
uniform vec3 uColorA;
uniform vec3 uColorB;
${NOISE}
void main() {
  vec2 p = vUv - 0.5;
  float r = length(p) * 2.0;
  float a = atan(p.y, p.x);
  float wob = (fbm(vec2(a * 3.0 + uTime * 0.8, uProgress * 4.0)) - 0.5) * 0.14;
  float ringR = 0.12 + uProgress * 0.82;
  float d = abs(r - ringR - wob * uProgress);
  float sharp = smoothstep(0.085 * (1.0 - uProgress * 0.5), 0.0, d);
  float glow = smoothstep(0.3, 0.0, d) * 0.4;
  float fade = (1.0 - uProgress) * smoothstep(0.0, 0.12, uProgress);
  float n = fbm(vec2(a * 5.0, r * 7.0 - uTime * 3.0));
  vec3 col = mix(uColorA, uColorB, n) * (sharp * 1.8 + glow) + vec3(1.0) * sharp * 0.5;
  gl_FragColor = vec4(col * fade, clamp((sharp + glow) * fade, 0.0, 1.0));
}
`;

export const SLASH_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform float uTime;
uniform float uFade;
uniform vec3 uColorA;
uniform vec3 uColorB;
${NOISE}
void main() {
  vec2 p = vUv - 0.5;
  float x = vUv.x;
  float y = vUv.y - 0.5;
  float curve = -0.28 * sin(x * 3.14159) + 0.28;
  float d = abs(y - curve);
  float thick = 0.045 * sin(x * 3.14159 + 0.15) + 0.012;
  float arc = smoothstep(thick + 0.05, 0.0, d) * smoothstep(0.0, 0.14, x) * smoothstep(1.0, 0.86, x);
  float core = smoothstep(thick * 0.5, 0.0, d) * smoothstep(0.04, 0.22, x) * smoothstep(0.96, 0.78, x);
  float n = fbm(vec2(x * 10.0 - uTime * 8.0, vUv.y * 8.0));
  vec3 col = mix(uColorA, uColorB, n) * arc * 1.6 + vec3(1.0) * core * 1.6;
  gl_FragColor = vec4(col * uFade, clamp((arc + core) * uFade, 0.0, 1.0));
}
`;

export const DOMAIN_TITLE_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform float uTime;
uniform float uFade;
uniform vec3 uColorA;
uniform vec3 uColorB;
${NOISE}
void main() {
  vec2 p = vUv - 0.5;
  float n = fbm(vec2(p.x * 4.0 + uTime * 0.6, p.y * 4.0 - uTime * 0.3));
  float streak = pow(0.5 + 0.5 * sin((p.x * uTime * 2.0 + p.y * 3.0) * 40.0), 6.0) * 0.25;
  float bar = smoothstep(0.5, 0.42, abs(vUv.y - 0.5 + 0.0)) * 0.0;
  vec3 col = mix(uColorA, uColorB, n) * (0.5 + n) + vec3(1.0) * streak;
  float alpha = (0.35 + 0.2 * n + streak) * uFade;
  gl_FragColor = vec4(col, alpha);
}
`;
