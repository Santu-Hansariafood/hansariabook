import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import LoginOtp from "../models/LoginOtp";
import Tenant from "../models/Tenant";
import User from "../models/User";
import {
  createAuthSession,
  refreshAuthSession,
  revokeAuthSession,
  switchAuthSessionTenant,
} from "../services/authSessionService";
import { provisionEmployeeLoginByEmail } from "../services/employeeAccountService";
import { sendEmail } from "../services/emailService";
import { renderBrandedEmail, emailTheme } from "../utils/emailLayout";
import { getAdminManagedTenantIds } from "../utils/adminTenantAccess";
import { isValidEmailAddress } from "../utils/employeeFieldValidation";
import { normalizeHrTenantIds } from "../utils/hrTenantAssignments";
import { tenantAccessFilter } from "../services/tenantAccessService";

const normalizeEmail = (value) =>
  typeof value === "string" ? value.trim().toLowerCase() : "";
const isValidEmail = (value: string) =>
  isValidEmailAddress(value);
const emailOtpRoles = new Set(["superadmin", "admin", "hr", "employee"]);
export const supportsEmailOtpLogin = (role: unknown) =>
  typeof role === "string" && emailOtpRoles.has(role);

const otpTtlMs = 5 * 60 * 1000;
const maxOtpAttempts = 5;

const hashOtp = (value) =>
  crypto.createHash("sha256").update(String(value)).digest("hex");
const matchesOtp = (storedHash: string, value: string) => {
  const expected = Buffer.from(storedHash, "hex");
  const actual = Buffer.from(hashOtp(value), "hex");
  return (
    expected.length === actual.length &&
    crypto.timingSafeEqual(expected, actual)
  );
};

export const getDemoAdminOtp = () => {
  if (process.env.NODE_ENV === "production") return null;
  const email = normalizeEmail(process.env.DEMO_ADMIN_EMAIL);
  const otp = process.env.DEMO_ADMIN_OTP?.trim();
  if (!email || !otp || !/^\d{6}$/.test(otp)) return null;
  return { email, otp };
};

export const isConfiguredDemoAdmin = (user) => {
  const demoAdminOtp = getDemoAdminOtp();
  return Boolean(
    demoAdminOtp &&
      user?.isDemo === true &&
      user.role === "admin" &&
      user.email === demoAdminOtp.email,
  );
};

const buildUserPayload = (user, activeTenantId = user.tenantId) => ({
  id: user._id,
  _id: user._id,
  tenantId: activeTenantId ? activeTenantId.toString() : undefined,
  name: user.name,
  email: user.email,
  role: user.role,
  employeeId: user.employeeId ? user.employeeId.toString() : undefined,
  isActive: user.isActive,
});

const sendOtpEmail = async (email, code) => {
  if (process.env.NODE_ENV !== "production") {
    console.log(`[OTP] send to ${email}: ${code}`);
    return;
  }
  await sendEmail({
    to: email,
    subject: "Your Hansaria Book sign-in code",
    text: `Your Hansaria Book sign-in code is ${code}. It expires in five minutes and can be used once.`,
    html: renderBrandedEmail({
      eyebrow: "Secure sign-in",
      heading: "Your sign-in code",
      preheader: `Your Hansaria Book sign-in code is ${code}`,
      bodyHtml: [
        `<p style="margin:0 0 18px">Enter the code below to finish signing in to Hansaria Book.</p>`,
        `<div style="margin:0 0 18px;padding:18px 20px;background:${emailTheme.sapphireSoft};border:1px solid ${emailTheme.sapphireLine};border-radius:12px;text-align:center">`,
        `<div style="font-family:${emailTheme.fontHeading};font-size:34px;font-weight:600;letter-spacing:10px;color:${emailTheme.ink}">${code}</div>`,
        `</div>`,
        `<p style="margin:0">This code expires in five minutes and can be used once. If you did not request it, you can safely ignore this email.</p>`,
      ].join(""),
      footerHtml: "For your security, never share this code with anyone.",
    }),
  });
};

export const register = async (req, res) => {
  throw {
    statusCode: 403,
    message:
      "Self-registration is disabled. Ask your workspace administrator for an account.",
  };
};

