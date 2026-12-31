import { describe, expect, it } from 'vitest';
import {
  DEFAULT_GESTURE_TIMING,
  GestureController,
  buildHandFrame,
  classifyHand,
  isFingerCross,
  isOpenHand,
  isSealHand,
  isTwoPalms,
  matchGestureSpec,
  zoneMatches,
} from '../src/engine/gestures';
import { ability, gesture } from '../src/characters/helpers';
import type { AbilityDef, FaceFrame, HandFrame, PoseFrame, TrackingFrame } from '../src/engine/types';
import { syntheticHandLandmarks, translateLandmarks } from './synthetic-hand';

const EMPTY_FACE = { present: false } as FaceFrame;
const EMPTY_POSE = { present: false } as PoseFrame;

function frameWithHands(hands: HandFrame[]): Pick<TrackingFrame, 'hands' | 'face' | 'pose'> {
  return { hands, face: EMPTY_FACE, pose: EMPTY_POSE };
}

function hand(sign: HandFrame['sign'], flags: Partial<Pick<HandFrame, 'raised' | 'nearFace' | 'center' | 'fingers' | 'wrist'>> = {}): HandFrame {
  const wrist = flags.wrist ?? { x: 0.5, y: 0.6, z: 0 };
  return {
    landmarks: [],
    world: [],
    label: 'Right',
    sign,
    wrist,
    palm: { x: wrist.x, y: wrist.y - 0.1, z: 0 },
    indexTip: wrist,
    thumbTip: wrist,
    fingers: flags.fingers ?? [true, true, false, false, false],
    dir: { x: 0, y: -1 },
    raised: flags.raised ?? true,
    nearFace: flags.nearFace ?? false,
    center: flags.center ?? true,
  };
}

function makeAbilities(): { a: AbilityDef; b: AbilityDef; c: AbilityDef } {
  const a = ability({
    id: 'a',
    name: 'Alpha',
    gesture: gesture('peace'),
    description: 'non-hold',
    effect: 'blast',
    hold: false,
    durationMs: 1000,
    cooldownMs: 500,
    sound: { f: 200, to: 800, wave: 'sine' },
  });
  const b = ability({
    id: 'b',
    name: 'Beta',
    gesture: gesture('open_palm'),
    description: 'hold',
    effect: 'beam',
    hold: true,
    chargeMs: 600,
    durationMs: 1200,
    cooldownMs: 800,
    sound: { f: 120, to: 520, wave: 'sawtooth' },
  });
  const c = ability({
    id: 'c',
    name: 'Gamma',
    gesture: gesture('point', 'raised'),
    description: 'non-hold typed',
    effect: 'lightning',
    hold: false,
    durationMs: 2000,
    cooldownMs: 1000,
    sound: { f: 300, to: 900, wave: 'square' },
  });
  return { a, b, c };
}

