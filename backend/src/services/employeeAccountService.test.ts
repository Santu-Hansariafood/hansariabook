import assert from "node:assert/strict";
import test from "node:test";
import bcrypt from "bcryptjs";
import User from "../models/User";
import { ensureEmployeeLoginAccount } from "./employeeAccountService";

const makeEmployee = () => ({
  _id: "employee-id",
  tenantId: "tenant-id",
  userId: undefined as string | undefined,
  name: "Test Employee",
  email: "employee@example.com",
  isActive: true,
  save: async () => {},
});

test("creates and links an employee account with an opaque password", async (t) => {
  const employee = makeEmployee();
  const user = {
    _id: "user-id",
    tenantId: employee.tenantId,
    role: "employee",
    employeeId: employee._id,
    isActive: true,
    save: async () => {},
  };
  t.mock.method(User, "findOne", async () => null);
  const create = t.mock.method(User, "create", async () => user);
  t.mock.method(bcrypt, "hash", async () => "hashed-random-secret");

  assert.equal(await ensureEmployeeLoginAccount(employee), true);
  assert.equal(create.mock.calls.length, 1);
  assert.equal(create.mock.calls[0].arguments[0].email, employee.email);
  assert.equal(
    create.mock.calls[0].arguments[0].password,
    "hashed-random-secret",
  );
  assert.equal(employee.userId, user._id);
});

test("links an existing unlinked employee account", async (t) => {
  const employee = makeEmployee();
  const user = {
    _id: "user-id",
    tenantId: employee.tenantId,
    role: "employee",
    employeeId: undefined,
    isActive: true,
    save: async () => {},
  };
  t.mock.method(User, "findOne", async () => user);
  const create = t.mock.method(User, "create", async () => {
    throw new Error("Should not create a duplicate account");
  });

  assert.equal(await ensureEmployeeLoginAccount(employee), true);
  assert.equal(create.mock.calls.length, 0);
  assert.equal(user.employeeId, employee._id);
  assert.equal(employee.userId, user._id);
});

test("refuses to link an account owned by another workspace", async (t) => {
  const employee = makeEmployee();
  const user = {
    _id: "user-id",
    tenantId: "another-tenant",
    role: "employee",
    employeeId: undefined,
    isActive: true,
  };
  t.mock.method(User, "findOne", async () => user);

  await assert.rejects(
    ensureEmployeeLoginAccount(employee),
    (error: { statusCode?: number }) => error.statusCode === 409,
  );
});
