import { createHash, randomBytes, randomInt } from "node:crypto";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import type { FaceResult } from "@vladmandic/human";
import FaceVerificationChallenge from "../models/FaceVerificationChallenge";
import {
  assertFaceChallengeSequence,
  assertFaceIsLive,
  getFaceCameraGuidance,
  type FaceChallengeAction,
  type FaceVerificationFrame,
} from "./faceVerificationRules";

interface FaceEngine {
  tf: {
    tensor3d(
      values: Uint8Array,
      shape: [number, number, number],
      dtype: "int32",
    ): { dispose(): void };
    dispose(tensor: { dispose(): void }): void;
  };
  load(): Promise<unknown>;
  detect(tensor: { dispose(): void }): Promise<{ face: FaceResult[] }>;
}

type FaceApiEngine = typeof import("@vladmandic/face-api");

interface FaceChallengeDocument {
  _id: unknown;
  action: FaceChallengeAction;
}

const challengeLifetimeMs = 90_000;
const maxFaceGuidanceChecks = 12;
const faceGuidanceIntervalMs = 700;
let faceEnginePromise: Promise<FaceEngine> | undefined;
let faceApiEnginePromise: Promise<FaceApiEngine> | undefined;
let faceInferenceQueue: Promise<void> = Promise.resolve();

const serializeFaceInference = async <T>(
  inference: () => PromiseLike<T>,
): Promise<T> => {
  const previousInference = faceInferenceQueue;
  let releaseInference: () => void = () => undefined;
  faceInferenceQueue = new Promise<void>((resolve) => {
    releaseInference = resolve;
  });
  await previousInference;
  try {
    return await inference();
  } finally {
    releaseInference();
  }
};

const startLocalModelServer = async (modelDirectory: string) => {
  const server = createServer((request, response) => {
    const url = new URL(request.url ?? "/", "http://127.0.0.1");
    const [scope, fileName] = url.pathname.split("/").filter(Boolean);
    if (
      request.method !== "GET" ||
      scope !== "models" ||
      !fileName ||
      path.basename(fileName) !== fileName ||
      !/\.(json|bin|wasm)$/i.test(fileName)
    ) {
      response.writeHead(404).end();
      return;
    }
    void readFile(path.join(modelDirectory, fileName))
      .then((contents) => {
        response.writeHead(200, {
          "Cache-Control": "no-store",
          "Content-Type": fileName.endsWith(".json")
            ? "application/json"
            : "application/octet-stream",
        });
        response.end(contents);
      })
      .catch((error: NodeJS.ErrnoException) => {
        if (error.code === "ENOENT") {
          response.writeHead(404).end();
          return;
        }
        console.error("Unable to read a local face model asset:", error);
        response.writeHead(500).end();
      });
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  if (!address || typeof address === "string") {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    throw new Error("Unable to start the local face model server");
  }
  return {
    baseUrl: `http://127.0.0.1:${address.port}/`,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      }),
  };
};

const createFaceEngine = async (): Promise<FaceEngine> => {
  const humanNodeEntry = require.resolve("@vladmandic/human");
  const humanWasmEntry = path.join(
    path.dirname(humanNodeEntry),
    "human.node-wasm.js",
  );
  const Human = (
    require(humanWasmEntry) as {
      Human: new (config: Record<string, unknown>) => FaceEngine;
    }
  ).Human;
  const modelDirectory = path.resolve(
    path.dirname(humanNodeEntry),
    "..",
    "models",
  );
  const wasmEntry = require.resolve("@tensorflow/tfjs-backend-wasm");
  const wasmDirectory = path.dirname(wasmEntry);
  const modelServer = await startLocalModelServer(modelDirectory);
  try {
    const human = new Human({
      backend: "wasm",
      modelBasePath: `${modelServer.baseUrl}models/`,
      wasmPath: `${wasmDirectory}${path.sep}`,
      debug: false,
      async: false,
      filter: { enabled: false },
      face: {
        enabled: true,
        detector: {
          enabled: true,
          rotation: false,
          maxDetected: 2,
          minConfidence: 0.15,
        },
        mesh: { enabled: true },
        description: { enabled: false },
        antispoof: { enabled: true },
        liveness: { enabled: true },
        emotion: { enabled: false },
        iris: { enabled: false },
      },
      body: { enabled: false },
      hand: { enabled: false },
      gesture: { enabled: false },
      object: { enabled: false },
    });
    await human.load();
    return human;
  } finally {
    await modelServer.close();
  }
};

