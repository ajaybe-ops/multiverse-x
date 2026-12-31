import fs from 'node:fs';
import path from 'node:path';
import https from 'node:https';

const root = process.cwd();
const models = {
  'face_landmarker.task': 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
  'hand_landmarker.task': 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
  'pose_landmarker_lite.task': 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
  'selfie_segmenter.tflite': 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite',
};
fs.mkdirSync(path.join(root, 'public/models'), { recursive: true });
fs.mkdirSync(path.join(root, 'public/mediapipe/wasm'), { recursive: true });
function download(url, dest) {
  return new Promise((resolve, reject) => {
    if (fs.existsSync(dest) && fs.statSync(dest).size > 1000) return resolve();
    const file = fs.createWriteStream(dest + '.part');
    https.get(url, res => {
      if (res.statusCode !== 200) { reject(new Error(`HTTP ${res.statusCode} for ${url}`)); return; }
      res.pipe(file);
      file.on('finish', () => file.close(() => { fs.renameSync(dest + '.part', dest); resolve(); }));
    }).on('error', reject);
  });
}
for (const [name, url] of Object.entries(models)) {
  const dest = path.join(root, 'public/models', name);
  await download(url, dest);
  console.log('model', name, fs.statSync(dest).size);
}
const wasmDir = path.join(root, 'node_modules/@mediapipe/tasks-vision/wasm');
for (const name of ['vision_wasm_internal.js', 'vision_wasm_internal.wasm']) {
  fs.copyFileSync(path.join(wasmDir, name), path.join(root, 'public/mediapipe/wasm', name));
  console.log('wasm', name);
}
