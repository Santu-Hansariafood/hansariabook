import crypto from "node:crypto";
import type { Request, Response } from "express";
import jwt, { type JwtPayload } from "jsonwebtoken";
import AuthSession from "../models/AuthSession";
import Tenant from "../models/Tenant";
import User from "../models/User";
import { getAdminManagedTenantIds } from "../utils/adminTenantAccess";
import { normalizeHrTenantIds } from "../utils/hrTenantAssignments";
import {
  getTenantAccessDenialMessage,
  isTenantAccessAllowed,
} from "./tenantAccessService";

const sessionCookieName = "hansaria_refresh";
const sessionDurationMs = 30 * 24 * 60 * 60 * 1000;
const jwtIssuer = "hansaria-one-api";
const jwtAudience = "hansaria-one-app";

type AuthenticatedRequest = Request & {
  user: {
    userId: string;
    tenantId?: string;
    role: string;
  };
};

const getJwtSecret = () => {
  const secret = process.env.JWT_SECRET;
  if (!secret || Buffer.byteLength(secret) < 32) {
    throw new Error(
      "JWT_SECRET must be configured with at least 32 bytes of cryptographically random data",
    );
  }
  return secret;
};

export const validateAuthConfiguration = () => {
  getJwtSecret();
};

const hashRefreshToken = (token: string) =>
  crypto.createHash("sha256").update(token).digest("hex");

const cookieOptions = (maxAge = sessionDurationMs) => ({
  httpOnly: true,
  secure:
    process.env.NODE_ENV === "production" ||
    process.env.AUTH_COOKIE_SAME_SITE === "none",
  sameSite:
    process.env.AUTH_COOKIE_SAME_SITE === "none"
      ? ("none" as const)
      : ("lax" as const),
  path: "/api/auth",
  maxAge,
});

