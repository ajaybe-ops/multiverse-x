import {
  FaceLandmarker,
  FilesetResolver,
  HandLandmarker,
  ImageSegmenter,
  PoseLandmarker,
  type FaceLandmarkerResult,
  type HandLandmarkerResult,
  type PoseLandmarkerResult,
  type ImageSegmenterResult,
} from '@mediapipe/tasks-vision';
import type {
  FaceFrame,
  HandFrame,
  PoseFrame,
  TrackerStatus,
  TrackingFrame,
  Vec3,
} from './types';
import { buildHandFrame } from './gestures';

export interface TrackerOptions {
  wasmPath?: string;
  modelPath?: string;
  preferGpu?: boolean;
  onStatus?: (status: TrackerStatus) => void;
}

export interface DetectOptions {
  face: boolean;
  hands: boolean;
  pose: boolean;
  segmentation: boolean;
}

type LoadState = TrackerStatus['face'];

const EMPTY_FACE: FaceFrame = {
  landmarks: [],
  blendshapes: {},
  center: { x: 0.5, y: 0.45, z: 0 },
  bbox: { minX: 0, minY: 0, maxX: 0, maxY: 0, width: 0, height: 0 },
  roll: 0,
  leftEye: { x: 0, y: 0, z: 0 },
  rightEye: { x: 0, y: 0, z: 0 },
  mouthOpen: 0,
  smile: 0,
  present: false,
};

const EMPTY_POSE: PoseFrame = {
  landmarks: [],
  leftShoulder: { x: 0.35, y: 0.62, z: 0 },
  rightShoulder: { x: 0.65, y: 0.62, z: 0 },
  leftHip: { x: 0.4, y: 0.9, z: 0 },
  rightHip: { x: 0.6, y: 0.9, z: 0 },
  chest: { x: 0.5, y: 0.7, z: 0 },
  shoulderWidth: 0.3,
  bodyHeight: 0.8,
  lean: 0,
  present: false,
};

function toVec3(p: { x: number; y: number; z?: number }): Vec3 {
  return { x: p.x, y: p.y, z: p.z ?? 0 };
}

function avg(a: Vec3, b: Vec3): Vec3 {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: ((a.z ?? 0) + (b.z ?? 0)) / 2 };
}

function dist2(a: Vec3, b: Vec3): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function makeFaceFrame(result: FaceLandmarkerResult | null): FaceFrame {
  const lm = result?.faceLandmarks?.[0];
  if (!lm || lm.length < 400) return { ...EMPTY_FACE };
  const landmarks = lm.map(toVec3);
  let minX = 1;
  let minY = 1;
  let maxX = 0;
  let maxY = 0;
  for (const p of landmarks) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  const bbox = { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY };
  const center: Vec3 = { x: (minX + maxX) / 2, y: (minY + maxY) / 2, z: landmarks[1]?.z ?? 0 };
  const leftEye = landmarks[33] ?? center;
  const rightEye = landmarks[263] ?? center;
  const roll = Math.atan2(rightEye.y - leftEye.y, rightEye.x - leftEye.x);

  const blendshapes: Record<string, number> = {};
  const categories = result?.faceBlendshapes?.[0]?.categories;
  if (categories) {
    for (const c of categories) {
      if (c.categoryName) blendshapes[c.categoryName] = c.score ?? 0;
    }
  }
  const mouthOpen = Math.min(1, (blendshapes.jawOpen ?? 0) * 1.15);
  const smile = Math.min(1, ((blendshapes.mouthSmileLeft ?? 0) + (blendshapes.mouthSmileRight ?? 0)) / 2);

  return {
    landmarks,
    blendshapes,
    center,
    bbox,
    roll,
    leftEye,
    rightEye,
    mouthOpen,
    smile,
    present: bbox.width > 0.02,
  };
}

export function makePoseFrame(result: PoseLandmarkerResult | null): PoseFrame {
  const lm = result?.landmarks?.[0];
  if (!lm || lm.length < 25) return { ...EMPTY_POSE, landmarks: [] };
  const landmarks = lm.map(toVec3);
  const leftShoulder = landmarks[11];
  const rightShoulder = landmarks[12];
  const leftHip = landmarks[23];
  const rightHip = landmarks[24];
  const visL = lm[11]?.visibility ?? 1;
  const visR = lm[12]?.visibility ?? 1;
  const present = visL > 0.25 && visR > 0.25;
  const shoulderWidth = Math.max(0.05, dist2(leftShoulder, rightShoulder));
  const chest = avg(leftShoulder, rightShoulder);
  const hipMid = avg(leftHip, rightHip);
  const bodyHeight = Math.max(shoulderWidth * 2.2, dist2(chest, hipMid) * 2.3);
  const lean = Math.atan2(rightShoulder.y - leftShoulder.y, rightShoulder.x - leftShoulder.x);
  return { landmarks, leftShoulder, rightShoulder, leftHip, rightHip, chest, shoulderWidth, bodyHeight, lean, present };
}

