export interface OvertimeEntryInput {
  startTime: string;
  endTime: string;
  minutes: number;
  description: string;
}

const timePattern = /^([01]\d|2[0-3]):([0-5]\d)$/;
const minutesFromTime = (time: string) => {
  const [, hours, minutes] = time.match(timePattern)!;
  return Number(hours) * 60 + Number(minutes);
};

export const normalizeOvertimeEntries = (
  value: unknown,
): OvertimeEntryInput[] => {
  if (!Array.isArray(value) || value.length < 1 || value.length > 20) {
    throw {
      statusCode: 400,
      message: "Submit between 1 and 20 overtime entries at a time",
    };
  }

  const entries = value.map((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      throw {
        statusCode: 400,
        message: "Each overtime entry must be an object",
      };
    }
    const entry = item as Record<string, unknown>;
    if (
      typeof entry.startTime !== "string" ||
      !timePattern.test(entry.startTime)
    ) {
      throw {
        statusCode: 400,
        message: "Enter a valid start time for every overtime entry",
      };
    }
    if (typeof entry.endTime !== "string" || !timePattern.test(entry.endTime)) {
      throw {
        statusCode: 400,
        message: "Enter a valid end time for every overtime entry",
      };
    }
    const startMinutes = minutesFromTime(entry.startTime);
    const endMinutes = minutesFromTime(entry.endTime);
    if (endMinutes <= startMinutes) {
      throw {
        statusCode: 400,
        message: "Overtime must end later on the same day that it starts",
      };
    }
    if (typeof entry.description !== "string") {
      throw {
        statusCode: 400,
        message: "Add a description for every overtime entry",
      };
    }
    const description = entry.description.trim();
    if (description.length < 3 || description.length > 300) {
      throw {
        statusCode: 400,
        message: "Overtime descriptions must be between 3 and 300 characters",
      };
    }
    return {
      startTime: entry.startTime,
      endTime: entry.endTime,
      minutes: endMinutes - startMinutes,
      description,
    };
  });

  if (hasOverlappingOvertimeEntries(entries)) {
    throw {
      statusCode: 400,
      message: "Overtime entries in the same timesheet cannot overlap",
    };
  }
  return entries;
};

export const hasOverlappingOvertimeEntries = (
  entries: OvertimeEntryInput[],
) => {
  const orderedEntries = [...entries].sort((first, second) =>
    first.startTime.localeCompare(second.startTime),
  );
  let latestEnd = -1;
  for (const entry of orderedEntries) {
    const start = minutesFromTime(entry.startTime);
    if (start < latestEnd) return true;
    latestEnd = Math.max(latestEnd, minutesFromTime(entry.endTime));
  }
  return false;
};
