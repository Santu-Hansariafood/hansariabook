import { isValidRole, verifyAccessToken } from "../services/authSessionService";
import User from "../models/User";
import Tenant from "../models/Tenant";
import { isAdminManagedTenant } from "../utils/adminTenantAccess";
import { normalizeHrTenantIds } from "../utils/hrTenantAssignments";
import { getAssignedEmployeeIds } from "../utils/hrEmployeeAccess";
import {
  getTenantAccessDenialMessage,
  isTenantAccessAllowed,
} from "../services/tenantAccessService";

export const authenticate = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    throw { statusCode: 401, message: "Authentication token is required" };
  }
  const token = authHeader.split(" ")[1];
  const decoded = verifyAccessToken(token);
  if (typeof decoded === "string") {
    throw { statusCode: 401, message: "Invalid authentication token" };
  }
  const userId = decoded.sub || decoded.userId;
  if (
    typeof userId !== "string" ||
    !isValidRole(decoded.role) ||
    (decoded.tokenType !== undefined && decoded.tokenType !== "access") ||
    (decoded.tokenType === undefined && typeof decoded.userId !== "string")
  ) {
    throw { statusCode: 401, message: "Invalid authentication token" };
  }
  req.user = {
    userId,
    tenantId:
      typeof decoded.tenantId === "string" ? decoded.tenantId : undefined,
    role: decoded.role,
    employeeId:
      typeof decoded.employeeId === "string" ? decoded.employeeId : undefined,
    employeeIds: [],
  };
  const isCompanySelectionRoute =
    req.baseUrl === "/api/auth" &&
    ["/companies", "/switch-company"].includes(req.path);
  const tenant =
    req.user.role !== "superadmin" &&
    !isCompanySelectionRoute &&
    req.user.tenantId
      ? await Tenant.findById(req.user.tenantId)
          .select("_id createdBy isActive accessConfigured accessExpiresAt")
          .lean()
      : null;
  if (req.user.role !== "superadmin" && !isCompanySelectionRoute) {
    if (!tenant || !tenant.isActive) {
      throw {
        statusCode: 403,
        message: "Your account is not assigned to an active company",
      };
    }
    if (!isTenantAccessAllowed(tenant)) {
      throw {
        statusCode: 403,
        message: getTenantAccessDenialMessage(tenant),
      };
    }
  }
  if (req.user.role === "hr" && !isCompanySelectionRoute) {
    const user = await User.findOne({
      _id: req.user.userId,
      role: "hr",
      isActive: true,
    }).select("tenantId tenantIds employeeAssignments");
    if (
      !user ||
      !tenant ||
      !req.user.tenantId ||
      !normalizeHrTenantIds(user).includes(req.user.tenantId)
    ) {
      throw {
        statusCode: 403,
        message: "Your HR account is not assigned to this company",
      };
    }
    req.user.employeeIds = getAssignedEmployeeIds(user, req.user.tenantId);
  }
  if (req.user.role === "admin" && !isCompanySelectionRoute) {
    const user = await User.findOne({
      _id: req.user.userId,
      role: "admin",
      isActive: true,
    }).select("_id tenantId");
    if (!user || !tenant || !isAdminManagedTenant(user, tenant)) {
      throw {
        statusCode: 403,
        message: "Your administrator account is not authorized for this company",
      };
    }
  }
  next();
};

export const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      throw {
        statusCode: 403,
        message: "You do not have permission to perform this action",
      };
    }
    next();
  };
};