function makeHands(result: HandLandmarkerResult | null, face: FaceFrame, pose: PoseFrame): HandFrame[] {
  const hands: HandFrame[] = [];
  const list = result?.landmarks ?? [];
  for (let i = 0; i < list.length; i++) {
    const lm = list[i];
    if (!lm || lm.length < 21) continue;
    const world = result?.worldLandmarks?.[i]?.map(toVec3) ?? [];
    const labelRaw = result?.handednesses?.[i]?.[0]?.categoryName;
    const label = labelRaw === 'Left' || labelRaw === 'Right' ? labelRaw : 'Unknown';
    hands.push(buildHandFrame(lm.map(toVec3), world, label, face, pose));
  }
  // Prefer raised and confident hands first so ability matching stays stable.
  hands.sort((a, b) => Number(b.raised) - Number(a.raised));
  return hands;
}

/**
 * Local MediaPipe Tasks wrapper: face, hands, upper-body pose and selfie segmentation.
 * All models run on-device; no network calls are made after the static model files load.
 */
export class TrackingService {
  status: TrackerStatus = {
    face: 'idle',
    hands: 'idle',
    pose: 'idle',
    segmentation: 'idle',
    delegate: 'unknown',
    errors: [],
  };

  private face: FaceLandmarker | null = null;
  private hands: HandLandmarker | null = null;
  private pose: PoseLandmarker | null = null;
  private segmenter: ImageSegmenter | null = null;
  private initPromise: Promise<void> | null = null;
  private wasmPath: string;
  private modelPath: string;
  private preferGpu: boolean;
  private onStatus?: (status: TrackerStatus) => void;
  private lastTimestamp = 0;
  private lastMask: Float32Array | null = null;
  private lastMaskSize = 0;
  private emptyResult: TrackingFrame = {
    timestamp: 0,
    face: { ...EMPTY_FACE },
    hands: [],
    pose: { ...EMPTY_POSE },
    mask: null,
    maskSize: 0,
    maskUpdated: false,
    raw: { face: false, hands: 0, pose: false, segmentation: false },
  };
  private lastFrame: TrackingFrame = this.emptyResult;
  private closed = false;
  // Last known results per tracker, so staggered (heavy) detection passes never blank
  // out overlays for trackers that simply were not run on this pass.
  private cachedFace: FaceFrame = { ...EMPTY_FACE };
  private cachedPose: PoseFrame = { ...EMPTY_POSE };
  private cachedHands: HandFrame[] = [];
  private cachedRaw = { face: false, hands: 0, pose: false, segmentation: false };

  constructor(options: TrackerOptions = {}) {
    this.wasmPath = options.wasmPath ?? '/mediapipe/wasm';
    this.modelPath = options.modelPath ?? '/models';
    this.preferGpu = options.preferGpu ?? true;
    this.onStatus = options.onStatus;
  }

  private setState(key: 'face' | 'hands' | 'pose' | 'segmentation', state: LoadState): void {
    this.status = { ...this.status, [key]: state };
    this.onStatus?.(this.status);
  }

  private addError(message: string): void {
    this.status = { ...this.status, errors: [...this.status.errors.slice(-5), message] };
    this.onStatus?.(this.status);
  }

  init(): Promise<void> {
    if (this.initPromise) return this.initPromise;
    this.initPromise = this.loadAll();
    return this.initPromise;
  }