export const requestOtp = async (req, res) => {
  const email = normalizeEmail(req.body?.email);
  if (!email || !isValidEmail(email)) {
    throw { statusCode: 400, message: "A valid email is required" };
  }

  let user = await User.findOne({ email, isActive: true }).select("-password");
  if (!user || (user.role === "employee" && !user.employeeId)) {
    user = (await provisionEmployeeLoginByEmail(email)) ?? user;
  }
  if (!user) {
    throw { statusCode: 401, message: "No active account matches this email" };
  }
  if (!supportsEmailOtpLogin(user.role)) {
    throw {
      statusCode: 403,
      message: "This account cannot sign in using email OTP",
    };
  }
  if (isConfiguredDemoAdmin(user)) {
    res.status(200).json({
      success: true,
      data: {
        message: "Use the development demo OTP shown on this sign-in page.",
      },
    });
    return;
  }

  const otp = String(crypto.randomInt(100000, 1000000));
  const expiresAt = new Date(Date.now() + otpTtlMs);
  const challenge = await LoginOtp.findOneAndUpdate(
    { email },
    { $set: { codeHash: hashOtp(otp), expiresAt, failedAttempts: 0 } },
    { new: true, upsert: true, setDefaultsOnInsert: true },
  );
  try {
    await sendOtpEmail(email, otp);
  } catch (error) {
    await LoginOtp.deleteOne({ _id: challenge._id });
    throw error;
  }

  res.status(200).json({
    success: true,
    data: { message: "An OTP has been sent to your email." },
  });
};

export const loginWithOtp = async (req, res) => {
  const email = normalizeEmail(req.body?.email);
  const otp = String(req.body?.otp ?? "");

  if (!email || !isValidEmail(email) || !/^\d{6}$/.test(otp)) {
    throw {
      statusCode: 400,
      message: "A valid email and six-digit OTP are required",
    };
  }

  const user = await User.findOne({ email, isActive: true }).select(
    "-password",
  );
  if (!user) {
    throw { statusCode: 401, message: "Invalid email or OTP" };
  }
  if (!supportsEmailOtpLogin(user.role)) {
    throw {
      statusCode: 403,
      message: "This account cannot sign in using email OTP",
    };
  }
  const demoAdminOtp = getDemoAdminOtp();
  if (
    demoAdminOtp &&
    isConfiguredDemoAdmin(user) &&
    otp === demoAdminOtp.otp
  ) {
    const session = await createAuthSession(user, res);
    res.status(200).json({
      success: true,
      data: {
        token: session.token,
        user: buildUserPayload(user, session.activeTenantId),
      },
    });
    return;
  }

  const challenge = await LoginOtp.findOne({ email }).select(
    "codeHash expiresAt failedAttempts",
  );
  if (!challenge || challenge.expiresAt.getTime() < Date.now()) {
    await LoginOtp.deleteOne({ email, expiresAt: { $lte: new Date() } });
    throw { statusCode: 401, message: "OTP expired. Request a new one." };
  }
  if (challenge.failedAttempts >= maxOtpAttempts) {
    throw {
      statusCode: 429,
      message: "Too many incorrect codes. Request a new OTP.",
    };
  }
  if (!matchesOtp(challenge.codeHash, otp)) {
    const attempt = await LoginOtp.updateOne(
      {
        _id: challenge._id,
        failedAttempts: { $lt: maxOtpAttempts },
        expiresAt: { $gt: new Date() },
      },
      { $inc: { failedAttempts: 1 } },
    );
    if (attempt.modifiedCount !== 1) {
      throw {
        statusCode: 429,
        message: "Too many incorrect codes. Request a new OTP.",
      };
    }
    throw { statusCode: 401, message: "Invalid email or OTP" };
  }

  const consumed = await LoginOtp.deleteOne({
    _id: challenge._id,
    codeHash: hashOtp(otp),
    failedAttempts: { $lt: maxOtpAttempts },
    expiresAt: { $gt: new Date() },
  });
  if (consumed.deletedCount !== 1) {
    throw {
      statusCode: 401,
      message: "This OTP has expired or has already been used",
    };
  }
  const session = await createAuthSession(user, res);
  res.status(200).json({
    success: true,
    data: {
      token: session.token,
      user: buildUserPayload(user, session.activeTenantId),
    },
  });
};

