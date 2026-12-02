export const normalizeCarryForwardSettings = (
  enabledValue: unknown,
  maxDaysValue: unknown,
) => {
  const enabled = enabledValue ?? false;
  const maxDays = maxDaysValue ?? 0;
  if (typeof enabled !== "boolean") {
    throw {
      statusCode: 400,
      message: "Carry-forward enabled must be true or false",
    };
  }
  if (
    typeof maxDays !== "number" ||
    !Number.isFinite(maxDays) ||
    maxDays < 0 ||
    maxDays > 365
  ) {
    throw {
      statusCode: 400,
      message: "Maximum carry-forward days must be between 0 and 365",
    };
  }
  if (enabled && maxDays <= 0) {
    throw {
      statusCode: 400,
      message: "Set a maximum carry-forward amount greater than zero",
    };
  }
  return { carryForwardEnabled: enabled, maxCarryForwardDays: maxDays };
};

export const calculateCarryForwardDays = (
  previousRemaining: number,
  enabled: boolean,
  maxDays: number,
) => {
  if (!enabled || !Number.isFinite(previousRemaining) || previousRemaining <= 0) {
    return 0;
  }
  return Math.min(previousRemaining, maxDays);
};

export const calculateLeaveRemaining = (
  allotted: number,
  carryForwarded: number,
  used: number,
) => allotted + carryForwarded - used;

export const requireSufficientLeaveBalance = <T extends { remaining: number }>(
  balance: T | null,
  requestedDays: number,
) => {
  if (!balance) {
    throw {
      statusCode: 400,
      message: "Annual leave has not been assigned for this year and leave type",
    };
  }
  if (balance.remaining < requestedDays) {
    throw {
      statusCode: 400,
      message: "Insufficient leave balance for the requested days",
    };
  }
  return balance;
};
