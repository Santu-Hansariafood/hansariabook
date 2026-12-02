import Employee from "../models/Employee";

const timeZone = "Asia/Kolkata";
const dayMs = 24 * 60 * 60 * 1000;

const getIndiaDateParts = (date: Date) => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const values = Object.fromEntries(
    parts.map((part) => [part.type, part.value]),
  );
  return {
    year: Number(values.year),
    month: Number(values.month),
    day: Number(values.day),
  };
};

const dateOnly = (year: number, month: number, day: number) =>
  new Date(Date.UTC(year, month - 1, day));

export const getNextBirthday = (dateOfBirth: Date, now = new Date()) => {
  const birthday = getIndiaDateParts(dateOfBirth);
  const today = getIndiaDateParts(now);
  const todayDate = dateOnly(today.year, today.month, today.day);
  let nextDate = dateOnly(today.year, birthday.month, birthday.day);
  if (nextDate < todayDate) {
    nextDate = dateOnly(today.year + 1, birthday.month, birthday.day);
  }
  const daysUntil = Math.round(
    (nextDate.getTime() - todayDate.getTime()) / dayMs,
  );
  return {
    date: nextDate.toISOString().slice(0, 10),
    daysUntil,
  };
};

export const getUpcomingBirthdays = async (
  tenantId: string,
  now = new Date(),
) => {
  const employees = await Employee.find({
    tenantId,
    isActive: true,
    status: "ACTIVE",
    dateOfBirth: { $type: "date" },
  })
    .select("name dateOfBirth")
    .lean();

  return employees
    .flatMap((employee) => {
      if (!employee.dateOfBirth) return [];
      const birthday = getNextBirthday(employee.dateOfBirth, now);
      return birthday.daysUntil <= 7
        ? [{ name: employee.name, ...birthday }]
        : [];
    })
    .sort(
      (left, right) =>
        left.daysUntil - right.daysUntil || left.name.localeCompare(right.name),
    )
    .slice(0, 10);
};