  private async loadAll(): Promise<void> {
    this.setState('face', 'loading');
    this.setState('hands', 'loading');
    this.setState('pose', 'loading');
    this.setState('segmentation', 'loading');

    let fileset;
    try {
      fileset = await FilesetResolver.forVisionTasks(this.wasmPath);
    } catch (err) {
      const msg = `MediaPipe fileset failed to load: ${String(err)}`;
      for (const key of ['face', 'hands', 'pose', 'segmentation'] as const) {
        this.status = { ...this.status, [key]: 'error' };
      }
      this.addError(msg);
      this.onStatus?.(this.status);
      return;
    }

    const delegate = this.preferGpu ? 'GPU' : 'CPU';
    const loadOne = async <T>(
      key: 'face' | 'hands' | 'pose' | 'segmentation',
      factories: Array<{ delegate: 'GPU' | 'CPU'; run: () => Promise<T> }>,
    ): Promise<T | null> => {
      for (const f of factories) {
        try {
          const task = await f.run();
          if (key !== 'segmentation') {
            this.status = { ...this.status, delegate: f.delegate === 'GPU' ? (this.status.delegate === 'CPU' ? 'unknown' : 'GPU') : this.status.delegate === 'GPU' ? 'GPU' : 'CPU' };
          } else if (this.status.delegate === 'unknown') {
            this.status = { ...this.status, delegate: f.delegate };
          }
          this.setState(key, 'ready');
          return task;
        } catch (err) {
          if (f.delegate === 'GPU') continue;
          this.addError(`${key}: ${String(err).split('\n')[0]}`);
        }
      }
      this.setState(key, 'error');
      return null;
    };

    const faceFactories = [
      {
        delegate: (this.preferGpu ? 'GPU' : 'CPU') as 'GPU' | 'CPU',
        run: () =>
          FaceLandmarker.createFromOptions(fileset, {
            baseOptions: { modelAssetPath: `${this.modelPath}/face_landmarker.task`, delegate },
            runningMode: 'VIDEO',
            numFaces: 1,
            outputFaceBlendshapes: true,
            outputFacialTransformationMatrixes: false,
            minFaceDetectionConfidence: 0.5,
            minFacePresenceConfidence: 0.5,
            minTrackingConfidence: 0.5,
          }),
      },
      {
        delegate: 'CPU' as const,
        run: () =>
          FaceLandmarker.createFromOptions(fileset, {
            baseOptions: { modelAssetPath: `${this.modelPath}/face_landmarker.task`, delegate: 'CPU' },
            runningMode: 'VIDEO',
            numFaces: 1,
            outputFaceBlendshapes: true,
            outputFacialTransformationMatrixes: false,
          }),
      },
    ];
    if (!this.preferGpu) faceFactories.reverse();

    const handFactories = [
      {
        delegate: (this.preferGpu ? 'GPU' : 'CPU') as 'GPU' | 'CPU',
        run: () =>
          HandLandmarker.createFromOptions(fileset, {
            baseOptions: { modelAssetPath: `${this.modelPath}/hand_landmarker.task`, delegate },
            runningMode: 'VIDEO',
            numHands: 2,
            minHandDetectionConfidence: 0.5,
            minHandPresenceConfidence: 0.5,
            minTrackingConfidence: 0.5,
          }),
      },
      {
        delegate: 'CPU' as const,
        run: () =>
          HandLandmarker.createFromOptions(fileset, {
            baseOptions: { modelAssetPath: `${this.modelPath}/hand_landmarker.task`, delegate: 'CPU' },
            runningMode: 'VIDEO',
            numHands: 2,
          }),
      },
    ];
    if (!this.preferGpu) handFactories.reverse();

    const poseFactories = [
      {
        delegate: (this.preferGpu ? 'GPU' : 'CPU') as 'GPU' | 'CPU',
        run: () =>
          PoseLandmarker.createFromOptions(fileset, {
            baseOptions: { modelAssetPath: `${this.modelPath}/pose_landmarker_lite.task`, delegate },
            runningMode: 'VIDEO',
            numPoses: 1,
            outputSegmentationMasks: false,
            minPoseDetectionConfidence: 0.5,
            minPosePresenceConfidence: 0.5,
            minTrackingConfidence: 0.5,
          }),
      },
      {
        delegate: 'CPU' as const,
        run: () =>
          PoseLandmarker.createFromOptions(fileset, {
            baseOptions: { modelAssetPath: `${this.modelPath}/pose_landmarker_lite.task`, delegate: 'CPU' },
            runningMode: 'VIDEO',
            numPoses: 1,
            outputSegmentationMasks: false,
          }),
      },
    ];
    if (!this.preferGpu) poseFactories.reverse();

    const segFactories = [
      {
        delegate: 'CPU' as const,
        run: () =>
          ImageSegmenter.createFromOptions(fileset, {
            baseOptions: { modelAssetPath: `${this.modelPath}/selfie_segmenter.tflite`, delegate: 'CPU' },
            runningMode: 'VIDEO',
            outputConfidenceMasks: true,
            outputCategoryMask: false,
          }),
      },
      {
        delegate: 'GPU' as const,
        run: () =>
          ImageSegmenter.createFromOptions(fileset, {
            baseOptions: { modelAssetPath: `${this.modelPath}/selfie_segmenter.tflite`, delegate: 'GPU' },
            runningMode: 'VIDEO',
            outputConfidenceMasks: true,
            outputCategoryMask: false,
          }),
      },
    ];

    const [face, hands, pose, seg] = await Promise.all([
      loadOne('face', faceFactories),
      loadOne('hands', handFactories),
      loadOne('pose', poseFactories),
      loadOne('segmentation', segFactories),
    ]);
    if (this.closed) {
      (face as { close?: () => void } | null)?.close?.();
      (hands as { close?: () => void } | null)?.close?.();
      (pose as { close?: () => void } | null)?.close?.();
      (seg as { close?: () => void } | null)?.close?.();
      return;
    }
    this.face = face as FaceLandmarker | null;
    this.hands = hands as HandLandmarker | null;
    this.pose = pose as PoseLandmarker | null;
    this.segmenter = seg as ImageSegmenter | null;
    this.onStatus?.(this.status);
  }

