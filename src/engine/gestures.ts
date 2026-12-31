import type {
  AbilityDef,
  FaceFrame,
  GestureSpec,
  GestureZone,
  HandFrame,
  HandSign,
  PoseFrame,
  TrackingFrame,
  Vec3,
} from './types';

const FINGER_CHAINS: Array<[number, number, number]> = [
  [5, 6, 8], // index
  [9, 10, 12], // middle
  [13, 14, 16], // ring
  [17, 18, 20], // pinky
];

function dist(a: Vec3, b: Vec3): number {
  return Math.hypot(a.x - b.x, a.y - b.y, (a.z ?? 0) - (b.z ?? 0));
}

function dist2(a: Vec3, b: Vec3): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function centroid(points: Vec3[]): Vec3 {
  let x = 0;
  let y = 0;
  let z = 0;
  for (const p of points) {
    x += p.x;
    y += p.y;
    z += p.z ?? 0;
  }
  const n = Math.max(1, points.length);
  return { x: x / n, y: y / n, z: z / n };
}

export interface HandClassification {
  sign: HandSign | 'none';
  fingers: [boolean, boolean, boolean, boolean, boolean];
  palm: Vec3;
  palmSize: number;
  extendedCount: number;
}

/**
 * Classify a 21-point MediaPipe hand from orientation-tolerant ratios.
 * Works on raw landmarks; z is optional.
 */
export function classifyHand(landmarks: Vec3[]): HandClassification {
  const zero: Vec3 = { x: 0, y: 0, z: 0 };
  if (!landmarks || landmarks.length < 21) {
    return { sign: 'none', fingers: [false, false, false, false, false], palm: zero, palmSize: 0.1, extendedCount: 0 };
  }
  const wrist = landmarks[0];
  const palm = centroid([landmarks[0], landmarks[5], landmarks[9], landmarks[13], landmarks[17]]);
  const palmSize = Math.max(0.02, dist(wrist, landmarks[9]));

  const fingers: [boolean, boolean, boolean, boolean, boolean] = [false, false, false, false, false];
  let extendedCount = 0;
  let tipDistanceSum = 0;
  for (let i = 0; i < 4; i++) {
    const [mcp, pip, tip] = FINGER_CHAINS[i];
    const tipDist = dist(wrist, landmarks[tip]);
    const pipDist = dist(wrist, landmarks[pip]);
    const mcpDist = dist(wrist, landmarks[mcp]);
    // straightness: tip far beyond the PIP and MCP joints along the palm axis
    const M = landmarks[mcp];
    const P = landmarks[pip];
    const T = landmarks[tip];
    const mcpPip = Math.hypot(M.x - P.x, M.y - P.y, (M.z ?? 0) - (P.z ?? 0));
    const pipTip = Math.hypot(P.x - T.x, P.y - T.y, (P.z ?? 0) - (T.z ?? 0));
    const mcpTip = Math.hypot(M.x - T.x, M.y - T.y, (M.z ?? 0) - (T.z ?? 0));
    const straight = mcpTip / Math.max(0.001, mcpPip + pipTip);
    const ext = tipDist > pipDist * 1.08 && tipDist > mcpDist * 1.28 && straight > 0.8;
    fingers[i] = ext;
    if (ext) extendedCount++;
    tipDistanceSum += tipDist;
  }

  // Thumb: far from pinky MCP and far out from the wrist.
  const thumbTip = landmarks[4];
  const thumbIp = landmarks[3];
  const thumbMcp = landmarks[2];
  const pinkyMcp = landmarks[17];
  const thumbExt =
    dist(thumbTip, pinkyMcp) > dist(thumbIp, pinkyMcp) * 1.1 &&
    dist(thumbTip, wrist) > dist(thumbMcp, wrist) * 1.16;
  fingers[4] = thumbExt;

  const avgTipDist = tipDistanceSum / 4;
  const thumbIndexGap = dist(thumbTip, landmarks[8]);
  const otherExtended = Number(fingers[1]) + Number(fingers[2]) + Number(fingers[3]);

  let sign: HandSign | 'none' = 'none';
  if (thumbIndexGap < palmSize * 0.42 && otherExtended >= 2) {
    sign = 'pinch';
  } else if (extendedCount === 4) {
    sign = 'open_palm';
  } else if (fingers[0] && !fingers[1] && !fingers[2] && fingers[3]) {
    // Horn sign / rock on: index + pinky extended, middle + ring folded.
    sign = 'rock';
  } else if (fingers[0] && fingers[1] && fingers[2] && !fingers[3]) {
    sign = 'three';
  } else if (fingers[0] && fingers[1] && !fingers[2] && !fingers[3]) {
    sign = 'peace';
  } else if (fingers[0] && !fingers[1] && !fingers[2] && !fingers[3]) {
    sign = 'point';
  } else if (!fingers[0] && !fingers[1] && !fingers[2] && fingers[3]) {
    sign = thumbExt ? 'shaka' : 'none';
  } else if (extendedCount === 0) {
    const thumbOut = thumbExt && dist(thumbTip, palm) > palmSize * 0.95;
    if (thumbOut) {
      sign = 'thumb_up';
    } else if (thumbExt && avgTipDist > palmSize * 1.22) {
      sign = 'claw';
    } else if (!thumbExt && avgTipDist > palmSize * 1.3) {
      sign = 'claw';
    } else {
      sign = 'fist';
    }
  } else if (extendedCount === 1 && fingers[2] && thumbExt) {
    // middle finger + thumb: treat as claw-family, not mapped
    sign = 'none';
  } else if (extendedCount === 3 && !fingers[0]) {
    // middle, ring, pinky up (three in the other direction)
    sign = 'none';
  }

  return { sign, fingers, palm, palmSize, extendedCount };
}

