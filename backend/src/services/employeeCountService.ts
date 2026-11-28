import Tenant from "../models/Tenant";

export const incrementActiveEmployeeCount = async (tenantId) => {
  const tenant = await Tenant.findOneAndUpdate(
    {
      _id: tenantId,
      isActive: true,
    },
    { $inc: { activeEmployeeCount: 1 } },
    { new: true },
  );
  if (tenant) return tenant;

  throw {
    statusCode: 403,
    message: "This workspace is inactive or not configured for employee creation",
  };
};

export const decrementActiveEmployeeCount = async (tenantId) => {
  await Tenant.updateOne(
    { _id: tenantId, activeEmployeeCount: { $gt: 0 } },
    { $inc: { activeEmployeeCount: -1 } },
  );
};