export const readRefreshToken = (req: Request) => {
  const cookie = req.headers.cookie
    ?.split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${sessionCookieName}=`));
  if (!cookie) return "";
  return cookie.slice(sessionCookieName.length + 1);
};

export const clearRefreshCookie = (res: Response) => {
  const { maxAge: _maxAge, ...options } = cookieOptions();
  res.clearCookie(sessionCookieName, options);
};

const setRefreshCookie = (
  res: Response,
  token: string,
  expiresAt: Date,
) => {
  res.cookie(
    sessionCookieName,
    token,
    cookieOptions(Math.max(0, expiresAt.getTime() - Date.now())),
  );
};

const createAccessToken = (user, tenantId = user.tenantId) =>
  jwt.sign(
    {
      tenantId: tenantId?.toString() ?? null,
      employeeId: user.employeeId?.toString() ?? null,
      role: user.role,
      tokenType: "access",
    },
    getJwtSecret(),
    {
      algorithm: "HS256",
      subject: user._id.toString(),
      issuer: jwtIssuer,
      audience: jwtAudience,
      expiresIn: "15m",
    },
  );

const createRefreshToken = () => crypto.randomBytes(48).toString("base64url");

const getAssignedTenantIds = async (user) => {
  if (user.role === "admin") {
    return getAdminManagedTenantIds(user);
  }
  if (user.role !== "hr") {
    return user.tenantId ? [user.tenantId.toString()] : [];
  }
  return normalizeHrTenantIds(user);
};

const getActiveTenantId = async (user, preferredTenantId?: unknown) => {
  if (user.role === "superadmin") return undefined;
  const assignedTenantIds = await getAssignedTenantIds(user);
  const preferred = preferredTenantId?.toString();
  const primaryTenantId = user.tenantId?.toString();
  const candidateTenantIds = [
    ...(preferred && assignedTenantIds.includes(preferred) ? [preferred] : []),
    ...(primaryTenantId && assignedTenantIds.includes(primaryTenantId)
      ? [primaryTenantId]
      : []),
    ...assignedTenantIds,
  ];
  const orderedCandidates = [...new Set(candidateTenantIds)];
  const activeTenants = await Tenant.find({
    _id: { $in: orderedCandidates },
    isActive: true,
  })
    .select("_id accessConfigured accessExpiresAt")
    .lean();
  const activeTenantId = orderedCandidates.find((tenantId) =>
    activeTenants.some(
      (tenant) =>
        tenant._id.toString() === tenantId && isTenantAccessAllowed(tenant),
    ),
  );
  if (activeTenantId) return activeTenantId;
  const denialTenant = activeTenants.find((tenant) => tenant.accessConfigured === false) ??
    activeTenants.find((tenant) => tenant.accessExpiresAt);
  if (denialTenant) {
    throw {
      statusCode: 403,
      message: getTenantAccessDenialMessage(denialTenant),
    };
  }
  throw {
    statusCode: 403,
    message: "This account is not assigned to an active company",
  };
};

export const createAuthSession = async (user, res: Response) => {
  const activeTenantId = await getActiveTenantId(user);
  const refreshToken = createRefreshToken();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + sessionDurationMs);
  await AuthSession.create({
    userId: user._id,
    ...(activeTenantId && { activeTenantId }),
    refreshTokenHash: hashRefreshToken(refreshToken),
    expiresAt,
    lastUsedAt: now,
  });
  setRefreshCookie(res, refreshToken, expiresAt);
  return {
    token: createAccessToken(user, activeTenantId),
    activeTenantId,
  };
};

export const refreshAuthSession = async (req: Request, res: Response) => {
  const oldRefreshToken = readRefreshToken(req);
  if (!oldRefreshToken) {
    const bearer = req.headers.authorization;
    if (bearer?.startsWith("Bearer ")) {
      let legacyAccessToken: JwtPayload | string | undefined;
      try {
        legacyAccessToken = verifyAccessToken(bearer.slice(7));
      } catch (error) {
        if (!(error instanceof jwt.JsonWebTokenError)) throw error;
      }
      if (legacyAccessToken && typeof legacyAccessToken !== "string") {
        const userId = legacyAccessToken.sub || legacyAccessToken.userId;
        const isSupportedToken =
          typeof userId === "string" &&
          isValidRole(legacyAccessToken.role) &&
          (legacyAccessToken.tokenType === undefined ||
            legacyAccessToken.tokenType === "access") &&
          (legacyAccessToken.tokenType === "access" ||
            typeof legacyAccessToken.userId === "string");
        if (isSupportedToken) {
          const user = await User.findOne({
            _id: userId,
            isActive: true,
          }).select("-password");
          if (user) {
            const created = await createAuthSession(user, res);
            return {
              token: created.token,
              user,
              activeTenantId: created.activeTenantId,
            };
          }
        }
      }
    }
    clearRefreshCookie(res);
    throw {
      statusCode: 401,
      message: "Your login session has expired. Please sign in again.",
    };
  }

  const oldTokenHash = hashRefreshToken(oldRefreshToken);
  const now = new Date();
  const session = await AuthSession.findOne({
    refreshTokenHash: oldTokenHash,
    expiresAt: { $gt: now },
  }).select("_id userId expiresAt activeTenantId");
  if (!session) {
    clearRefreshCookie(res);
    throw {
      statusCode: 401,
      message: "Your login session has expired. Please sign in again.",
    };
  }

  const user = await User.findOne({
    _id: session.userId,
    isActive: true,
  }).select("-password");
  if (!user) {
    await AuthSession.deleteOne({ _id: session._id });
    clearRefreshCookie(res);
    throw {
      statusCode: 401,
      message: "This account is inactive. Please contact your administrator.",
    };
  }
  const activeTenantId = await getActiveTenantId(
    user,
    session.activeTenantId ?? user.tenantId,
  );

  const nextRefreshToken = createRefreshToken();
  const updated = await AuthSession.updateOne(
    {
      _id: session._id,
      refreshTokenHash: oldTokenHash,
      expiresAt: { $gt: now },
    },
    {
      $set: {
        refreshTokenHash: hashRefreshToken(nextRefreshToken),
        lastUsedAt: now,
        ...(activeTenantId && { activeTenantId }),
      },
    },
  );
  if (updated.modifiedCount !== 1) {
    clearRefreshCookie(res);
    throw {
      statusCode: 401,
      message: "Your login session was renewed elsewhere. Please retry.",
    };
  }

  setRefreshCookie(res, nextRefreshToken, session.expiresAt);
  return {
    token: createAccessToken(user, activeTenantId),
    user,
    activeTenantId,
  };
};

export const switchAuthSessionTenant = async (
  req: AuthenticatedRequest,
  tenantId: string,
) => {
  const user = await User.findOne({
    _id: req.user.userId,
    isActive: true,
  }).select("-password");
  if (!user || !["hr", "admin"].includes(user.role)) {
    throw {
      statusCode: 403,
      message: "Only HR and company administrators can switch companies",
    };
  }
  const activeTenantId = await getActiveTenantId(user, tenantId);
  if (activeTenantId !== tenantId) {
    throw {
      statusCode: 403,
      message: "This account is not assigned to the selected company",
    };
  }
  const refreshToken = readRefreshToken(req);
  if (!refreshToken) {
    throw {
      statusCode: 401,
      message: "Your login session has expired. Please sign in again.",
    };
  }
  const session = await AuthSession.findOneAndUpdate(
    {
      userId: user._id,
      refreshTokenHash: hashRefreshToken(refreshToken),
      expiresAt: { $gt: new Date() },
    },
    { $set: { activeTenantId, lastUsedAt: new Date() } },
    { new: true },
  );
  if (!session) {
    throw {
      statusCode: 401,
      message: "Your login session has expired. Please sign in again.",
    };
  }
  return {
    token: createAccessToken(user, activeTenantId),
    user,
    activeTenantId,
  };
};

export const revokeAuthSession = async (req: Request, res: Response) => {
  const refreshToken = readRefreshToken(req);
  if (refreshToken) {
    await AuthSession.deleteOne({
      refreshTokenHash: hashRefreshToken(refreshToken),
    });
  }
  clearRefreshCookie(res);
};

export const verifyAccessToken = (token: string): JwtPayload | string => {
  const decoded = jwt.verify(token, getJwtSecret(), {
    algorithms: ["HS256"],
    clockTolerance: 5,
  });
  if (typeof decoded !== "string") {
    if (decoded.iss && decoded.iss !== jwtIssuer) {
      throw new jwt.JsonWebTokenError("Invalid token issuer");
    }
    if (
      decoded.aud &&
      decoded.aud !== jwtAudience &&
      !(Array.isArray(decoded.aud) && decoded.aud.includes(jwtAudience))
    ) {
      throw new jwt.JsonWebTokenError("Invalid token audience");
    }
  }
  return decoded;
};

export const isValidRole = (
  role: unknown,
): role is "superadmin" | "admin" | "hr" | "employee" =>
  role === "superadmin" ||
  role === "admin" ||
  role === "hr" ||
  role === "employee";