describe('classifyHand — synthetic 21-point MediaPipe hands', () => {
  it('returns none for missing or too-short landmark arrays', () => {
    expect(classifyHand([]).sign).toBe('none');
    expect(classifyHand(new Array(20).fill({ x: 0, y: 0, z: 0 })).sign).toBe('none');
    expect(classifyHand([]).extendedCount).toBe(0);
    expect(classifyHand([]).fingers).toEqual([false, false, false, false, false]);
  });

  it('classifies an open palm (4 fingers extended)', () => {
    const c = classifyHand(syntheticHandLandmarks({ index: true, middle: true, ring: true, pinky: true, thumb: true }));
    expect(c.sign).toBe('open_palm');
    expect(c.extendedCount).toBe(4);
    expect(c.fingers).toEqual([true, true, true, true, true]);
  });

  it('classifies a closed fist (no fingers, tucked thumb)', () => {
    const c = classifyHand(syntheticHandLandmarks({}));
    expect(c.sign).toBe('fist');
    expect(c.extendedCount).toBe(0);
    expect(c.fingers).toEqual([false, false, false, false, false]);
  });

  it('classifies thumbs up (fist with thumb far out from the palm)', () => {
    const c = classifyHand(syntheticHandLandmarks({ thumb: true }));
    expect(c.sign).toBe('thumb_up');
    expect(c.extendedCount).toBe(0);
    expect(c.fingers[4]).toBe(true);
  });

  it('classifies the two-finger peace sign', () => {
    const c = classifyHand(syntheticHandLandmarks({ index: true, middle: true, thumb: true }));
    expect(c.sign).toBe('peace');
    expect(c.fingers).toEqual([true, true, false, false, true]);
  });

  it('classifies the pointing finger', () => {
    const c = classifyHand(syntheticHandLandmarks({ index: true, thumb: true }));
    expect(c.sign).toBe('point');
    expect(c.fingers).toEqual([true, false, false, false, true]);
  });

  it('classifies the rock / horn sign (index + pinky)', () => {
    const c = classifyHand(syntheticHandLandmarks({ index: true, pinky: true, thumb: true }));
    expect(c.sign).toBe('rock');
    expect(c.fingers).toEqual([true, false, false, true, true]);
  });

  it('classifies the three-finger sign', () => {
    const c = classifyHand(syntheticHandLandmarks({ index: true, middle: true, ring: true, thumb: true }));
    expect(c.sign).toBe('three');
    expect(c.fingers).toEqual([true, true, true, false, true]);
  });

  it('classifies the shaka / hang-loose sign (pinky + thumb)', () => {
    const c = classifyHand(syntheticHandLandmarks({ pinky: true, thumb: true }));
    expect(c.sign).toBe('shaka');
    expect(c.extendedCount).toBe(1);
    expect(c.fingers).toEqual([false, false, false, true, true]);
  });

  it('classifies the pinch / OK sign when thumb and index tips touch and 3 other fingers are up', () => {
    // OK sign: thumb tip meets index tip, middle + ring + pinky extended.
    const c = classifyHand(syntheticHandLandmarks({ index: true, middle: true, ring: true, pinky: true, thumb: 'pinch' }));
    expect(c.sign).toBe('pinch');
    expect(c.extendedCount).toBe(4);
    // A near-miss with only one other finger up is NOT a pinch (falls through to the extended-finger rules).
    const notPinch = classifyHand(syntheticHandLandmarks({ index: true, middle: true, thumb: 'pinch' }));
    expect(notPinch.sign).not.toBe('pinch');
  });

  it('returns none for an unmapped one-finger (middle) pose', () => {
    const c = classifyHand(syntheticHandLandmarks({ middle: true, thumb: false }));
    expect(c.sign).toBe('none');
    expect(c.extendedCount).toBe(1);
  });

  it('is translation and scale invariant', () => {
    const base = syntheticHandLandmarks({ index: true, middle: true, thumb: true });
    const moved = translateLandmarks(base, 0.2, -0.3).map((p) => ({ x: 0.5 + (p.x - 0.5) * 0.6, y: 0.5 + (p.y - 0.5) * 0.6, z: 0 }));
    expect(classifyHand(base).sign).toBe('peace');
    expect(classifyHand(moved).sign).toBe('peace');
  });
});

