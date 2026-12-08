type TenantAccessRecord = {
  accessConfigured?: boolean;
  accessExpiresAt?: Date | string | null;
};

export const isTenantAccessAllowed = (
  tenant: TenantAccessRecord,
  now = new Date(),
) => {
  if (tenant.accessConfigured === false) return false;
  if (!tenant.accessExpiresAt) return true;
  const expiresAt = new Date(tenant.accessExpiresAt).getTime();
  return Number.isFinite(expiresAt) && expiresAt > now.getTime();
};

export const tenantAccessFilter = (now = new Date()) => ({
  $and: [
    { accessConfigured: { $ne: false } },
    {
      $or: [
        { accessExpiresAt: { $exists: false } },
        { accessExpiresAt: null },
        { accessExpiresAt: { $gt: now } },
      ],
    },
  ],
});

export const getTenantAccessDenialMessage = (
  tenant: TenantAccessRecord,
  now = new Date(),
) => {
  if (tenant.accessConfigured === false) {
    return "This company is waiting for Super Admin to configure access.";
  }
  if (
    tenant.accessExpiresAt &&
    !isTenantAccessAllowed(tenant, now)
  ) {
    return "This company's access has expired. Contact Super Admin.";
  }
  return "This company is not available. Contact Super Admin.";
};
