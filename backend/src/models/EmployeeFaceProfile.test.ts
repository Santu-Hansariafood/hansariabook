import assert from "node:assert/strict";
import test from "node:test";
import mongoose from "mongoose";
import EmployeeFaceProfile from "./EmployeeFaceProfile";

const makeProfile = (embedding: number[]) =>
  new EmployeeFaceProfile({
    tenantId: new mongoose.Types.ObjectId(),
    employeeId: new mongoose.Types.ObjectId(),
    embedding,
    consentAt: new Date(),
  });

test("accepts a 128-value face-api descriptor", async () => {
  await makeProfile(Array(128).fill(0)).validate();
});

test("rejects descriptors with an incorrect size or non-finite values", async () => {
  await assert.rejects(makeProfile(Array(127).fill(0)).validate());
  await assert.rejects(makeProfile(Array(129).fill(0)).validate());
  await assert.rejects(
    makeProfile([...Array(127).fill(0), Number.POSITIVE_INFINITY]).validate(),
  );
});
