import assert from "node:assert/strict";
import test from "node:test";
import {
  assertFaceChallengeSequence,
  calculateFaceSimilarity,
  faceMatchThreshold,
  getFaceCameraGuidance,
  identifyFaceProfile,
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

test("accepts a punch match when any valid frame reaches the 20 percent threshold", () => {
  assert.equal(faceMatchThreshold, 0.2);
  assert.equal(meetsFaceMatchThreshold([0.1, 0.2, 0.15]), true);
  assert.equal(meetsFaceMatchThreshold([0.3]), true);
});

test("rejects face matches below 20 percent or when no frame has a descriptor", () => {
  assert.equal(meetsFaceMatchThreshold([0.19, 0.1]), false);
  assert.equal(meetsFaceMatchThreshold([]), false);
  assert.equal(meetsFaceMatchThreshold([Number.NaN]), false);
});

test("identifies a profile only when at least two live-frame descriptors agree", () => {
  const enrolled = Array.from({ length: 128 }, () => 0);
  const other = Array.from({ length: 128 }, () => 1);
  const target = { employeeId: "employee-1", embedding: enrolled };

  assert.equal(
    identifyFaceProfile([target, { employeeId: "employee-2", embedding: other }], [
      enrolled,
      enrolled,
      other,
    ]),
    target,
  );
  assert.equal(identifyFaceProfile([target], [enrolled]), null);
});

test("rejects low-confidence and ambiguous roster matches", () => {
  const enrolled = Array.from({ length: 128 }, () => 0);
  const nearMatch = Array.from({ length: 128 }, () => 0.01);
  const other = Array.from({ length: 128 }, () => 1);

  assert.equal(
    identifyFaceProfile(
      [
        { employeeId: "employee-1", embedding: enrolled },
        { employeeId: "employee-2", embedding: nearMatch },
      ],
      [enrolled, enrolled],
    ),
    null,
  );
  assert.equal(
    identifyFaceProfile(
      [{ employeeId: "employee-1", embedding: other }],
      [enrolled, enrolled],
    ),
    null,
  );
  const lowConfidence = Array.from({ length: 128 }, () => 0.3);
  assert.equal(
    identifyFaceProfile(
      [{ employeeId: "employee-1", embedding: enrolled }],
      [lowConfidence, lowConfidence],
    ),
    null,
  );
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

test("allows a live frame without a descriptor when the other frames complete movement", () => {
  assert.doesNotThrow(() =>
    assertFaceChallengeSequence(
      [{ ...frame(0), embedding: null }, frame(0.3), frame(0.05)],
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