const createFaceApiEngine = async (): Promise<FaceApiEngine> => {
  const faceApi = require(
    "@vladmandic/face-api/dist/face-api.node-wasm.js",
  ) as FaceApiEngine;
  const tf = require("@tensorflow/tfjs") as typeof import("@tensorflow/tfjs");
  const wasmBackend = require("@tensorflow/tfjs-backend-wasm") as {
    setWasmPaths(path: string): void;
  };
  const wasmDirectory = path.dirname(
    require.resolve("@tensorflow/tfjs-backend-wasm"),
  );
  wasmBackend.setWasmPaths(`${wasmDirectory}${path.sep}`);
  await tf.setBackend("wasm");
  await tf.ready();

  const modelDirectory = path.resolve(
    path.dirname(require.resolve("@vladmandic/face-api")),
    "..",
    "model",
  );
  await Promise.all([
    faceApi.nets.tinyFaceDetector.loadFromDisk(modelDirectory),
    faceApi.nets.faceLandmark68TinyNet.loadFromDisk(modelDirectory),
    faceApi.nets.faceRecognitionNet.loadFromDisk(modelDirectory),
  ]);
  return faceApi;
};

const getFaceEngine = () => {
  if (!faceEnginePromise) {
    faceEnginePromise = createFaceEngine();
    faceEnginePromise.catch(() => {
      faceEnginePromise = undefined;
    });
  }
  return faceEnginePromise;
};

const getFaceApiEngine = () => {
  if (!faceApiEnginePromise) {
    faceApiEnginePromise = createFaceApiEngine();
    faceApiEnginePromise.catch(() => {
      faceApiEnginePromise = undefined;
    });
  }
  return faceApiEnginePromise;
};

export const initializeFaceApi = async () => {
  await getFaceApiEngine();
};

export const initializeFaceVerification = async () => {
  await getFaceEngine();
  await initializeFaceApi();
};

const decodeFaceImage = async (image: Buffer) => {
  let decoded: {
    data: Buffer;
    info: { width: number; height: number; channels: number };
  };
  try {
    decoded = await sharp(image, { limitInputPixels: 20_000_000 })
      .rotate()
      .resize({
        width: 960,
        height: 960,
        fit: "inside",
        withoutEnlargement: true,
      })
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
  } catch {
    throw {
      statusCode: 400,
      message: "The face image could not be decoded. Capture a new image and try again.",
    };
  }

  if (decoded.info.channels !== 3) {
    throw {
      statusCode: 400,
      message: "The face image could not be read. Capture a new image and try again.",
    };
  }
  return decoded;
};

const detectFacesInImage = async (image: Buffer) => {
  const decoded = await decodeFaceImage(image);
  if (decoded.info.width < 160 || decoded.info.height < 160) {
    return {
      faces: [] as FaceResult[],
      width: decoded.info.width,
      height: decoded.info.height,
      decoded,
    };
  }

  const human = await getFaceEngine();
  const tensor = human.tf.tensor3d(
    new Uint8Array(decoded.data),
    [decoded.info.height, decoded.info.width, 3],
    "int32",
  );
  let result: { face: FaceResult[] };
  try {
    result = await serializeFaceInference(() => human.detect(tensor));
  } finally {
    human.tf.dispose(tensor);
  }

  return {
    faces: result.face,
    width: decoded.info.width,
    height: decoded.info.height,
    decoded,
  };
};

const extractFaceApiDescriptors = async (decoded: {
  data: Buffer;
  info: { width: number; height: number; channels: number };
}) => {
  const faceApi = await getFaceApiEngine();
  const tensor = faceApi.tf.tensor3d(
    new Uint8Array(decoded.data),
    [decoded.info.height, decoded.info.width, 3],
    "int32",
  );
  try {
    const result = await serializeFaceInference(async () =>
      await faceApi
        .detectSingleFace(
          tensor,
          new faceApi.TinyFaceDetectorOptions({
            inputSize: 512,
            scoreThreshold: 0.35,
          }),
        )
        .withFaceLandmarks(true)
        .withFaceDescriptor(),
    );
    return result ? [result] : [];
  } finally {
    tensor.dispose();
  }
};

export const extractFaceDescriptor = async (image: Buffer) => {
  const decoded = await decodeFaceImage(image);
  if (decoded.info.width < 160 || decoded.info.height < 160) {
    throw {
      statusCode: 400,
      message: "The face image is too small or unclear. Move closer and try again.",
    };
  }
  const results = await extractFaceApiDescriptors(decoded);
  if (
    results.length !== 1 ||
    results[0].descriptor.length !== 128 ||
    !Array.from(results[0].descriptor).every(Number.isFinite)
  ) {
    throw {
      statusCode: 400,
      message: "Keep exactly one face clearly visible in the image and try again.",
    };
  }
  return Array.from(results[0].descriptor);
};

