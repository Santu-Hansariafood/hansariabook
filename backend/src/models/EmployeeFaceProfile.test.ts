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

test("accepts a face template with 64 to 4096 finite values", async () => {
  await makeProfile(Array(64).fill(0)).validate();
  await makeProfile(Array(4096).fill(0)).validate();
});

test("rejects out-of-range and non-finite face templates", async () => {
  await assert.rejects(makeProfile(Array(63).fill(0)).validate());
  await assert.rejects(makeProfile(Array(4097).fill(0)).validate());
  await assert.rejects(
    makeProfile([...Array(64).fill(0), Number.POSITIVE_INFINITY]).validate(),
  );
});