export function zoneMatches(hand: HandFrame, zone: GestureZone = 'any', pose?: PoseFrame, face?: FaceFrame): boolean {
  switch (zone) {
    case 'any':
      return true;
    case 'raised':
      return hand.raised;
    case 'near_face':
      return hand.nearFace;
    case 'center':
      return hand.center;
    default:
      return true;
  }
}

export function isSealHand(hand: HandFrame): boolean {
  // Two-finger seal: index + middle extended, ring + pinky folded (thumb can hold ring/pinky).
  return hand.fingers[0] && hand.fingers[1] && !hand.fingers[2] && !hand.fingers[3] && hand.sign !== 'pinch';
}

export function isOpenHand(hand: HandFrame): boolean {
  return hand.fingers[0] && hand.fingers[1] && hand.fingers[2] && hand.fingers[3];
}

export function isFingerCross(hands: HandFrame[]): boolean {
  const seals = hands.filter(isSealHand);
  if (seals.length < 2) return false;
  for (let i = 0; i < seals.length; i++) {
    for (let j = i + 1; j < seals.length; j++) {
      const a = seals[i];
      const b = seals[j];
      const dx = a.wrist.x - b.wrist.x;
      const dy = (a.wrist.y - b.wrist.y) * 1.25;
      if (Math.hypot(dx, dy) < 0.44) return true;
    }
  }
  return false;
}

export function isTwoPalms(hands: HandFrame[]): boolean {
  const open = hands.filter((h) => isOpenHand(h) && h.raised);
  return open.length >= 2;
}

export interface GestureMatch {
  matched: boolean;
  handIndex: number;
}

