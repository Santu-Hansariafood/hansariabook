import mongoose from "mongoose";
import Holiday from "../models/Holiday";
import { getIndiaCalendarDateParts } from "./businessTime";

export type NonWorkingDay = {
  type: "SUNDAY" | "HOLIDAY";
  name: string;
};

export const getIndiaDateOnlyString = (date: Date) => {
  const { year, month, day } = getIndiaCalendarDateParts(date);
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
};

export const isIndiaSunday = (date: Date) => {
  const { year, month, day } = getIndiaCalendarDateParts(date);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay() === 0;
};

export const getNonWorkingDay = async (
  tenantId: mongoose.Types.ObjectId | string,
  date: Date,
): Promise<NonWorkingDay | null> => {
  const dateString = getIndiaDateOnlyString(date);
  const holiday = await Holiday.findOne({
    tenantId,
    date: dateString,
  })
    .select("name")
    .lean();

  if (holiday) {
    return { type: "HOLIDAY", name: holiday.name };
  }
  if (isIndiaSunday(date)) {
    return { type: "SUNDAY", name: "Sunday" };
  }
  return null;
};

export const assertPunchAllowed = async (
  tenantId: mongoose.Types.ObjectId | string,
  date: Date,
) => {
  const nonWorkingDay = await getNonWorkingDay(tenantId, date);
  if (!nonWorkingDay) return;

  throw {
    statusCode: 409,
    message:
      nonWorkingDay.type === "HOLIDAY"
        ? `${nonWorkingDay.name} is a holiday. Punch in and punch out are not allowed.`
        : "Sunday is a holiday. Punch in and punch out are not allowed.",
  };
};
