import Tenant from "../models/Tenant";
import {
  getTenantAccessDenialMessage,
  isTenantAccessAllowed,
  tenantAccessFilter,
} from "./tenantAccessService";

export const hasEmployeeCapacity = (
  activeEmployeeCount: number,
  employeeLimit?: number | null,
) => employeeLimit == null || activeEmployeeCount < employeeLimit;

export const incrementActiveEmployeeCount = async (tenantId) => {
  const now = new Date();
  const tenant = await Tenant.findOneAndUpdate(
    {
      _id: tenantId,
      isActive: true,
      $and: [
        tenantAccessFilter(now),
        {
          $or: [
            { employeeLimit: { $exists: false } },
            { employeeLimit: null },
            {
              $expr: {
                $lt: [
                  { $ifNull: ["$activeEmployeeCount", 0] },
                  "$employeeLimit",
                ],
              },
            },
          ],
        },
      ],
    },
    { $inc: { activeEmployeeCount: 1 } },
    { new: true },
  );
  if (tenant) return tenant;

  const currentTenant = await Tenant.findById(tenantId)
    .select(
      "isActive accessConfigured accessExpiresAt activeEmployeeCount employeeLimit",
    )
    .lean();
  if (!currentTenant || !currentTenant.isActive) {
    throw {
      statusCode: 403,
      message: "This workspace is inactive or not configured for employee creation",
    };
  }
  if (!isTenantAccessAllowed(currentTenant, now)) {
    throw {
      statusCode: 403,
      message: getTenantAccessDenialMessage(currentTenant, now),
    };
  }
  if (
    !hasEmployeeCapacity(
      currentTenant.activeEmployeeCount ?? 0,
      currentTenant.employeeLimit,
    )
  ) {
    throw {
      statusCode: 403,
      message: "This company has reached its employee limit. Contact Super Admin.",
    };
  }
  throw {
    statusCode: 409,
    message: "Employee capacity changed. Please retry.",
  };
};

export const decrementActiveEmployeeCount = async (tenantId) => {
  await Tenant.updateOne(
    { _id: tenantId, activeEmployeeCount: { $gt: 0 } },
    { $inc: { activeEmployeeCount: -1 } },
  );
};