export const login = async (req, res) => {
  const email = normalizeEmail(req.body?.email);
  const password = req.body?.password;
  if (
    !email ||
    !isValidEmail(email) ||
    typeof password !== "string" ||
    password.length === 0 ||
    password.length > 1024
  ) {
    throw {
      statusCode: 400,
      message: "A valid email and password are required",
    };
  }

  const user = await User.findOne({ email, isActive: true });
  if (!user) {
    throw { statusCode: 401, message: "Invalid email or password" };
  }
  if (user.role !== "superadmin") {
    throw {
      statusCode: 403,
      message: "Admin and employee accounts must sign in with email OTP.",
    };
  }

  const isMatch = await bcrypt.compare(password, user.password);
  if (!isMatch) {
    throw { statusCode: 401, message: "Invalid email or password" };
  }

  const session = await createAuthSession(user, res);
  res.status(200).json({
    success: true,
    data: {
      token: session.token,
      user: buildUserPayload(user, session.activeTenantId),
    },
  });
};

export const logout = async (req, res) => {
  await revokeAuthSession(req, res);
  res.status(200).json({ success: true, message: "Logged out successfully" });
};

export const refresh = async (req, res) => {
  const session = await refreshAuthSession(req, res);
  res
    .status(200)
    .json({
      success: true,
      data: {
        token: session.token,
        user: buildUserPayload(session.user, session.activeTenantId),
      },
    });
};

export const getMe = async (req, res) => {
  const user = await User.findById(req.user.userId).select("-password");
  if (!user) {
    throw { statusCode: 404, message: "User not found" };
  }
  res.status(200).json({
    success: true,
    data: buildUserPayload(user, req.user.tenantId),
  });
};

export const getAssignedCompanies = async (req, res) => {
  const user = await User.findOne({
    _id: req.user.userId,
    isActive: true,
  }).select("role tenantId tenantIds");
  if (!user || !["admin", "hr", "employee"].includes(user.role)) {
    throw { statusCode: 403, message: "Company access is not available" };
  }
  const tenantIds =
    user.role === "hr"
      ? normalizeHrTenantIds(user)
      : user.role === "admin"
        ? await getAdminManagedTenantIds(user)
        : user.tenantId
          ? [user.tenantId]
          : [];
  const companies = await Tenant.find({
    _id: { $in: tenantIds },
    isActive: true,
    ...tenantAccessFilter(),
  })
    .select("_id name")
    .sort({ name: 1 })
    .lean();
  res.status(200).json({
    success: true,
    data: {
      currentTenantId: req.user.tenantId,
      items: companies.map((company) => ({
        id: company._id.toString(),
        name: company.name,
      })),
    },
  });
};

export const switchAssignedCompany = async (req, res) => {
  const tenantId = req.body?.tenantId;
  if (typeof tenantId !== "string" || !mongoose.isValidObjectId(tenantId)) {
    throw { statusCode: 400, message: "A valid company ID is required" };
  }
  const session = await switchAuthSessionTenant(
    req,
    new mongoose.Types.ObjectId(tenantId).toString(),
  );
  res.status(200).json({
    success: true,
    data: {
      token: session.token,
      user: buildUserPayload(session.user, session.activeTenantId),
    },
  });
};

export const getDemoCredentials = async (req, res) => {
  if (process.env.NODE_ENV === "production") {
    throw {
      statusCode: 403,
      message: "Demo credentials are not available in production",
    };
  }
  const demoUsers = await User.find({ isDemo: true }).select(
    "email demoPassword role",
  );
  const demoAdminOtp = getDemoAdminOtp();
  const credentials = demoUsers.map((u) => ({
    role: u.role,
    email: u.email,
    password: u.demoPassword,
    ...(demoAdminOtp &&
    u.role === "admin" &&
    u.email === demoAdminOtp.email
      ? { otp: demoAdminOtp.otp }
      : {}),
    description: `Demo ${u.role} account`,
  }));
  res.status(200).json({ success: true, data: credentials });
};
