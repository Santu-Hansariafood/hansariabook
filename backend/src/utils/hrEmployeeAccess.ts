export const getAssignedEmployeeIds = (user, tenantId?: string) => {
  if (user?.role !== "hr" || !tenantId) return [];
  const assignments = user.employeeAssignments;
  const ids =
    assignments instanceof Map
      ? assignments.get(tenantId)
      : assignments?.[tenantId];
  return Array.isArray(ids)
    ? [...new Set(ids.map((id) => String(id)))]
    : [];
};

export const employeeAssignmentFilter = (user, field = "employeeId") =>
  user?.role === "hr"
    ? { [field]: { $in: Array.isArray(user.employeeIds) ? user.employeeIds : [] } }
    : {};

export const canAccessEmployee = (user, employeeId) => {
  if (user?.role === "admin") return true;
  if (user?.role === "hr") {
    return (
      Array.isArray(user.employeeIds) &&
      user.employeeIds.includes(String(employeeId))
    );
  }
  return user?.role === "employee" && String(user.employeeId) === String(employeeId);
};

export const assertEmployeeAccess = (user, employeeId) => {
  if (user?.role === "hr" && !canAccessEmployee(user, employeeId)) {
    throw { statusCode: 404, message: "Employee record not found" };
  }
};

export const assertEmployeeRecordAccess = (user, record, field = "employeeId") => {
  if (record && user?.role === "hr") {
    assertEmployeeAccess(user, record[field]);
  }
};
