/**
 * Best-effort face center in **source image pixel space** for avatar auto-framing.
 * Uses the browser Face Detection API when available (Chromium); otherwise returns null.
 */
export type FaceCenterPx = { x: number; y: number };

type FaceDetectorLike = {
  detect: (image: CanvasImageSource) => Promise<Array<{ boundingBox: DOMRectReadOnly }>>;
};

const getFaceDetector = (): FaceDetectorLike | null => {
  try {
    const Ctor = (
      globalThis as unknown as { FaceDetector?: new (opts?: object) => FaceDetectorLike }
    ).FaceDetector;
    if (typeof Ctor !== 'function') return null;
    return new Ctor({ fastMode: true, maxDetectedFaces: 1 });
  } catch {
    return null;
  }
};

export async function detectPrimaryFaceCenter(
  image: HTMLImageElement,
): Promise<FaceCenterPx | null> {
  if (!image.naturalWidth || !image.naturalHeight) return null;
  const detector = getFaceDetector();
  if (!detector) return null;
  try {
    const faces = await detector.detect(image);
    const face = faces[0];
    if (!face?.boundingBox) return null;
    const { x, y, width, height } = face.boundingBox;
    if (width <= 0 || height <= 0) return null;
    return { x: x + width / 2, y: y + height / 2 };
  } catch {
    return null;
  }
}
