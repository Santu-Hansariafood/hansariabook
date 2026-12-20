export type FaceChallengeAction = "turn" | "tilt";

export interface FaceVerificationFrame {
  embedding: number[] | null;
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

export const calculateFaceSimilarity = (first: number[], second: number[]) => {
  if (first.length !== 128 || second.length !== 128) return 0;
  const squaredDistance = first.reduce((sum, value, index) => {
    const difference = value - second[index];
    return sum + difference * difference;
  }, 0);
  return Math.round(100 * Math.max(0, 1 - Math.sqrt(squaredDistance))) / 100;
};

export const faceMatchThreshold = 0.2;
export const faceKioskMatchThreshold = 0.5;
export const faceMatchUniquenessMargin = 0.15;

export const meetsFaceMatchThreshold = (similarities: number[]) =>
  similarities.some(
    (similarity) =>
      Number.isFinite(similarity) && similarity >= faceMatchThreshold,
  );

export const identifyFaceProfile = <
  T extends { embedding: number[] },
>(
  profiles: T[],
  descriptors: number[][],
): T | null => {
  const validDescriptors = descriptors.filter(
    (descriptor) =>
      descriptor.length === 128 && descriptor.every(Number.isFinite),
  );
  if (validDescriptors.length < 2) return null;

  const rankedProfiles = profiles
    .filter(
      (profile) =>
        profile.embedding.length === 128 &&
        profile.embedding.every(Number.isFinite),
    )
    .map((profile) => {
      const scores = validDescriptors
        .map((descriptor) =>
          calculateFaceSimilarity(profile.embedding, descriptor),
        )
        .sort((first, second) => second - first);
      return {
        profile,
        score: (scores[0] + scores[1]) / 2,
      };
    })
    .sort((first, second) => second.score - first.score);

  const best = rankedProfiles[0];
  const secondBest = rankedProfiles[1];
  if (
    !best ||
    best.score < faceKioskMatchThreshold ||
    (secondBest &&
      best.score - secondBest.score < faceMatchUniquenessMargin)
  ) {
    return null;
  }
  return best.profile;
};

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
  if (movement < 0.2) {
    throw {
      statusCode: 403,
      message:
        "The face movement prompt was not detected. Turn or tilt farther and try again.",
    };
  }
  if (returnedToCenter > 0.18) {
    throw {
      statusCode: 403,
      message: "Return your head to the starting position and try again.",
    };
  }
};