  get reports(): Record<'face' | 'hands' | 'pose' | 'segmentation', LoadState> {
    return {
      face: this.status.face,
      hands: this.status.hands,
      pose: this.status.pose,
      segmentation: this.status.segmentation,
    };
  }

  get isReady(): boolean {
    return Boolean(this.face || this.hands || this.pose || this.segmenter);
  }

  /**
   * Run the enabled trackers on the current source frame.
   * `source` must have a timestamp that increases monotonically.
   */
  detect(source: TexImageSource, timestampMs: number, opts: DetectOptions): TrackingFrame {
    const ts = Math.max(this.lastTimestamp + 1, Math.round(timestampMs));
    this.lastTimestamp = ts;

    let face: FaceFrame;
    if (opts.face && this.face) {
      let faceResult: FaceLandmarkerResult | null = null;
      try {
        faceResult = this.face.detectForVideo(source, ts);
      } catch (err) {
        // Timestamp / GPU hiccups should never kill the render loop.
        if (this.status.errors.length < 6) this.addError(`face detect: ${String(err).split('\n')[0]}`);
      }
      face = makeFaceFrame(faceResult);
      this.cachedFace = face;
      this.cachedRaw.face = Boolean(faceResult?.faceLandmarks?.length);
    } else {
      face = this.cachedFace;
    }

    let pose: PoseFrame;
    if (opts.pose && this.pose) {
      let poseResult: PoseLandmarkerResult | null = null;
      try {
        poseResult = this.pose.detectForVideo(source, ts);
      } catch (err) {
        if (this.status.errors.length < 6) this.addError(`pose detect: ${String(err).split('\n')[0]}`);
      }
      pose = makePoseFrame(poseResult);
      this.cachedPose = pose;
      this.cachedRaw.pose = Boolean(poseResult?.landmarks?.length);
    } else {
      pose = this.cachedPose;
    }

    let hands: HandFrame[];
    if (opts.hands && this.hands) {
      let handResult: HandLandmarkerResult | null = null;
      try {
        handResult = this.hands.detectForVideo(source, ts);
      } catch (err) {
        if (this.status.errors.length < 6) this.addError(`hands detect: ${String(err).split('\n')[0]}`);
      }
      hands = makeHands(handResult, face, pose);
      this.cachedHands = hands;
      this.cachedRaw.hands = hands.length;
    } else {
      hands = this.cachedHands;
    }

    let maskUpdated = false;
    let mask = this.lastMask;
    if (opts.segmentation && this.segmenter) {
      try {
        const result: ImageSegmenterResult = this.segmenter.segmentForVideo(source, ts);
        const masks = result.confidenceMasks;
        if (masks && masks.length) {
          const first = masks[0];
          const size = first.width * first.height;
          if (!this.lastMask || this.lastMask.length !== size) {
            this.lastMask = new Float32Array(size);
          }
          const dst = this.lastMask;
          if (masks.length === 1) {
            dst.set(first.getAsFloat32Array());
          } else {
            // Multi-class models: class 0 is background. Combine foreground classes.
            dst.fill(0);
            for (let m = 1; m < masks.length; m++) {
              const arr = masks[m].getAsFloat32Array();
              for (let k = 0; k < size; k++) dst[k] += arr[k];
            }
          }
          this.lastMaskSize = first.width;
          mask = dst;
          maskUpdated = true;
          this.cachedRaw.segmentation = true;
        }
        result.close?.();
      } catch (err) {
        if (this.status.errors.length < 6) this.addError(`segment detect: ${String(err).split('\n')[0]}`);
      }
    }

    this.lastFrame = {
      timestamp: ts,
      face,
      hands,
      pose,
      mask,
      maskSize: this.lastMaskSize,
      maskUpdated,
      raw: { ...this.cachedRaw },
    };
    return this.lastFrame;
  }

  getFrame(): TrackingFrame {
    return this.lastFrame;
  }

  close(): void {
    this.closed = true;
    this.face?.close();
    this.hands?.close();
    this.pose?.close();
    this.segmenter?.close();
    this.face = null;
    this.hands = null;
    this.pose = null;
    this.segmenter = null;
  }
}

export { EMPTY_FACE, EMPTY_POSE };