export const extractFaceFrame = async (
  image: Buffer,
): Promise<FaceVerificationFrame> => {
  const { faces, width, height, decoded } = await detectFacesInImage(image);
  if (width < 160 || height < 160) {
    throw {
      statusCode: 400,
      message: "The face image is too small or unclear. Move closer and try again.",
    };
  }
  if (faces.length !== 1) {
    throw {
      statusCode: 400,
      message: "Keep exactly one face clearly visible in the camera and try again.",
    };
  }
  const face = faces[0];
  if (
    !face.rotation ||
    !Number.isFinite(face.rotation.angle.yaw) ||
    !Number.isFinite(face.rotation.angle.roll)
  ) {
    throw {
      statusCode: 400,
      message: "The face could not be read clearly. Adjust the lighting and try again.",
    };
  }
  const descriptors = await extractFaceApiDescriptors(decoded);
  const descriptor = descriptors[0]?.descriptor;
  return {
    embedding:
      descriptors.length === 1 &&
      descriptor?.length === 128 &&
      Array.from(descriptor).every(Number.isFinite)
        ? Array.from(descriptor)
        : null,
    real: face.real ?? Number.NaN,
    live: face.live ?? Number.NaN,
    yaw: face.rotation.angle.yaw,
    roll: face.rotation.angle.roll,
  };
};

export const inspectFaceChallengeFrame = async (
  token: unknown,
  tenantId: string,
  employeeId: string,
  image: Buffer,
) => {
  if (typeof token !== "string" || token.length < 40 || token.length > 100) {
    throw { statusCode: 400, message: "A valid face verification challenge is required" };
  }
  const now = new Date();
  const challenge = await FaceVerificationChallenge.findOneAndUpdate(
    {
      tenantId,
      employeeId,
      nonceHash: createHash("sha256").update(token).digest("hex"),
      expiresAt: { $gt: now },
      consumedAt: { $exists: false },
      $and: [
        {
          $or: [
            { guidanceChecks: { $lt: maxFaceGuidanceChecks } },
            { guidanceChecks: { $exists: false } },
          ],
        },
        {
          $or: [
            {
              lastGuidanceAt: {
                $lt: new Date(now.getTime() - faceGuidanceIntervalMs),
              },
            },
            { lastGuidanceAt: { $exists: false } },
          ],
        },
      ],
    },
    {
      $inc: { guidanceChecks: 1 },
      $set: { lastGuidanceAt: now },
    },
    { new: true },
  )
    .select("_id")
    .lean();
  if (!challenge) {
    throw {
      statusCode: 409,
      message: "This face scan expired or needs to be restarted. Start a new scan.",
    };
  }

  const { faces, width, height } = await detectFacesInImage(image);
  if (width < 160 || height < 160) {
    return { ready: false, message: "Move a little closer to the camera." };
  }
  return getFaceCameraGuidance(
    faces.map((face) => ({
      width: face.boxRaw[2],
      height: face.boxRaw[3],
    })),
  );
};

export const assertEnrollmentFaceIsLive = (frame: FaceVerificationFrame) => {
  assertFaceIsLive(frame);
  if (!frame.embedding) {
    throw {
      statusCode: 400,
      message:
        "The face could not be matched clearly. Adjust the lighting and try again.",
    };
  }
};

export const issueFaceChallenge = async (
  tenantId: string,
  employeeId: string,
) => {
  const token = randomBytes(32).toString("base64url");
  const action: FaceChallengeAction =
    randomInt(0, 2) === 0 ? "turn" : "tilt";
  const expiresAt = new Date(Date.now() + challengeLifetimeMs);
  await FaceVerificationChallenge.create({
    tenantId,
    employeeId,
    nonceHash: createHash("sha256").update(token).digest("hex"),
    action,
    expiresAt,
  });
  return {
    challengeId: token,
    prompt:
      action === "turn"
        ? "Turn your head about 20 degrees to either side and hold until the next step."
        : "Tilt your head about 20 degrees to either side and hold until the next step.",
    expiresAt: expiresAt.toISOString(),
  };
};

export const consumeFaceChallenge = async (
  token: unknown,
  tenantId: string,
  employeeId: string,
): Promise<FaceChallengeDocument> => {
  if (typeof token !== "string" || token.length < 40 || token.length > 100) {
    throw { statusCode: 400, message: "A valid face verification challenge is required" };
  }
  const challenge = await FaceVerificationChallenge.findOneAndUpdate(
    {
      tenantId,
      employeeId,
      nonceHash: createHash("sha256").update(token).digest("hex"),
      expiresAt: { $gt: new Date() },
      consumedAt: { $exists: false },
    },
    { $set: { consumedAt: new Date() } },
    { new: true },
  ).lean();
  if (!challenge) {
    throw {
      statusCode: 409,
      message: "This face verification challenge expired or was already used. Start a new scan.",
    };
  }
  return challenge as unknown as FaceChallengeDocument;
};

export const verifyFaceChallengeFrames = async (
  challenge: FaceChallengeDocument,
  images: Buffer[],
) => {
  if (images.length !== 3) {
    throw {
      statusCode: 400,
      message: "Three camera frames are required for face verification",
    };
  }
  const frames: FaceVerificationFrame[] = [];
  for (const image of images) {
    frames.push(await extractFaceFrame(image));
  }
  assertFaceChallengeSequence(frames, challenge.action);
  return frames;
};