describe('buildHandFrame — spatial zones from pose / face context', () => {
  it('marks a low, centred hand as centre-only (not raised, not near face)', () => {
    const pts = syntheticHandLandmarks({ index: true, middle: true, thumb: true });
    const h = buildHandFrame(pts, pts, 'Right', EMPTY_FACE, EMPTY_POSE);
    expect(h.sign).toBe('peace');
    expect(h.raised).toBe(false);
    expect(h.nearFace).toBe(false);
    expect(h.center).toBe(true);
    expect(h.label).toBe('Right');
    expect(h.wrist).toEqual({ x: 0.5, y: 0.9, z: 0 });
  });

  it('marks a raised hand as raised, near face and centre', () => {
    const pts = translateLandmarks(syntheticHandLandmarks({ index: true, middle: true, thumb: true }), 0, -0.38);
    const h = buildHandFrame(pts, pts, 'Left', EMPTY_FACE, EMPTY_POSE);
    expect(h.wrist.y).toBeCloseTo(0.52, 5);
    expect(h.raised).toBe(true);
    expect(h.nearFace).toBe(true);
    expect(h.center).toBe(true);
  });

  it('uses pose shoulders for raised/centre and face bbox for nearFace', () => {
    const pts = syntheticHandLandmarks({ index: true, thumb: true });
    const pose: PoseFrame = {
      ...EMPTY_POSE,
      present: true,
      leftShoulder: { x: 0.34, y: 0.5, z: 0 },
      rightShoulder: { x: 0.66, y: 0.5, z: 0 },
      chest: { x: 0.5, y: 0.65, z: 0 },
    } as PoseFrame;
    const face = {
      present: true,
      center: { x: 0.5, y: 0.24, z: 0 },
      bbox: { minX: 0.4, minY: 0.12, maxX: 0.6, maxY: 0.36, width: 0.2, height: 0.24 },
    } as FaceFrame;
    // Wrist at y=0.9 is below the default shoulder line (0.62) but for this tall-shouldered pose it is not raised.
    const low = buildHandFrame(pts, pts, 'Right', face, pose);
    expect(low.raised).toBe(false);
    expect(low.nearFace).toBe(false);
    expect(low.center).toBe(true);
    // Shift the wrist far right of the chest → no longer centred.
    const offCentre = buildHandFrame(translateLandmarks(pts, 0.35, 0), pts, 'Right', EMPTY_FACE, pose);
    expect(offCentre.center).toBe(false);
    // Raised beside the face bbox → raised + nearFace true via face distance, but off-centre (|dx| = 0.35).
    const near = buildHandFrame(translateLandmarks(pts, 0.35, -0.42), pts, 'Left', face, pose);
    expect(near.wrist.x).toBeCloseTo(0.85, 6);
    expect(near.wrist.y).toBeCloseTo(0.48, 6);
    expect(near.raised).toBe(true);
    expect(near.nearFace).toBe(true);
    expect(near.center).toBe(false);
  });

  it('survives empty landmarks without throwing', () => {
    const h = buildHandFrame([], [], 'Unknown', EMPTY_FACE, EMPTY_POSE);
    expect(h.sign).toBe('none');
    expect(h.wrist).toEqual({ x: 0, y: 0, z: 0 });
    expect(h.label).toBe('Unknown');
  });
});

