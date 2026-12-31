/* Deterministic 21-point MediaPipe hand landmark generator for gesture unit tests.
 *
 * Layout (image-normalized coords, y grows downward):
 *   wrist at (0.5, 0.9), four fingers pointing up, thumb on the left (x < 0.5).
 * An extended finger is a straight chain from MCP → PIP → DIP → TIP; a folded finger curls
 * back toward the palm. The thumb is either extended out and up, tucked across the palm, or
 * placed so its tip touches the index tip (pinch).
 */
import type { Vec3 } from '../src/engine/types';

export interface SyntheticHandOpts {
  index?: boolean;
  middle?: boolean;
  ring?: boolean;
  pinky?: boolean;
  thumb?: boolean | 'pinch';
}

const BASE_X = [0.46, 0.5, 0.54, 0.58];
const WRIST: Vec3 = { x: 0.5, y: 0.9, z: 0 };
const MCP_Y = 0.64;
const PIP_Y = 0.55;
const DIP_Y = 0.49;
const TIP_Y = 0.44;
const FOLD = { pip: 0.68, dip: 0.72, tip: 0.76 };

export function syntheticHandLandmarks(opts: SyntheticHandOpts = {}): Vec3[] {
  const flags = [Boolean(opts.index), Boolean(opts.middle), Boolean(opts.ring), Boolean(opts.pinky)];
  const pts: Vec3[] = new Array(21);
  pts[0] = { ...WRIST };

  // Thumb chain: 1 CMC, 2 MCP, 3 IP, 4 TIP.
  pts[1] = { x: 0.45, y: 0.86, z: 0 };
  pts[2] = { x: 0.41, y: 0.8, z: 0 };
  if (opts.thumb === 'pinch') {
    pts[3] = { x: 0.44, y: 0.55, z: 0 };
    pts[4] = { x: 0.45, y: 0.47, z: 0 };
  } else if (opts.thumb) {
    pts[3] = { x: 0.33, y: 0.71, z: 0 };
    pts[4] = { x: 0.24, y: 0.62, z: 0 };
  } else {
    pts[3] = { x: 0.44, y: 0.78, z: 0 };
    pts[4] = { x: 0.47, y: 0.74, z: 0 };
  }

  for (let i = 0; i < 4; i++) {
    const x = BASE_X[i];
    const base = 5 + i * 4;
    const ext = flags[i];
    pts[base] = { x, y: MCP_Y, z: 0 };
    pts[base + 1] = { x, y: ext ? PIP_Y : FOLD.pip, z: 0 };
    pts[base + 2] = { x, y: ext ? DIP_Y : FOLD.dip, z: 0 };
    pts[base + 3] = { x, y: ext ? TIP_Y : FOLD.tip, z: 0 };
  }
  return pts;
}

/** Translate every landmark by (dx, dy) — classification is translation invariant, zones are not. */
export function translateLandmarks(pts: Vec3[], dx: number, dy: number): Vec3[] {
  return pts.map((p) => ({ x: p.x + dx, y: p.y + dy, z: p.z }));
}
