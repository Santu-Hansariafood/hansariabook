export type FaceChallengeAction = "turn" | "tilt";

export interface FaceVerificationFrame {
  embedding: number[];
  real: number;
  live: number;
  yaw: number;
  roll: number;
}

export interface FaceCameraBounds {
  width: number;
  height: number;
}

export interface FaceCameraGuidance {
  ready: boolean;
  message: string;
}

export const meetsFaceMatchThreshold = (similarities: number[]) =>
  similarities.length === 3 &&
  similarities.every(
    (similarity) => Number.isFinite(similarity) && similarity >= 0.5,
  );

export const getFaceCameraGuidance = (
  faces: FaceCameraBounds[],
): FaceCameraGuidance => {
  if (faces.length === 0) {
    return {
      ready: false,
      message: "Move your face into view and face the camera.",
    };
  }
  if (faces.length > 1) {
    return {
      ready: false,
      message: "Only one person should be visible in the camera.",
    };
  }
  const [face] = faces;
  if (face.width < 0.14 || face.height < 0.18) {
    return { ready: false, message: "Move a little closer to the camera." };
  }
  if (face.width > 0.8 || face.height > 0.8) {
    return { ready: false, message: "Move a little farther from the camera." };
  }
  return { ready: true, message: "Face found. Hold still." };
};

export const assertFaceIsLive = (frame: FaceVerificationFrame) => {
  if (
    !Number.isFinite(frame.real) ||
    !Number.isFinite(frame.live) ||
    frame.real < 0 ||
    frame.real > 1 ||
    frame.live < 0 ||
    frame.live > 1 ||
    frame.real < 0.5 ||
    frame.live < 0.5
  ) {
    throw {
      statusCode: 403,
      message:
        "The live-face check could not be confirmed. Use the camera directly and try again.",
    };
  }
};

export const assertFaceChallengeSequence = (
  frames: FaceVerificationFrame[],
  action: FaceChallengeAction,
) => {
  if (
    frames.length !== 3 ||
    frames.some(
      (frame) =>
        frame.embedding.length < 64 ||
        !Number.isFinite(frame.yaw) ||
        !Number.isFinite(frame.roll),
    )
  ) {
    throw {
      statusCode: 400,
      message: "Three clear face frames are required for verification",
    };
  }

  frames.forEach(assertFaceIsLive);
  const pose = action === "turn" ? "yaw" : "roll";
  const movement = Math.abs(frames[1][pose] - frames[0][pose]);
  const returnedToCenter = Math.abs(frames[2][pose] - frames[0][pose]);
  if (movement < 0.2 || returnedToCenter > 0.18) {
    throw {
      statusCode: 403,
      message:
        "The face movement prompt was not detected. Follow the prompt and try again.",
    };
  }
};
