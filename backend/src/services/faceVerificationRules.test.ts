import assert from "node:assert/strict";
import test from "node:test";
import {
  assertFaceChallengeSequence,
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
      error.message?.toLowerCase().includes("movement prompt") ?? false,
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
