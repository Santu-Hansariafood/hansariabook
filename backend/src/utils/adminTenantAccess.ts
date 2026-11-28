import Tenant from "../models/Tenant";

type IdLike = { toString(): string } | string;

type AdminUserIdentity = {
  tenantId?: IdLike;
} & ({ _id: IdLike } | { userId: IdLike });

type TenantIdentity = {
  _id: IdLike;
  createdBy?: IdLike;
};

const getAdminId = (user: AdminUserIdentity) =>
  "_id" in user ? user._id.toString() : user.userId.toString();

export const isAdminManagedTenant = (
  user: AdminUserIdentity,
  tenant: TenantIdentity,
) => {
  const tenantId = tenant._id.toString();
  const adminId = getAdminId(user);
  return (
    tenantId === user.tenantId?.toString() ||
    tenant.createdBy?.toString() === adminId
  );
};

export const buildAdminManagedTenantFilter = (
  userId: string,
  primaryTenantId?: string,
) => ({
  $or: [
    ...(primaryTenantId ? [{ _id: primaryTenantId }] : []),
    { createdBy: userId },
  ],
});

export const getAdminManagedTenantIds = async (
  user: AdminUserIdentity,
): Promise<string[]> => {
  const userId = getAdminId(user);
  const tenants = await Tenant.find(
    buildAdminManagedTenantFilter(userId, user.tenantId?.toString()),
  )
    .select("_id")
    .lean();
  return [...new Set(tenants.map((tenant) => tenant._id.toString()))];
};
