import path from 'path';
import sharp from 'sharp';

/**
 * Checks that a photo shows a person's face. Every profile photo has to, not just the profile picture.
 *
 * Runs entirely on this server (nothing is sent anywhere): face-api's tiny face detector (a 190 KB
 * model) on TensorFlow's WebAssembly backend, so there is nothing to compile on the host. It takes
 * about 40 ms per photo. The model loads the first time it's needed and stays in memory
 * (roughly 100-150 MB once it has run).
 */

// face-api ships its own typings; loaded lazily so the server starts fast and only pays for it when used
type FaceApi = typeof import('@vladmandic/face-api/dist/face-api.node-wasm');

// Photos are scaled down to this before detection: plenty for a face that fills a profile picture
const DETECT_SIDE = 640;
// How sure the detector must be. Lower lets through more faces at odd angles, but also more non-faces.
const MIN_CONFIDENCE = 0.5;
// The tiny detector's working size (a multiple of 32): bigger finds smaller faces but is slower
const INPUT_SIZE = 416;
// A face must be at least this share of the photo's shorter side, so a crowd far away doesn't count
const MIN_FACE_SHARE = 0.08;

let ready: Promise<FaceApi> | null = null;

const loadDetector = () => {
  ready ??= (async () => {
    const faceapi: FaceApi = require('@vladmandic/face-api/dist/face-api.node-wasm');
    const wasm = require('@tensorflow/tfjs-backend-wasm');
    wasm.setWasmPaths(path.join(path.dirname(require.resolve('@tensorflow/tfjs-backend-wasm')), path.sep));
    await (faceapi.tf as any).setBackend('wasm');
    await (faceapi.tf as any).ready();
    const modelDir = path.join(path.dirname(require.resolve('@vladmandic/face-api/package.json')), 'model');
    await faceapi.nets.tinyFaceDetector.loadFromDisk(modelDir);
    return faceapi;
  })().catch((error) => {
    ready = null; // try again next time instead of failing forever
    throw error;
  });
  return ready;
};

/**
 * True if the photo clearly shows at least one face.
 * If the detector itself can't run, it returns true: a broken check shouldn't stop people uploading.
 */
export const hasFace = async (buffer: Buffer): Promise<boolean> => {
  let faceapi: FaceApi;
  try {
    faceapi = await loadDetector();
  } catch {
    return true;
  }

  try {
    // Upright (phones save some photos sideways), small, plain RGB pixels
    const { data, info } = await sharp(buffer, { failOn: 'none', pages: 1 })
      .rotate()
      .resize({ width: DETECT_SIDE, height: DETECT_SIDE, fit: 'inside', withoutEnlargement: true })
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    const faces = faceapi.tf.tidy(() => faceapi.tf.tensor3d(new Uint8Array(data), [info.height, info.width, 3]));
    try {
      const found = await faceapi.detectAllFaces(faces as any, new faceapi.TinyFaceDetectorOptions({ inputSize: INPUT_SIZE, scoreThreshold: MIN_CONFIDENCE }));
      const minSide = Math.min(info.width, info.height) * MIN_FACE_SHARE;
      return found.some((face) => Math.min(face.box.width, face.box.height) >= minSide);
    } finally {
      faces.dispose();
    }
  } catch (error) {
    console.error('Face check failed, letting the photo through:', error);
    return true;
  }
};

export const NO_FACE_MESSAGE = 'We couldn’t find a face in that photo. Every photo needs to clearly show your face.';
