import {
  getShiftReminderConfiguration,
  removeShiftReminderSubscription,
  saveShiftReminderSubscription,
} from "../services/shiftReminderService";

const requireEmployee = (req) => {
  if (req.user.role !== "employee" || !req.user.employeeId) {
    throw {
      statusCode: 403,
      message: "Shift reminders are available only to linked employees",
    };
  }
  return req.user.employeeId;
};

export const getShiftReminderConfig = (req, res) => {
  requireEmployee(req);
  res.status(200).json({ success: true, data: getShiftReminderConfiguration() });
};

export const saveShiftReminder = async (req, res) => {
  const employeeId = requireEmployee(req);
  await saveShiftReminderSubscription(
    req.user.tenantId,
    employeeId,
    req.body?.subscription,
  );
  res.status(200).json({ success: true, message: "Shift reminders enabled" });
};

export const deleteShiftReminder = async (req, res) => {
  const employeeId = requireEmployee(req);
  await removeShiftReminderSubscription(
    req.user.tenantId,
    employeeId,
    req.body?.endpoint,
  );
  res.status(200).json({ success: true, message: "Shift reminders disabled" });
};
