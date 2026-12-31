import { describe, expect, it } from 'vitest';
import { brighten, hexToRgb, jaggedLine, mixRgb, rgbCss } from '../src/engine/fx-utils';

const close = (a: number, b: number, digits = 5) => expect(a).toBeCloseTo(b, digits);

describe('colour helpers', () => {
  it('hexToRgb parses 6-digit, 3-digit and malformed input', () => {
    expect(hexToRgb('#ff0000')).toEqual([1, 0, 0]);
    expect(hexToRgb('#00ff00')).toEqual([0, 1, 0]);
    expect(hexToRgb('0000ff')).toEqual([0, 0, 1]);
    const short = hexToRgb('#f0a'); // expands to #ff00aa
    close(short[0], 1);
    close(short[1], 0);
    close(short[2], 0xaa / 255);
    expect(hexToRgb('')).toEqual([1, 1, 1]);
    expect(hexToRgb('nothex')).toEqual([1, 1, 1]);
    const mid = hexToRgb('#804020');
    close(mid[0], 128 / 255);
    close(mid[1], 64 / 255);
    close(mid[2], 32 / 255);
  });

  it('rgbCss rounds channels to 0-255 and applies alpha', () => {
    expect(rgbCss([1, 0, 0])).toBe('rgba(255,0,0,1)');
    expect(rgbCss([0.5, 0.25, 0], 0.4)).toBe('rgba(128,64,0,0.4)');
  });

  it('mixRgb interpolates linearly and clamps nothing at endpoints', () => {
    expect(mixRgb([0, 0, 0], [1, 0.5, 0.25], 0)).toEqual([0, 0, 0]);
    expect(mixRgb([0, 0, 0], [1, 0.5, 0.25], 1)).toEqual([1, 0.5, 0.25]);
    expect(mixRgb([1, 0, 0], [0, 0, 1], 0.5)).toEqual([0.5, 0, 0.5]);
  });

  it('brighten adds a constant and clamps at 1', () => {
    expect(brighten([0.1, 0.5, 0.95], 0.1)).toEqual([0.2, 0.6, 1]);
    expect(brighten([0, 0, 0], 0.25)).toEqual([0.25, 0.25, 0.25]);
  });
});

describe('jaggedLine', () => {
  it('keeps endpoints fixed and returns segments + 1 points', () => {
    for (let trial = 0; trial < 20; trial++) {
      const pts = jaggedLine(10, 20, 110, 20, 12, 8, trial);
      expect(pts).toHaveLength(13);
      expect(pts[0]).toEqual([10, 20]);
      expect(pts[12]).toEqual([110, 20]);
    }
  });

  it('displaces interior points perpendicular to the line by at most 1.2 × jitter', () => {
    // Horizontal line → perpendicular displacement only in y. The displacement is
    // (sin(t·3π + wave)·0.55 + (rand−0.5)·1.3) × jitter × envelope, so |offset| ≤ 1.2 × jitter.
    const pts = jaggedLine(0, 0, 100, 0, 10, 6, 0);
    const ys = pts.slice(1, -1).map(([, y]) => Math.abs(y));
    expect(Math.max(...ys)).toBeGreaterThan(0.05);
    expect(Math.max(...ys)).toBeLessThanOrEqual(6 * 1.2 + 1e-9);
    for (let i = 1; i < pts.length; i++) {
      expect(pts[i][0]).toBeGreaterThan(pts[i - 1][0]); // monotonic along x
    }
    // Vertical line → displacement only in x.
    const vert = jaggedLine(50, 0, 50, 100, 10, 6, 1);
    for (const [x, y] of vert) {
      expect(Math.abs(x - 50)).toBeLessThanOrEqual(6 * 1.2 + 1e-9);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(100);
    }
  });

  it('zero jitter yields a straight line', () => {
    const pts = jaggedLine(0, 0, 100, 100, 4, 0);
    for (let i = 0; i <= 4; i++) {
      expect(pts[i][0]).toBeCloseTo(i * 25, 6);
      expect(pts[i][1]).toBeCloseTo(i * 25, 6);
    }
  });
});
