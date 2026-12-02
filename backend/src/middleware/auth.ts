import { isValidRole, verifyAccessToken } from "../services/authSessionService";
import User from "../models/User";
import Tenant from "../models/Tenant";
import { isAdminManagedTenant } from "../utils/adminTenantAccess";
import { normalizeHrTenantIds } from "../utils/hrTenantAssignments";
import { getAssignedEmployeeIds } from "../utils/hrEmployeeAccess";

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
  if (req.user.role === "hr" && !isCompanySelectionRoute) {
    const [user, tenant] = await Promise.all([
      User.findOne({
        _id: req.user.userId,
        role: "hr",
        isActive: true,
      }).select("tenantId tenantIds employeeAssignments"),
      req.user.tenantId
        ? Tenant.exists({ _id: req.user.tenantId, isActive: true })
        : Promise.resolve(null),
    ]);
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
    const [user, tenant] = await Promise.all([
      User.findOne({
        _id: req.user.userId,
        role: "admin",
        isActive: true,
      }).select("_id tenantId"),
      req.user.tenantId
        ? Tenant.findOne({ _id: req.user.tenantId, isActive: true }).select(
            "_id createdBy",
          )
        : Promise.resolve(null),
    ]);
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
