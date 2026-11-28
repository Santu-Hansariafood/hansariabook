const indiaOffsetMinutes = 330;

export const getIndiaCalendarDateParts = (date: Date) => {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  return {
    year: Number(parts.find((part) => part.type === "year")?.value),
    month: Number(parts.find((part) => part.type === "month")?.value),
    day: Number(parts.find((part) => part.type === "day")?.value),
  };
};

export const getIndiaBusinessDate = (date = new Date()) => {
  const { year, month, day } = getIndiaCalendarDateParts(date);
  return new Date(year, month - 1, day);
};

export const getIndiaCalendarMonthRange = (date: Date) => {
  const { year, month } = getIndiaCalendarDateParts(date);
  return {
    year,
    month,
    start: new Date(year, month - 1, 1),
    end: new Date(year, month, 1),
  };
};

export const getIndiaShiftStart = (date: Date, shiftStartTime: string) => {
  const { year, month, day } = getIndiaCalendarDateParts(date);
  const [hours, minutes] = shiftStartTime.split(":").map(Number);
  const utcTime = Date.UTC(year, month - 1, day, hours, minutes);
  return new Date(utcTime - indiaOffsetMinutes * 60 * 1000);
};