describe('matchGestureSpec — signs, zones and two-hand combos', () => {
  it('matches a single-hand sign in the requested zone', () => {
    const spec = gesture('peace', 'near_face');
    expect(matchGestureSpec(spec, frameWithHands([hand('peace', { nearFace: true })]))).toEqual({ matched: true, handIndex: 0 });
    expect(matchGestureSpec(spec, frameWithHands([hand('peace', { nearFace: false })]))).toEqual({ matched: false, handIndex: 0 });
    expect(matchGestureSpec(spec, frameWithHands([hand('fist', { nearFace: true })]))).toEqual({ matched: false, handIndex: -1 });
  });

  it('prefers the hand that matches in the right zone among several hands', () => {
    const spec = gesture('open_palm', 'raised');
    const frame = frameWithHands([hand('open_palm', { raised: false }), hand('open_palm', { raised: true })]);
    expect(matchGestureSpec(spec, frame)).toEqual({ matched: true, handIndex: 1 });
  });

  it('never matches sign gestures without hands; "automatic" matches any tracked hand', () => {
    expect(matchGestureSpec(gesture('fist'), frameWithHands([]))).toEqual({ matched: false, handIndex: -1 });
    expect(matchGestureSpec(gesture('two_palms'), frameWithHands([]))).toEqual({ matched: false, handIndex: -1 });
    expect(matchGestureSpec(gesture('automatic'), frameWithHands([]))).toEqual({ matched: false, handIndex: -1 });
    expect(matchGestureSpec(gesture('automatic'), frameWithHands([hand('fist')]))).toEqual({ matched: true, handIndex: 0 });
  });

  it('matches finger_cross only with two seal hands close together', () => {
    const seal = [true, true, false, false, true];
    const near = [
      hand('peace', { fingers: [true, true, false, false, false], wrist: { x: 0.5, y: 0.5, z: 0 } }),
      hand('peace', { fingers: [true, true, false, false, false], wrist: { x: 0.7, y: 0.52, z: 0 } }),
    ];
    const far = [
      hand('peace', { fingers: [true, true, false, false, false], wrist: { x: 0.2, y: 0.5, z: 0 } }),
      hand('peace', { fingers: [true, true, false, false, false], wrist: { x: 0.8, y: 0.5, z: 0 } }),
    ];
    const pinch = [
      hand('pinch', { fingers: seal as HandFrame['fingers'], wrist: { x: 0.5, y: 0.5, z: 0 } }),
      hand('pinch', { fingers: seal as HandFrame['fingers'], wrist: { x: 0.56, y: 0.5, z: 0 } }),
    ];
    expect(isSealHand(near[0])).toBe(true);
    expect(isSealHand(pinch[0])).toBe(false);
    expect(isFingerCross(near)).toBe(true);
    expect(isFingerCross(far)).toBe(false);
    expect(isFingerCross(pinch)).toBe(false);
    expect(isFingerCross([near[0]])).toBe(false);
    expect(matchGestureSpec(gesture('finger_cross'), frameWithHands(near))).toEqual({ matched: true, handIndex: 0 });
    expect(matchGestureSpec(gesture('finger_cross'), frameWithHands(far))).toEqual({ matched: false, handIndex: -1 });
  });

  it('matches two_palms only with two open raised hands', () => {
    const open = [true, true, true, true, false];
    const both = [hand('open_palm', { fingers: open as HandFrame['fingers'], raised: true }), hand('open_palm', { fingers: open as HandFrame['fingers'], raised: true })];
    const oneRaised = [both[0], hand('open_palm', { fingers: open as HandFrame['fingers'], raised: false })];
    const oneClosed = [both[0], hand('fist', { fingers: [true, true, true, false, false], raised: true })];
    expect(isOpenHand(both[0])).toBe(true);
    expect(isTwoPalms(both)).toBe(true);
    expect(isTwoPalms(oneRaised)).toBe(false);
    expect(isTwoPalms(oneClosed)).toBe(false);
    expect(matchGestureSpec(gesture('two_palms'), frameWithHands(both))).toEqual({ matched: true, handIndex: 0 });
    expect(matchGestureSpec(gesture('two_palms'), frameWithHands(oneRaised))).toEqual({ matched: false, handIndex: -1 });
  });

  it('zoneMatches respects any / raised / near_face / center', () => {
    const h = hand('fist', { raised: false, nearFace: true, center: false });
    expect(zoneMatches(h, 'any')).toBe(true);
    expect(zoneMatches(h, 'raised')).toBe(false);
    expect(zoneMatches(h, 'near_face')).toBe(true);
    expect(zoneMatches(h, 'center')).toBe(false);
    expect(zoneMatches(h)).toBe(true);
  });
});

