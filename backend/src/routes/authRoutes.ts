import express from "express";
import crypto from "node:crypto";
import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import {
  register,
  login,
  loginWithOtp,
  requestOtp,
  logout,
  refresh,
  getMe,
  getDemoCredentials,
  getAssignedCompanies,
  switchAssignedCompany,
} from "../controllers/authController";
import { authenticate, authorize } from "../middleware/auth";
import { validateCookieRequestOrigin } from "../middleware/requestSecurity";

const router = express.Router();
const ipRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 2000,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => ipKeyGenerator(req.ip || "127.0.0.1"),
  handler: (_req, res) =>
    res.status(429).json({
      success: false,
      message:
        "Too many authentication requests from this network. Try again later.",
      statusCode: 429,
      requestId: res.locals.requestId,
    }),
});

const accountRateLimit = (max: number, message: string) =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => {
      const email =
        typeof req.body?.email === "string"
          ? req.body.email.trim().toLowerCase()
          : "";
      const identity = email
        ? crypto.createHash("sha256").update(email).digest("hex")
        : ipKeyGenerator(req.ip || "127.0.0.1");
      return `account:${identity}`;
    },
    handler: (_req, res) =>
      res.status(429).json({
        success: false,
        message,
        statusCode: 429,
        requestId: res.locals.requestId,
      }),
  });

const otpRequestLimiter = accountRateLimit(
  3,
  "Too many code requests. Try again in 15 minutes.",
);
const loginLimiter = accountRateLimit(
  10,
  "Too many sign-in attempts. Try again in 15 minutes.",
);

router.post("/register", ipRateLimit, register);
router.post("/request-otp", ipRateLimit, otpRequestLimiter, requestOtp);
router.post("/login-otp", ipRateLimit, loginLimiter, loginWithOtp);
router.post("/login", ipRateLimit, loginLimiter, login);
router.post("/logout", validateCookieRequestOrigin, logout);
router.post("/refresh", validateCookieRequestOrigin, refresh);
router.get("/me", authenticate, getMe);
router.get(
  "/companies",
  authenticate,
  authorize("admin", "hr", "employee"),
  getAssignedCompanies,
);
router.post(
  "/switch-company",
  authenticate,
  authorize("hr", "admin"),
  switchAssignedCompany,
);
router.get("/demo-credentials", getDemoCredentials);

export default router;
