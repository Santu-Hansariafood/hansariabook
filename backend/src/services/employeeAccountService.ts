import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import Employee from "../models/Employee";
import User from "../models/User";

const accountConflict = {
  statusCode: 409,
  message:
    "This email is already assigned to another account. Use a unique employee email or contact your workspace administrator.",
};

export const ensureEmployeeLoginAccount = async (employee, createdBy?) => {
  const email = employee.email?.trim().toLowerCase();
  if (!email) return false;

  let user = await User.findOne({ email });
  let createdUser = false;
  if (!user) {
    try {
      user = await User.create({
        tenantId: employee.tenantId,
        name: employee.name,
        email,
        password: await bcrypt.hash(
          crypto.randomBytes(48).toString("base64url"),
          12,
        ),
        role: "employee",
        employeeId: employee._id,
        isActive: employee.isActive,
        createdBy: createdBy ?? employee.createdBy,
      });
      createdUser = true;
    } catch (error) {
      if (error.code !== 11000) throw error;
      user = await User.findOne({ email });
      if (!user) throw error;
    }
  }

  if (
    user.role !== "employee" ||
    user.tenantId?.toString() !== employee.tenantId.toString() ||
    (user.employeeId &&
      user.employeeId.toString() !== employee._id.toString()) ||
    !user.isActive
  ) {
    if (createdUser) await User.deleteOne({ _id: user._id });
    throw accountConflict;
  }

  try {
    if (
      employee.userId &&
      employee.userId.toString() !== user._id.toString()
    ) {
      await User.updateOne(
        {
          _id: employee.userId,
          tenantId: employee.tenantId,
          employeeId: employee._id,
        },
        { $unset: { employeeId: 1 } },
      );
    }
    user.employeeId = employee._id;
    user.name = employee.name;
    employee.userId = user._id;
    await Promise.all([user.save(), employee.save()]);
  } catch (error) {
    if (createdUser) await User.deleteOne({ _id: user._id });
    throw error;
  }
  return true;
};

export const provisionEmployeeLoginByEmail = async (email: string) => {
  const employees = await Employee.find({
    email,
    isActive: true,
  })
    .select("_id tenantId name email userId createdBy isActive")
    .limit(2);
  if (employees.length === 0) return null;
  if (employees.length > 1) {
    throw {
      statusCode: 409,
      message:
        "This email is assigned to multiple active employee profiles. Contact your workspace administrator.",
    };
  }

  await ensureEmployeeLoginAccount(employees[0]);
  return User.findOne({ email, isActive: true }).select("-password");
};
