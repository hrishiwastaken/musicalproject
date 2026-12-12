import { FilesetResolver, HandLandmarker } from "@mediapipe/tasks-vision";

export interface TrackedHand {
  id: number;
  handedness: string;
  indexTip: { x: number; y: number };
  thumbTip: { x: number; y: number };
  palmCenter: { x: number; y: number };
  pinchDist: number;
  isPinching: boolean;
  landmarks: Array<{ x: number; y: number }>;
}

export const HAND_CONNECTIONS: Array<[number, number]> = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 4],
  [0, 5],
  [5, 6],
  [6, 7],
  [7, 8],
  [5, 9],
  [9, 10],
  [10, 11],
  [11, 12],
  [9, 13],
  [13, 14],
  [14, 15],
  [15, 16],
  [13, 17],
  [17, 18],
  [18, 19],
  [19, 20],
  [0, 17],
];

let landmarkerPromise: Promise<HandLandmarker> | null = null;

export async function getHandLandmarker(): Promise<HandLandmarker> {
  if (!landmarkerPromise) {
    landmarkerPromise = (async () => {
      const vision = await FilesetResolver.forVisionTasks("/mediapipe/wasm");
      return HandLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: "/models/hand_landmarker.task",
          delegate: "GPU",
        },
        runningMode: "VIDEO",
        numHands: 2,
        minHandDetectionConfidence: 0.55,
        minHandPresenceConfidence: 0.55,
        minTrackingConfidence: 0.5,
      });
    })().catch(async () => {
      // Fallback to CPU delegate if WebGL GPU delegate fails
      const vision = await FilesetResolver.forVisionTasks("/mediapipe/wasm");
      return HandLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: "/models/hand_landmarker.task",
          delegate: "CPU",
        },
        runningMode: "VIDEO",
        numHands: 2,
        minHandDetectionConfidence: 0.55,
        minHandPresenceConfidence: 0.55,
        minTrackingConfidence: 0.5,
      });
    });
  }
  return landmarkerPromise;
}

export function extractTrackedHands(
  landmarker: HandLandmarker,
  video: HTMLVideoElement,
  timestampMs: number
): TrackedHand[] {
  if (video.readyState < 2 || video.videoWidth === 0) return [];
  const result = landmarker.detectForVideo(video, timestampMs);
  if (!result.landmarks || result.landmarks.length === 0) return [];

  return result.landmarks.map((lms, idx) => {
    // Mirror horizontally so moving right moves cursor right
    const mirrored = lms.map((p) => ({ x: 1 - p.x, y: p.y }));
    const thumbTip = mirrored[4];
    const indexTip = mirrored[8];
    const palmCenter = mirrored[9];

    const dx = indexTip.x - thumbTip.x;
    const dy = indexTip.y - thumbTip.y;
    const pinchDist = Math.hypot(dx, dy);

    const handedness =
      result.handednesses?.[idx]?.[0]?.categoryName ?? `Hand ${idx + 1}`;

    return {
      id: idx,
      handedness,
      indexTip,
      thumbTip,
      palmCenter,
      pinchDist,
      isPinching: pinchDist < 0.055,
      landmarks: mirrored,
    };
  });
}
