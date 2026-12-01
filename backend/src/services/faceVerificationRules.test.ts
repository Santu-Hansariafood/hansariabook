import assert from "node:assert/strict";
import test from "node:test";
import {
  assertFaceChallengeSequence,
  calculateFaceSimilarity,
  getFaceCameraGuidance,
  meetsFaceMatchThreshold,
  type FaceVerificationFrame,
} from "./faceVerificationRules";

const frame = (
  yaw: number,
  roll = 0,
  real = 0.9,
  live = 0.9,
): FaceVerificationFrame => ({
  embedding: Array.from({ length: 128 }, (_, index) => index / 128),
  real,
  live,
  yaw,
  roll,
});

test("scores face-api descriptors by Euclidean distance as a match percentage", () => {
  const first = Array.from({ length: 128 }, () => 0);
  const same = Array.from(first);
  const fiftyPercent = Array.from(first);
  fiftyPercent[0] = 0.5;

  assert.equal(calculateFaceSimilarity(first, same), 1);
  assert.equal(calculateFaceSimilarity(first, fiftyPercent), 0.5);
  assert.equal(calculateFaceSimilarity(first, [0]), 0);
});

test("accepts three face frames when each match score is at least 50 percent", () => {
  assert.equal(meetsFaceMatchThreshold([0.5, 0.5, 0.5]), true);
  assert.equal(meetsFaceMatchThreshold([0.51, 0.62, 0.8]), true);
});

test("rejects face matches below 50 percent or without all three scores", () => {
  assert.equal(meetsFaceMatchThreshold([0.5, 0.49, 0.8]), false);
  assert.equal(meetsFaceMatchThreshold([0.5, 0.5]), false);
  assert.equal(meetsFaceMatchThreshold([0.5, Number.NaN, 0.8]), false);
});

test("accepts a face away from the center when it is visible in the frame", () => {
  assert.deepEqual(
    getFaceCameraGuidance([
      { width: 0.3, height: 0.4 },
    ]),
    { ready: true, message: "Face found. Hold still." },
  );
  assert.deepEqual(
    getFaceCameraGuidance([
      { width: 0.3, height: 0.4 },
    ]),
    { ready: true, message: "Face found. Hold still." },
  );
});

test("guides face distance and asks for only one person in view", () => {
  assert.equal(
    getFaceCameraGuidance([]).message,
    "Move your face into view and face the camera.",
  );
  assert.equal(
    getFaceCameraGuidance([
      { width: 0.1, height: 0.1 },
    ]).message,
    "Move a little closer to the camera.",
  );
  assert.equal(
    getFaceCameraGuidance([
      { width: 0.3, height: 0.4 },
      { width: 0.3, height: 0.4 },
    ]).message,
    "Only one person should be visible in the camera.",
  );
});

test("accepts live frames that complete a turn prompt and return to center", () => {
  assert.doesNotThrow(() =>
    assertFaceChallengeSequence(
      [frame(0), frame(0.3), frame(0.05)],
      "turn",
    ),
  );
});

test("rejects a sequence that does not perform the requested movement", () => {
  assert.throws(
    () => assertFaceChallengeSequence([frame(0), frame(0.1), frame(0)], "turn"),
    (error: { message?: string }) =>
      error.message?.toLowerCase().includes("movement prompt") ?? false,
  );
});

test("rejects a sequence that does not return to the starting pose", () => {
  assert.throws(
    () =>
      assertFaceChallengeSequence(
        [frame(0), frame(0.3), frame(0.25)],
        "turn",
      ),
    (error: { message?: string }) =>
      error.message?.toLowerCase().includes("starting position") ?? false,
  );
});

test("rejects frames that fail server-side liveness scores", () => {
  assert.throws(
    () =>
      assertFaceChallengeSequence(
        [frame(0), frame(0.3, 0, 0.9, 0.2), frame(0)],
        "turn",
      ),
    (error: { message?: string }) =>
      error.message?.toLowerCase().includes("live-face check") ?? false,
  );
});

test("uses the requested rotation axis for a tilt prompt", () => {
  assert.doesNotThrow(() =>
    assertFaceChallengeSequence(
      [frame(0, 0), frame(0, 0.3), frame(0, 0.05)],
      "tilt",
    ),
  );
});
