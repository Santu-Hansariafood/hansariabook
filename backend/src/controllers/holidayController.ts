import Holiday from "../models/Holiday";
import { isValidDateOnly } from "../utils/holidayValidation";

const getIndiaDate = (date: Date) => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const values = Object.fromEntries(
    parts.map((part) => [part.type, part.value]),
  );
  return `${values.year}-${values.month}-${values.day}`;
};

const getRequestedYear = (value: unknown, fallback: number) => {
  if (value === undefined) return fallback;
  if (typeof value !== "string" || !/^\d{4}$/.test(value)) {
    throw {
      statusCode: 400,
      message: "year must be a four-digit calendar year",
    };
  }
  const year = Number(value);
  if (year < 1900 || year > 9999) {
    throw { statusCode: 400, message: "year must be between 1900 and 9999" };
  }
  return year;
};

export const getHolidaySummary = async (req, res) => {
  const today = getIndiaDate(new Date());
  const year = Number(today.slice(0, 4));
  const [remainingCount, upcoming] = await Promise.all([
    Holiday.countDocuments({
      tenantId: req.user.tenantId,
      date: { $gte: today, $lte: `${year}-12-31` },
    }),
    Holiday.find({
      tenantId: req.user.tenantId,
      date: { $gte: today },
    })
      .select("_id name date")
      .sort({ date: 1 })
      .limit(5)
      .lean(),
  ]);
  res
    .status(200)
    .json({ success: true, data: { year, remainingCount, upcoming } });
};

export const listHolidays = async (req, res) => {
  const filter = { tenantId: req.user.tenantId };
  if (req.query.year !== undefined) {
    const currentYear = Number(getIndiaDate(new Date()).slice(0, 4));
    const year = getRequestedYear(req.query.year, currentYear);
    Object.assign(filter, {
      date: { $gte: `${year}-01-01`, $lte: `${year}-12-31` },
    });
  }
  const items = await Holiday.find(filter).sort({ date: 1 }).lean();
  res.status(200).json({ success: true, data: { items } });
};

const validateHolidayInput = (body) => {
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  if (!name || name.length > 120) {
    throw {
      statusCode: 400,
      message: "Holiday name is required and must be 120 characters or fewer",
    };
  }
  if (!isValidDateOnly(body?.date)) {
    throw {
      statusCode: 400,
      message: "date must be a valid calendar date in YYYY-MM-DD format",
    };
  }
  return { name, date: body.date };
};

const isDuplicateHoliday = (error) => error?.code === 11000;

export const createHoliday = async (req, res) => {
  const { name, date } = validateHolidayInput(req.body);
  try {
    const holiday = await Holiday.create({
      tenantId: req.user.tenantId,
      name,
      date,
      createdBy: req.user.userId,
    });
    res.status(201).json({ success: true, data: holiday });
  } catch (error) {
    if (isDuplicateHoliday(error))
      throw {
        statusCode: 409,
        message: "A holiday is already configured for that date",
      };
    throw error;
  }
};

export const updateHoliday = async (req, res) => {
  const { name, date } = validateHolidayInput(req.body);
  try {
    const holiday = await Holiday.findOneAndUpdate(
      { _id: req.params.id, tenantId: req.user.tenantId },
      { $set: { name, date, updatedBy: req.user.userId } },
      { new: true, runValidators: true },
    );
    if (!holiday) throw { statusCode: 404, message: "Holiday not found" };
    res.status(200).json({ success: true, data: holiday });
  } catch (error) {
    if (isDuplicateHoliday(error))
      throw {
        statusCode: 409,
        message: "A holiday is already configured for that date",
      };
    throw error;
  }
};

export const deleteHoliday = async (req, res) => {
  const result = await Holiday.deleteOne({
    _id: req.params.id,
    tenantId: req.user.tenantId,
  });
  if (!result.deletedCount)
    throw { statusCode: 404, message: "Holiday not found" };
  res
    .status(200)
    .json({ success: true, message: "Holiday removed successfully" });
};