/** Find whether any visible hand satisfies an ability gesture spec. */
export function matchGestureSpec(spec: GestureSpec, frame: Pick<TrackingFrame, 'hands' | 'face' | 'pose'>): GestureMatch {
  const { hands, face, pose } = frame;
  if (!hands.length) return { matched: false, handIndex: -1 };

  if (spec.sign === 'finger_cross') {
    return { matched: isFingerCross(hands), handIndex: isFingerCross(hands) ? 0 : -1 };
  }
  if (spec.sign === 'two_palms') {
    const m = isTwoPalms(hands);
    return { matched: m, handIndex: m ? 0 : -1 };
  }
  if (spec.sign === 'automatic') {
    return { matched: true, handIndex: 0 };
  }

  // Prefer a hand that matches in the requested zone; iterate left/right.
  let fallback = -1;
  for (let i = 0; i < hands.length; i++) {
    const hand = hands[i];
    if (hand.sign !== spec.sign) continue;
    if (zoneMatches(hand, spec.zone ?? 'any', pose, face)) {
      return { matched: true, handIndex: i };
    }
    if (fallback < 0) fallback = i;
  }
  return { matched: false, handIndex: fallback };
}

/** Build a HandFrame from raw landmarks + current pose/face context. */
export function buildHandFrame(
  landmarks: Vec3[],
  world: Vec3[],
  label: 'Left' | 'Right' | 'Unknown',
  face: FaceFrame,
  pose: PoseFrame,
): HandFrame {
  const cls = classifyHand(landmarks);
  const wrist = landmarks[0] ?? { x: 0, y: 0, z: 0 };
  const indexTip = landmarks[8] ?? wrist;
  const thumbTip = landmarks[4] ?? wrist;
  const middleMcp = landmarks[9] ?? wrist;
  const shoulderY = pose.present ? (pose.leftShoulder.y + pose.rightShoulder.y) / 2 : 0.62;
  const bodyCenterX = pose.present ? pose.chest.x : 0.5;

  const raised = wrist.y < shoulderY + 0.015 || wrist.y < 0.52;
  const nearFace = face.present
    ? dist2(wrist, face.center) < face.bbox.width * 2.2 || dist2(cls.palm, face.center) < face.bbox.width * 2.0
    : wrist.y < 0.6;
  const center =
    Math.abs(wrist.x - bodyCenterX) < 0.3 && wrist.y > 0.28 && wrist.y < 0.96;
  const dx = middleMcp.x - wrist.x;
  const dy = middleMcp.y - wrist.y;
  const len = Math.hypot(dx, dy) || 1;

  return {
    landmarks,
    world,
    label,
    sign: cls.sign,
    wrist,
    palm: cls.palm,
    indexTip,
    thumbTip,
    fingers: cls.fingers,
    dir: { x: dx / len, y: dy / len },
    raised,
    nearFace,
    center,
  };
}

export interface GestureTiming {
  /** How long a gesture must be held before a non-hold cast fires. */
  triggerMs: number;
  /** How long a hold-to-cast gesture must be held before charging starts. */
  chargeStartMs: number;
  /** Auto-release safety for hold-to-cast abilities. */
  maxHoldMs: number;
  /** Minimum power on a quick tap of a hold ability. */
  minReleasePower: number;
}

export const DEFAULT_GESTURE_TIMING: GestureTiming = {
  triggerMs: 150,
  chargeStartMs: 110,
  maxHoldMs: 3200,
  minReleasePower: 0.35,
};

export type GestureEventPhase = 'charge' | 'cast' | 'release';

export interface GestureEvent {
  abilityIndex: number;
  phase: GestureEventPhase;
  handIndex: number;
  power: number;
  now: number;
}

interface AbilityGestureState {
  matched: boolean;
  since: number;
  started: boolean;
  fired: boolean;
  handIndex: number;
  cooldownUntil: number;
}

/**
 * Pure gesture → ability state machine.
 * - Non-hold abilities fire once when held for triggerMs and require a release to re-arm.
 * - Hold-to-cast abilities emit `charge` after chargeStartMs and `release` when the gesture
 *   drops (or at maxHoldMs). Pipeline computes charge power from the hold duration.
 */
export class GestureController {
  private abilities: AbilityDef[] = [];
  private states: AbilityGestureState[] = [];
  private timing: GestureTiming;
  private lastFrame: Pick<TrackingFrame, 'hands' | 'face' | 'pose'> = {
    hands: [],
    face: { present: false } as FaceFrame,
    pose: { present: false } as PoseFrame,
  };