describe('GestureController — gesture → ability state machine', () => {
  const peaceFrame = frameWithHands([hand('peace')]);
  const openFrame = frameWithHands([hand('open_palm')]);
  const pointRaisedFrame = frameWithHands([hand('point', { raised: true })]);
  const nothing = frameWithHands([]);

  function setup(timing = {}) {
    const { a, b, c } = makeAbilities();
    const ctl = new GestureController(timing);
    ctl.setAbilities([a, b, c]);
    return { ctl, a, b, c };
  }

  it('exposes sensible default timing', () => {
    expect(DEFAULT_GESTURE_TIMING.triggerMs).toBeGreaterThan(0);
    expect(DEFAULT_GESTURE_TIMING.maxHoldMs).toBeGreaterThan(DEFAULT_GESTURE_TIMING.chargeStartMs);
    expect(DEFAULT_GESTURE_TIMING.minReleasePower).toBeGreaterThan(0);
    expect(DEFAULT_GESTURE_TIMING.minReleasePower).toBeLessThanOrEqual(1);
  });

  it('non-hold: requires the gesture held for triggerMs, then fires once until released', () => {
    const { ctl } = setup();
    expect(ctl.update(peaceFrame, 1000)).toEqual([]);
    expect(ctl.update(peaceFrame, 1100)).toEqual([]);
    const cast = ctl.update(peaceFrame, 1150);
    expect(cast).toEqual([{ abilityIndex: 0, phase: 'cast', handIndex: 0, power: 1, now: 1150 }]);
    // Still holding after the cast → no repeated casts for as long as the hand stays up.
    expect(ctl.update(peaceFrame, 1300)).toEqual([]);
    expect(ctl.update(peaceFrame, 5000)).toEqual([]);
    // Release re-arms the ability: a fresh hold after cooldown (1150 + 500 + 1000 = 2650) fires again.
    expect(ctl.update(nothing, 5100)).toEqual([]);
    expect(ctl.update(peaceFrame, 6000)).toEqual([]);
    const again = ctl.update(peaceFrame, 6150);
    expect(again).toHaveLength(1);
    expect(again[0]).toMatchObject({ abilityIndex: 0, phase: 'cast', now: 6150 });
  });

  it('non-hold: ignores a new cast during cooldown, then fires when cooldown elapsed', () => {
    const { ctl } = setup();
    expect(ctl.update(peaceFrame, 0)).toEqual([]);
    const first = ctl.update(peaceFrame, 150);
    expect(first.map((e) => e.phase)).toEqual(['cast']);
    const cooldownUntil = 150 + 500 + 1000;
    expect(cooldownUntil).toBe(1650);
    ctl.update(nothing, 200);
    // Press again during cooldown: no cast even after holding 150ms+.
    expect(ctl.update(peaceFrame, 1000)).toEqual([]);
    expect(ctl.update(peaceFrame, 1200)).toEqual([]);
    expect(ctl.update(peaceFrame, 1649)).toEqual([]);
    // Holding through the cooldown boundary fires as soon as now >= cooldownUntil.
    const second = ctl.update(peaceFrame, 1650);
    expect(second).toHaveLength(1);
    expect(second[0]).toMatchObject({ abilityIndex: 0, phase: 'cast', power: 1, now: 1650 });
    expect(ctl.update(peaceFrame, 1700)).toEqual([]);
  });

  it('hold-to-cast: charges after chargeStartMs, releases on drop with power from hold time', () => {
    const { ctl } = setup();
    expect(ctl.update(openFrame, 0)).toEqual([]);
    expect(ctl.update(openFrame, 100)).toEqual([]); // chargeStartMs = 110
    expect(ctl.update(openFrame, 110)).toEqual([{ abilityIndex: 1, phase: 'charge', handIndex: 0, power: 0, now: 110 }]);
    expect(ctl.update(openFrame, 400)).toEqual([]); // charging silently
    expect(ctl.snapshot(400)[1]).toMatchObject({ matched: true, heldMs: 400, charging: true });
    // Drop the gesture at t=410 → held 410ms of a 600ms charge → power 410/600.
    const rel = ctl.update(nothing, 410);
    expect(rel).toHaveLength(1);
    expect(rel[0].abilityIndex).toBe(1);
    expect(rel[0].phase).toBe('release');
    expect(rel[0].power).toBeCloseTo(410 / 600, 5);
    expect(ctl.snapshot(410)[1]).toMatchObject({ matched: false, charging: false });
  });

  it('hold-to-cast: quick tap before chargeStartMs emits nothing', () => {
    const { ctl } = setup();
    ctl.update(openFrame, 0);
    expect(ctl.update(nothing, 80)).toEqual([]);
    expect(ctl.snapshot(80)[1].cooldownMs).toBe(0);
  });

  it('hold-to-cast: clamps quick-release power to minReleasePower and long holds to 1.35', () => {
    const { ctl } = setup();
    ctl.update(openFrame, 0);
    ctl.update(openFrame, 120); // charge starts
    // Drop just after charging starts: 130/600 < 0.35 → clamped up to 0.35.
    const quick = ctl.update(nothing, 130);
    expect(quick[0].power).toBeCloseTo(DEFAULT_GESTURE_TIMING.minReleasePower, 5);

    // Reset, then hold until maxHoldMs → automatic release at 1.35 power, only once.
    ctl.reset();
    ctl.update(openFrame, 1000);
    expect(ctl.update(openFrame, 1110).map((e) => e.phase)).toEqual(['charge']); // 110 ms after the match starts
    const events = ctl.update(openFrame, 1000 + DEFAULT_GESTURE_TIMING.maxHoldMs);
    expect(events).toHaveLength(1);
    expect(events[0].phase).toBe('release');
    expect(events[0].power).toBeCloseTo(1.35, 5);
    // Still held afterwards → nothing more.
    expect(ctl.update(openFrame, 1000 + DEFAULT_GESTURE_TIMING.maxHoldMs + 500)).toEqual([]);
    // Releasing and re-pressing during the release cooldown does not charge or fire.
    expect(ctl.update(nothing, 4600)).toEqual([]);
    expect(ctl.update(openFrame, 4700)).toEqual([]);
    expect(ctl.update(nothing, 4800)).toEqual([]);
  });

  it('hold-to-cast: a release during cooldown after a dropped-but-unreleased match does not fire', () => {
    const { ctl } = setup();
    ctl.update(openFrame, 0);
    expect(ctl.update(openFrame, 120).map((e) => e.phase)).toEqual(['charge']);
    // Simulate external cooldown arriving (e.g. manual cast) — next press must wait for it.
    ctl.reset();
    ctl.setCooldown(1, 5000);
    expect(ctl.update(openFrame, 4000)).toEqual([]);
    expect(ctl.update(openFrame, 4200)).toEqual([]);
    expect(ctl.update(openFrame, 4999)).toEqual([]);
    // Still holding the pose when cooldown ends → charging starts immediately at t=5000…
    expect(ctl.update(openFrame, 5000).map((e) => e.phase)).toEqual(['charge']);
    // …and power is derived from the full hold duration since the match began at t=4000:
    // min(1.35, (5200 − 4000) / 600) = 1.35.
    const rel = ctl.update(nothing, 5200);
    expect(rel).toHaveLength(1);
    expect(rel[0].phase).toBe('release');
    expect(rel[0].power).toBeCloseTo(1.35, 5);
  });

  it('routes each ability by its own gesture spec and zone', () => {
    const { ctl } = setup();
    // Index 2 = point, raised. Low point hand must not match.
    expect(ctl.update(pointRaisedFrame, 0)).toEqual([]);
    const cast = ctl.update(pointRaisedFrame, 160);
    expect(cast).toHaveLength(1);
    expect(cast[0].abilityIndex).toBe(2);
    expect(cast[0].phase).toBe('cast');
    const lowPoint = frameWithHands([hand('point', { raised: false })]);
    ctl.update(nothing, 200);
    expect(ctl.update(lowPoint, 300)).toEqual([]);
    expect(ctl.update(lowPoint, 600)).toEqual([]);
    // snapshot reports per-ability cooldown remaining.
    const snap = ctl.snapshot(660);
    expect(snap[2].cooldownMs).toBe(160 + 1000 + 2000 - 660);
    expect(snap[0].cooldownMs).toBe(0);
  });

  it('matches via real classified landmarks through the whole pipeline', () => {
    const { ctl } = setup();
    const lm = syntheticHandLandmarks({ index: true, middle: true, thumb: true });
    const pts = translateLandmarks(lm, 0, -0.38);
    const h = buildHandFrame(pts, pts, 'Right', EMPTY_FACE, EMPTY_POSE);
    expect(h.sign).toBe('peace');
    expect(h.nearFace).toBe(true);
    // Alpha is plain "peace" (any zone) → fires after triggerMs using frames built from landmarks.
    const frame = frameWithHands([h]);
    expect(ctl.update(frame, 0)).toEqual([]);
    expect(ctl.update(frame, 150).map((e) => `${e.abilityIndex}:${e.phase}`)).toEqual(['0:cast']);
  });

  it('reset clears matches and cooldowns; setCooldown never shortens an existing cooldown', () => {
    const { ctl } = setup();
    ctl.update(peaceFrame, 0);
    expect(ctl.update(peaceFrame, 150)).toHaveLength(1);
    ctl.setCooldown(0, 1000); // shorter than current (1650) → ignored
    expect(ctl.snapshot(200)[0].cooldownMs).toBe(1650 - 200);
    ctl.setCooldown(0, 9000);
    expect(ctl.snapshot(200)[0].cooldownMs).toBe(9000 - 200);
    ctl.reset();
    expect(ctl.snapshot(200)[0]).toEqual({ matched: false, heldMs: 0, charging: false, cooldownMs: 0 });
    // After reset the ability fires again immediately.
    ctl.update(peaceFrame, 10000);
    expect(ctl.update(peaceFrame, 10150)).toHaveLength(1);
  });
});
