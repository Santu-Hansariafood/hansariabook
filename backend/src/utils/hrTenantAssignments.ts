type TenantIdLike = string | { toString(): string };

type HrAssignmentRecord = {
  tenantId?: TenantIdLike;
  tenantIds?: TenantIdLike[];
};

export const normalizeHrTenantIds = ({
  tenantId,
  tenantIds,
}: HrAssignmentRecord): string[] => {
  const primaryTenantId = tenantId?.toString();
  const assignedTenantIds = Array.isArray(tenantIds) && tenantIds.length > 0
    ? tenantIds.map((id) => id.toString())
    : primaryTenantId
      ? [primaryTenantId]
      : [];
  return [...new Set(assignedTenantIds)];
};

export const updateHrTenantAssignments = (
  user: HrAssignmentRecord,
  targetTenantId: string,
  shouldBeAssigned: boolean,
) => {
  const currentTenantIds = normalizeHrTenantIds(user);
  const nextTenantIds = shouldBeAssigned
    ? currentTenantIds.includes(targetTenantId)
      ? currentTenantIds
      : [...currentTenantIds, targetTenantId]
    : currentTenantIds.filter((id) => id !== targetTenantId);
  if (nextTenantIds.length === 0) return null;

  const primaryTenantId = user.tenantId?.toString();
  return {
    tenantIds: nextTenantIds,
    tenantId:
      primaryTenantId && nextTenantIds.includes(primaryTenantId)
        ? primaryTenantId
        : nextTenantIds[0],
  };
};