  constructor(timing: Partial<GestureTiming> = {}) {
    this.timing = { ...DEFAULT_GESTURE_TIMING, ...timing };
  }

  setAbilities(abilities: AbilityDef[]): void {
    this.abilities = abilities;
    this.states = abilities.map(() => ({
      matched: false,
      since: 0,
      started: false,
      fired: false,
      handIndex: -1,
      cooldownUntil: 0,
    }));
  }

  reset(): void {
    for (const s of this.states) {
      s.matched = false;
      s.since = 0;
      s.started = false;
      s.fired = false;
      s.handIndex = -1;
      s.cooldownUntil = 0;
    }
  }

  /** Notify the controller that an ability was cast manually / via cooldown bookkeeping. */
  setCooldown(abilityIndex: number, until: number): void {
    const s = this.states[abilityIndex];
    if (s) s.cooldownUntil = Math.max(s.cooldownUntil, until);
  }

  update(frame: Pick<TrackingFrame, 'hands' | 'face' | 'pose'>, now: number): GestureEvent[] {
    this.lastFrame = frame;
    const events: GestureEvent[] = [];
    for (let i = 0; i < this.abilities.length; i++) {
      const def = this.abilities[i];
      const st = this.states[i];
      if (!st) continue;
      const match = matchGestureSpec(def.gesture, frame);
      const matched = match.matched;
      const held = st.matched ? now - st.since : 0;

      if (matched) {
        if (!st.matched) {
          st.matched = true;
          st.since = now;
          st.started = false;
          st.fired = false;
          st.handIndex = match.handIndex;
        }
        const holdMs = now - st.since;
        if (st.fired) continue;
        if (def.holdToCast) {
          if (!st.started && holdMs >= this.timing.chargeStartMs && now >= st.cooldownUntil) {
            st.started = true;
            events.push({ abilityIndex: i, phase: 'charge', handIndex: st.handIndex, power: 0, now });
          }
          if (st.started && holdMs >= this.timing.maxHoldMs) {
            const chargeMs = Math.max(1, def.chargeMs ?? 600);
            const power = Math.min(1.35, holdMs / chargeMs);
            events.push({ abilityIndex: i, phase: 'release', handIndex: st.handIndex, power, now });
            st.fired = true;
            st.cooldownUntil = now + (def.cooldownMs ?? 1200) + def.durationMs;
          }
        } else if (holdMs >= this.timing.triggerMs && now >= st.cooldownUntil) {
          events.push({ abilityIndex: i, phase: 'cast', handIndex: st.handIndex, power: 1, now });
          st.fired = true;
          st.started = true;
          st.cooldownUntil = now + (def.cooldownMs ?? 1100) + def.durationMs;
        }
      } else if (st.matched) {
        if (def.holdToCast && st.started && !st.fired) {
          const chargeMs = Math.max(1, def.chargeMs ?? 600);
          const power = Math.min(1.35, Math.max(this.timing.minReleasePower, held / chargeMs));
          events.push({ abilityIndex: i, phase: 'release', handIndex: st.handIndex, power, now });
          st.cooldownUntil = now + (def.cooldownMs ?? 1500) + def.durationMs;
        }
        st.matched = false;
        st.since = 0;
        st.started = false;
        st.fired = false;
        st.handIndex = -1;
      }
    }
    return events;
  }

  /** Debug/UI helper: what is currently matched and how long. */
  snapshot(now: number): Array<{ matched: boolean; heldMs: number; charging: boolean; cooldownMs: number }> {
    return this.states.map((s) => ({
      matched: s.matched,
      heldMs: s.matched ? now - s.since : 0,
      charging: s.matched && s.started && !s.fired,
      cooldownMs: Math.max(0, s.cooldownUntil - now),
    }));
  }
}
