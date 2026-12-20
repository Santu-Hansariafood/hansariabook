import mongoose from "mongoose";
import AttendanceRecord from "../models/AttendanceRecord";
import Employee from "../models/Employee";
import EmployeeFaceProfile from "../models/EmployeeFaceProfile";
import OfficeLocation from "../models/OfficeLocation";
import PayrollRun from "../models/PayrollRun";
import * as attendanceService from "../services/attendanceService";
import * as attendanceAdminService from "../services/attendanceAdminService";
import { assertOfficeGeofence } from "../services/officeLocationService";
import {
  deleteAttendanceFaceImages,
  getAttendanceFaceImageUrl,
  uploadAttendanceFaceImage,
  verifyFaceProfiles,
} from "../services/faceProfileService";
import {
  consumeFaceChallenge,
  inspectFaceChallengeFrame,
  issueFaceChallenge,
  verifyFaceChallengeFrames,
} from "../services/faceVerificationService";
import {
  identifyFaceProfile,
  meetsFaceMatchThreshold,
} from "../services/faceVerificationRules";
import { readPagination } from "../utils/pagination";
import {
  assertEmployeeAccess,
  assertEmployeeRecordAccess,
  employeeAssignmentFilter,
} from "../utils/hrEmployeeAccess";
import {
  getIndiaBusinessDate,
  getIndiaCalendarDateParts,
} from "../utils/businessTime";
import { isValidDateOnly } from "../utils/holidayValidation";
import { requireEmployeeFacePunch } from "../utils/attendancePermissions";
import {
  assertAttendancePeriodIsEditable,
  isAttendancePeriodLocked,
} from "../services/attendanceLockService";
import {
  assertPunchAllowed,
  getNonWorkingDay,
} from "../utils/nonWorkingDay";
import { buildAttendanceRoutePoints } from "../utils/attendanceLocationHistory";
import {
  OFFICE_GEOFENCE_RADIUS_METERS,
  readGeoLocation,
} from "../utils/officeLocationRules";

const requireOwnEmployeeAttendance = (req, employeeId) => {
  if (req.user.role === "admin" || req.user.role === "hr") return;
  if (
    req.user.role !== "employee" ||
    !req.user.employeeId ||
    req.user.employeeId !== employeeId
  ) {
    throw {
      statusCode: 403,
      message:
        "Attendance can only be recorded for your linked employee account",
    };
  }
};

const addAttendanceFaceImageUrls = async (record) => {
  const [punchInFaceImageUrl, punchOutFaceImageUrl] = await Promise.all([
    record.punchInFaceImagePath
      ? getAttendanceFaceImageUrl(
          record.tenantId.toString(),
          record.employeeId.toString(),
          record.punchInFaceImagePath,
        )
      : undefined,
    record.punchOutFaceImagePath
      ? getAttendanceFaceImageUrl(
          record.tenantId.toString(),
          record.employeeId.toString(),
          record.punchOutFaceImagePath,
        )
      : undefined,
  ]);
  const {
    punchInFaceImagePath: _punchInFaceImagePath,
    punchOutFaceImagePath: _punchOutFaceImagePath,
    ...attendanceRecord
  } = record;
  return {
    ...attendanceRecord,
    ...(punchInFaceImageUrl && { punchInFaceImageUrl }),
    ...(punchOutFaceImageUrl && { punchOutFaceImageUrl }),
  };
};

const recordVerifiedFacePunch = async ({
  tenantId,
  employeeId,
  image,
  location,
  geofenceLocation,
  locationConsentAt,
}) => {
  await assertPunchAllowed(tenantId, getIndiaBusinessDate());
  const today = getIndiaBusinessDate();
  const existing = await AttendanceRecord.findOne({
    tenantId,
    employeeId,
    date: today,
  });
  if (existing?.punchOutTime) {
    throw {
      statusCode: 409,
      message: "Attendance is already complete for today",
    };
  }
  const action = existing?.punchInTime ? "PUNCH_OUT" : "PUNCH_IN";
  if (action === "PUNCH_IN") {
    await assertOfficeGeofence(tenantId, geofenceLocation);
  }

  const faceImagePath = await uploadAttendanceFaceImage(
    tenantId,
    employeeId,
    image,
    today,
  );
  const faceCapture = { path: faceImagePath, consentAt: new Date() };
  try {
    const record =
      action === "PUNCH_OUT"
        ? await attendanceService.punchOut(
            tenantId,
            employeeId,
            location,
            "face",
            faceCapture,
            locationConsentAt,
          )
        : await attendanceService.punchIn(
            tenantId,
            employeeId,
            location,
            "face",
            faceCapture,
            locationConsentAt,
          );
    return { record, action };
  } catch (punchError) {
    try {
      await deleteAttendanceFaceImages([faceImagePath]);
    } catch (cleanupError) {
      console.error(
        "Unable to remove face image after failed attendance punch:",
        cleanupError,
      );
    }
    throw punchError;
  }
};

export const listAttendanceRecords = async (req, res) => {
  const { page, limit, offset } = readPagination(req.query);
  const hasMonth = req.query.month !== undefined;
  const hasYear = req.query.year !== undefined;
  if (hasMonth !== hasYear) {
    throw {
      statusCode: 400,
      message: "month and year must be provided together",
    };
  }
  if (hasMonth && req.query.date !== undefined) {
    throw {
      statusCode: 400,
      message: "Choose either a single date or a calendar month",
    };
  }
  if (
    req.query.includeFaceImages !== undefined &&
    !["true", "false"].includes(req.query.includeFaceImages)
  ) {
    throw {
      statusCode: 400,
      message: "includeFaceImages must be true or false",
    };
  }
  const includeFaceImages = req.query.includeFaceImages === "true";
  if (req.user.role === "employee" && !req.user.employeeId) {
    throw {
      statusCode: 403,
      message: "Your account is not linked to an employee profile",
    };
  }
  const filter = {
    tenantId: req.user.tenantId,
    ...(req.user.role === "employee" && { employeeId: req.user.employeeId }),
    ...employeeAssignmentFilter(req.user),
  };
  if (
    req.user.role !== "employee" &&
    typeof req.query.employeeId === "string"
  ) {
    assertEmployeeAccess(req.user, req.query.employeeId);
    filter.employeeId = req.query.employeeId;
  }
  if (typeof req.query.date === "string") {
    if (!isValidDateOnly(req.query.date)) {
      throw { statusCode: 400, message: "A valid attendance date is required" };
    }
    const date = getIndiaBusinessDate(
      new Date(`${req.query.date}T12:00:00.000Z`),
    );
    const nextDate = new Date(date);
    nextDate.setDate(nextDate.getDate() + 1);
    Object.assign(filter, { date: { $gte: date, $lt: nextDate } });
  }
  if (hasMonth) {
    const month =
      typeof req.query.month === "string" && /^\d{1,2}$/.test(req.query.month)
        ? Number(req.query.month)
        : NaN;
    const year =
      typeof req.query.year === "string" && /^\d{4}$/.test(req.query.year)
        ? Number(req.query.year)
        : NaN;
    const currentYear = getIndiaCalendarDateParts(new Date()).year;
    if (
      !Number.isInteger(month) ||
      month < 1 ||
      month > 12 ||
      !Number.isInteger(year) ||
      year < 2000 ||
      year > currentYear
    ) {
      throw {
        statusCode: 400,
        message: "A valid attendance month and year are required",
      };
    }
    Object.assign(filter, {
      date: {
        $gte: new Date(year, month - 1, 1),
        $lt: new Date(year, month, 1),
      },
    });
  }
  const projection =
    "_id tenantId employeeId date punchInTime punchOutTime punchInSource punchOutSource punchInSelfieReviewStatus punchOutSelfieReviewStatus stationApprovalStatus status fineAmount overtimeMinutes attendanceReason missedPunchOutOccurrence missedPunchOutAutoAbsent missedPunchOutLeaveDeductedAt missedPunchOutLeaveReversedAt" +
    (includeFaceImages
      ? " +punchInFaceImagePath +punchOutFaceImagePath"
      : "");
  const items = await AttendanceRecord.find(filter)
    .select(projection)
    .sort({ date: -1, punchInTime: -1 })
    .skip(offset)
    .limit(limit)
    .lean();
  const total = await AttendanceRecord.countDocuments(filter);
  const recordPeriods = [
    ...new Map(
      items.map((record) => {
        const { month, year } = getIndiaCalendarDateParts(
          new Date(record.date),
        );
        return [`${year}-${month}`, { month, year }];
      }),
    ).values(),
  ];
  const payrollRuns = recordPeriods.length
    ? await PayrollRun.find({
        tenantId: req.user.tenantId,
        isActive: true,
        $or: recordPeriods,
      })
        .select("month year")
        .lean()
    : [];
  const lockedPeriods = new Set(
    payrollRuns.map((run) => `${run.year}-${run.month}`),
  );
  const records = includeFaceImages
    ? await Promise.all(items.map(addAttendanceFaceImageUrls))
    : items;
  const recordsWithLockStatus = records.map((record) => {
    const { month, year } = getIndiaCalendarDateParts(new Date(record.date));
    return {
      ...record,
      attendanceLocked: lockedPeriods.has(`${year}-${month}`),
    };
  });
  res.set("Cache-Control", "private, no-store");
  res
    .status(200)
    .json({
      success: true,
      data: {
        items: recordsWithLockStatus,
        pagination: { page, limit, total, pages: Math.ceil(total / limit) },
      },
    });
};

export const getAttendanceSelfieConsent = async (req, res) => {
  if (req.user.role !== "employee" || !req.user.employeeId) {
    throw {
      statusCode: 403,
      message: "Selfie consent is available only to linked employees",
    };
  }
  const employee = await Employee.findOne({
    _id: req.user.employeeId,
    tenantId: req.user.tenantId,
    isActive: true,
  }).select("_id attendanceSelfieConsentAt");
  if (!employee) {
    throw { statusCode: 404, message: "Active employee profile not found" };
  }
  res.set("Cache-Control", "private, no-store");
  res.status(200).json({
    success: true,
    data: {
      consented: Boolean(employee.attendanceSelfieConsentAt),
      consentedAt: employee.attendanceSelfieConsentAt ?? null,
    },
  });
};

export const updateAttendanceSelfieConsent = async (req, res) => {
  if (req.user.role !== "employee" || !req.user.employeeId) {
    throw {
      statusCode: 403,
      message: "Selfie consent is available only to linked employees",
    };
  }
  if (typeof req.body?.consent !== "boolean") {
    throw {
      statusCode: 400,
      message: "A valid selfie consent choice is required",
    };
  }
  const update = req.body.consent
    ? { $set: { attendanceSelfieConsentAt: new Date() } }
    : { $unset: { attendanceSelfieConsentAt: "" } };
  const employee = await Employee.findOneAndUpdate(
    {
      _id: req.user.employeeId,
      tenantId: req.user.tenantId,
      isActive: true,
    },
    update,
    { new: true },
  ).select("_id attendanceSelfieConsentAt");
  if (!employee) {
    throw { statusCode: 404, message: "Active employee profile not found" };
  }
  res.set("Cache-Control", "private, no-store");
  res.status(200).json({
    success: true,
    data: {
      consented: Boolean(employee.attendanceSelfieConsentAt),
      consentedAt: employee.attendanceSelfieConsentAt ?? null,
    },
  });
};

export const getTodayAttendanceRecord = async (req, res) => {
  const isEmployee = req.user.role === "employee";
  if (isEmployee && !req.user.employeeId) {
    throw {
      statusCode: 403,
      message: "Your login is not linked to an employee profile",
    };
  }
  if (!isEmployee && !["admin", "hr"].includes(req.user.role)) {
    throw { statusCode: 403, message: "Attendance access is not available" };
  }
  const employeeId = isEmployee ? req.user.employeeId : req.query.employeeId;
  if (typeof employeeId !== "string" || !employeeId) {
    throw {
      statusCode: 400,
      message: "An employee ID is required",
    };
  }
  assertEmployeeAccess(req.user, employeeId);
  const today = getIndiaBusinessDate();
  const record = await AttendanceRecord.findOne({
    tenantId: req.user.tenantId,
    employeeId,
    date: today,
  })
    .select(
      "date punchInTime punchOutTime status lateMinutes overtimeMinutes fineAmount locationTrackingConsentAt stationApprovalStatus",
    )
    .lean();
  const attendanceLocked = await isAttendancePeriodLocked(
    req.user.tenantId,
    today,
  );
  const nonWorkingDay = await getNonWorkingDay(req.user.tenantId, today);
  const officeLocation = await OfficeLocation.findOne({
    tenantId: req.user.tenantId,
  })
    .select("lat lng")
    .lean();
  const officeLocationRequired = Boolean(officeLocation);
  res.set("Cache-Control", "private, no-store");
  res
    .status(200)
    .json({
      success: true,
      data: record,
      attendanceLocked,
      nonWorkingDay,
      officeLocationRequired,
      officeLocationRadiusMeters: OFFICE_GEOFENCE_RADIUS_METERS,
      officeLocation: officeLocation
        ? { lat: officeLocation.lat, lng: officeLocation.lng }
        : null,
    });
};

export const getAttendanceRecord = async (req, res) => {
  if (req.user.role === "employee" && !req.user.employeeId) {
    throw {
      statusCode: 403,
      message: "Your account is not linked to an employee profile",
    };
  }
  const record = await AttendanceRecord.findOne({
    _id: req.params.id,
    tenantId: req.user.tenantId,
    ...(req.user.role === "employee" && { employeeId: req.user.employeeId }),
    ...employeeAssignmentFilter(req.user),
  })
    .select("+punchInFaceImagePath +punchOutFaceImagePath")
    .lean();
  if (!record) {
    throw { statusCode: 404, message: "Attendance record not found" };
  }
  res.set("Cache-Control", "private, no-store");
  res
    .status(200)
    .json({ success: true, data: await addAttendanceFaceImageUrls(record) });
};

export const updateAttendanceRecord = async (req, res) => {
  await assertAttendanceRecordAssignment(req, req.params.id);
  const record = await attendanceAdminService.updateAttendanceRecord(
    req.user.tenantId,
    req.params.id,
    req.user.userId,
    req.body,
    req.user.role === "hr" ? req.user.employeeIds : undefined,
    req.user.role,
  );
  res.set("Cache-Control", "private, no-store");
  res
    .status(200)
    .json({ success: true, data: await addAttendanceFaceImageUrls(record) });
};

const assertAttendanceRecordAssignment = async (req, recordId) => {
  if (req.user.role !== "hr") return;
  const record = await AttendanceRecord.findOne({
    _id: recordId,
    tenantId: req.user.tenantId,
  }).select("employeeId");
  if (!record) throw { statusCode: 404, message: "Attendance record not found" };
  assertEmployeeRecordAccess(req.user, record);
};

export const saveStationAttendanceEntry = async (req, res) => {
  const { employeeId, date, punchInTime, punchOutTime } = req.body ?? {};
  if (typeof employeeId !== "string" || !employeeId) {
    throw { statusCode: 400, message: "employeeId is required" };
  }
  if (!mongoose.isValidObjectId(employeeId)) {
    throw { statusCode: 400, message: "employeeId must be a valid ID" };
  }
  assertEmployeeAccess(req.user, employeeId);
  if (!isValidDateOnly(date)) {
    throw { statusCode: 400, message: "A valid attendance date is required" };
  }
  const record = await attendanceAdminService.saveStationAttendanceEntry(
    req.user.tenantId,
    employeeId,
    date,
    { punchInTime, punchOutTime },
    req.user.userId,
  );
  res.set("Cache-Control", "private, no-store");
  res.status(200).json({ success: true, data: record });
};

export const approveStationAttendance = async (req, res) => {
  await assertAttendanceRecordAssignment(req, req.params.id);
  const record = await attendanceAdminService.approveStationAttendance(
    req.user.tenantId,
    req.params.id,
    req.user.userId,
    req.user.role === "hr" ? req.user.employeeIds : undefined,
  );
  res.set("Cache-Control", "private, no-store");
  res.status(200).json({ success: true, data: record });
};

export const approveStationAttendanceForDate = async (req, res) => {
  const { date, employeeId } = req.body ?? {};
  if (!isValidDateOnly(date)) {
    throw { statusCode: 400, message: "A valid attendance date is required" };
  }
  if (
    employeeId !== undefined &&
    (typeof employeeId !== "string" ||
      !mongoose.isValidObjectId(employeeId))
  ) {
    throw { statusCode: 400, message: "employeeId must be a valid ID" };
  }
  if (employeeId) assertEmployeeAccess(req.user, employeeId);
  const approvedCount =
    await attendanceAdminService.approveStationAttendanceForDate(
      req.user.tenantId,
      date,
      req.user.userId,
      employeeId,
      req.user.role === "hr" ? req.user.employeeIds : undefined,
    );
  res.set("Cache-Control", "private, no-store");
  res.status(200).json({ success: true, data: { approvedCount } });
};

export const reviewAttendanceSelfie = async (req, res) => {
  await assertAttendanceRecordAssignment(req, req.params.id);
  const { punchSide } = req.body;
  if (punchSide !== "punchIn" && punchSide !== "punchOut") {
    throw {
      statusCode: 400,
      message: "punchSide must be punchIn or punchOut",
    };
  }
  const reviewField =
    punchSide === "punchIn"
      ? "punchInSelfieReviewStatus"
      : "punchOutSelfieReviewStatus";
  const record = await AttendanceRecord.findOne({
    _id: req.params.id,
    tenantId: req.user.tenantId,
    ...employeeAssignmentFilter(req.user),
  }).select("+punchInFaceImagePath +punchOutFaceImagePath");
  if (!record) {
    throw { statusCode: 404, message: "Attendance record not found" };
  }
  await assertAttendancePeriodIsEditable(
    req.user.tenantId,
    record.date,
    "Selfie reviews",
  );
  if (record[reviewField] !== "PENDING") {
    throw {
      statusCode: 409,
      message: "This attendance selfie is not awaiting review",
    };
  }
  record[reviewField] = "REVIEWED";
  record.updatedBy = req.user.userId;
  await record.save();
  res.set("Cache-Control", "private, no-store");
  res.status(200).json({
    success: true,
    data: await addAttendanceFaceImageUrls(record.toObject()),
  });
};

export const getMonthlyAttendanceReport = async (req, res) => {
  const rows = await attendanceAdminService.getMonthlyAttendanceReport(
    req.user.tenantId,
    req.query.month,
    req.query.year,
    req.user.role === "hr" ? req.user.employeeIds : undefined,
  );
  res.set("Cache-Control", "private, no-store");
  res.status(200).json({ success: true, data: rows });
};

export const punchIn = async (req, res) => {
  requireEmployeeFacePunch(req.user.role);
  const { employeeId, deviceType } = req.body;
  let { location } = req.body;
  if (!employeeId) {
    throw { statusCode: 400, message: "employeeId is required" };
  }
  if (deviceType === "face") {
    throw {
      statusCode: 400,
      message: "Use the face-verification endpoint to record a face punch",
    };
  }
  requireOwnEmployeeAttendance(req, employeeId);
  let locationConsentAt;
  if (req.user.role === "employee") {
    const employee = await Employee.findOne({
      _id: employeeId,
      tenantId: req.user.tenantId,
    }).select("attendanceMode");
    const locationTrackingEnabled =
      employee?.attendanceMode === "FACE_WITH_LOCATION";
    if (locationTrackingEnabled) {
      if (
        req.body?.locationConsent !== true &&
        req.body?.locationConsent !== "true"
      ) {
        throw {
          statusCode: 400,
          message: "Confirm location consent before recording attendance",
        };
      }
      location = readGeoLocation(location);
      locationConsentAt = new Date();
    }
    await assertOfficeGeofence(req.user.tenantId, location ?? req.body?.location);
    if (!locationTrackingEnabled) location = undefined;
  }
  const record = await attendanceService.punchIn(
    req.user.tenantId,
    employeeId,
    location,
    deviceType,
    undefined,
    locationConsentAt,
  );
  res.status(200).json({ success: true, data: record });
};

export const punchOut = async (req, res) => {
  requireEmployeeFacePunch(req.user.role);
  const { employeeId, deviceType } = req.body;
  let { location } = req.body;
  if (!employeeId) {
    throw { statusCode: 400, message: "employeeId is required" };
  }
  if (deviceType === "face") {
    throw {
      statusCode: 400,
      message: "Use the face-verification endpoint to record a face punch",
    };
  }
  requireOwnEmployeeAttendance(req, employeeId);
  let locationConsentAt;
  if (req.user.role === "employee") {
    const employee = await Employee.findOne({
      _id: employeeId,
      tenantId: req.user.tenantId,
    }).select("attendanceMode");
    if (employee?.attendanceMode === "FACE_WITH_LOCATION") {
      if (
        req.body?.locationConsent !== true &&
        req.body?.locationConsent !== "true"
      ) {
        throw {
          statusCode: 400,
          message: "Confirm location consent before recording attendance",
        };
      }
      location = readGeoLocation(location);
      locationConsentAt = new Date();
    }
  }
  const record = await attendanceService.punchOut(
    req.user.tenantId,
    employeeId,
    location,
    deviceType,
    undefined,
    locationConsentAt,
  );
  res.status(200).json({ success: true, data: record });
};

export const punchWithFace = async (req, res) => {
  const employeeId = req.user.employeeId;
  if (req.user.role !== "employee" || !employeeId) {
    throw {
      statusCode: 403,
      message: "Face attendance is available only to a linked employee account",
    };
  }
  if (req.body?.consent !== "true" && req.body?.consent !== true) {
    throw {
      statusCode: 400,
      message: "Confirm consent before using face attendance",
    };
  }
  const employee = await Employee.findOne({
    _id: employeeId,
    tenantId: req.user.tenantId,
    isActive: true,
  });
  if (!employee)
    throw { statusCode: 404, message: "Active employee profile not found" };
  let location;
  let locationConsentAt;
  if (employee.attendanceMode === "FACE_WITH_LOCATION") {
    if (
      req.body?.locationConsent !== "true" &&
      req.body?.locationConsent !== true
    ) {
      throw {
        statusCode: 400,
        message: "Confirm location consent before using face attendance",
      };
    }
    location = readGeoLocation(req.body?.location);
    locationConsentAt = new Date();
  }

  const uploadedFrames = Array.isArray(req.files) ? req.files : [];
  if (
    uploadedFrames.length !== 3 ||
    uploadedFrames.some(
      (frame) =>
        frame.mimetype !== "image/jpeg" ||
        !frame.buffer ||
        frame.buffer.length < 3 ||
        frame.buffer[0] !== 0xff ||
        frame.buffer[1] !== 0xd8 ||
        frame.buffer[2] !== 0xff,
    )
  ) {
    throw {
      statusCode: 400,
      message: "Three valid JPEG camera frames are required for face verification",
    };
  }
  const challenge = await consumeFaceChallenge(
    req.body?.challengeId,
    req.user.tenantId,
    employeeId,
  );
  const frames = await verifyFaceChallengeFrames(
    challenge,
    uploadedFrames.map((frame) => frame.buffer),
  );
  const similarities = await verifyFaceProfiles(
    req.user.tenantId,
    employeeId,
    frames.flatMap((frame) => (frame.embedding ? [frame.embedding] : [])),
  );
  if (!meetsFaceMatchThreshold(similarities)) {
    throw {
      statusCode: 403,
      apiCode: "FACE_NOT_MATCHED",
      message:
        "The face did not match the enrolled profile. Try again or contact HR for assistance.",
    };
  }

  const { record } = await recordVerifiedFacePunch({
    tenantId: req.user.tenantId,
    employeeId,
    image: uploadedFrames[2].buffer,
    location,
    geofenceLocation: location ?? req.body?.location,
    locationConsentAt,
  });
  const data = record.toObject();
  delete data.punchInFaceImagePath;
  delete data.punchOutFaceImagePath;
  res.status(200).json({ success: true, data });
};

export const punchWithSelfie = async (req, res) => {
  const employeeId = req.user.employeeId;
  if (req.user.role !== "employee" || !employeeId) {
    throw {
      statusCode: 403,
      message: "Selfie attendance is only available to a linked employee",
    };
  }
  const image = req.file;
  if (
    !image ||
    image.mimetype !== "image/jpeg" ||
    image.buffer.length < 3 ||
    image.buffer[0] !== 0xff ||
    image.buffer[1] !== 0xd8 ||
    image.buffer[2] !== 0xff
  ) {
    throw {
      statusCode: 400,
      message: "A valid JPEG selfie is required for attendance",
    };
  }

  const employee = await Employee.findOne({
    _id: employeeId,
    tenantId: req.user.tenantId,
    isActive: true,
  }).select("attendanceMode attendanceSelfieConsentAt");
  if (!employee) {
    throw { statusCode: 404, message: "Active employee not found" };
  }
  if (!employee.attendanceSelfieConsentAt) {
    throw {
      statusCode: 403,
      message: "Record one-time selfie attendance consent before punching",
    };
  }

  let location;
  let locationConsentAt;
  if (employee.attendanceMode === "FACE_WITH_LOCATION") {
    if (
      req.body?.locationConsent !== true &&
      req.body?.locationConsent !== "true"
    ) {
      throw {
        statusCode: 400,
        message: "Confirm location consent before recording attendance",
      };
    }
    location = readGeoLocation(req.body.location);
    locationConsentAt = new Date();
  }

  const today = getIndiaBusinessDate();
  const existing = await AttendanceRecord.findOne({
    tenantId: req.user.tenantId,
    employeeId,
    date: today,
  });
  if (existing?.punchOutTime) {
    throw {
      statusCode: 409,
      message: "Attendance is already complete for today",
    };
  }
  if (!existing?.punchInTime) {
    await assertOfficeGeofence(
      req.user.tenantId,
      location ?? req.body?.location,
    );
  }

  const imagePath = await uploadAttendanceFaceImage(
    req.user.tenantId,
    employeeId,
    image.buffer,
    today,
  );
  const faceCapture = { path: imagePath, consentAt: new Date() };
  let record;
  try {
    record = existing?.punchInTime
      ? await attendanceService.punchOut(
          req.user.tenantId,
          employeeId,
          location,
          "selfie",
          faceCapture,
          locationConsentAt,
        )
      : await attendanceService.punchIn(
          req.user.tenantId,
          employeeId,
          location,
          "selfie",
          faceCapture,
          locationConsentAt,
        );
  } catch (punchError) {
    try {
      await deleteAttendanceFaceImages([imagePath]);
    } catch (cleanupError) {
      console.error(
        "Unable to remove selfie after failed attendance punch:",
        cleanupError,
      );
    }
    throw punchError;
  }
  res.set("Cache-Control", "private, no-store");
  res.status(200).json({
    success: true,
    data: await addAttendanceFaceImageUrls(record.toObject()),
  });
};

export const createFaceAttendanceChallenge = async (req, res) => {
  const employeeId = req.user.employeeId;
  if (req.user.role !== "employee" || !employeeId) {
    throw {
      statusCode: 403,
      message: "Face attendance is available only to a linked employee account",
    };
  }
  const employee = await Employee.findOne({
    _id: employeeId,
    tenantId: req.user.tenantId,
    isActive: true,
  }).select("_id");
  if (!employee) {
    throw { statusCode: 404, message: "Active employee profile not found" };
  }
  await assertPunchAllowed(req.user.tenantId, getIndiaBusinessDate());
  const challenge = await issueFaceChallenge(
    req.user.tenantId,
    employee._id.toString(),
  );
  res.set("Cache-Control", "private, no-store");
  res.status(200).json({ success: true, data: challenge });
};

const assertAttendanceKioskOperator = (req) => {
  if (
    !["admin", "hr"].includes(req.user.role) ||
    !req.user.tenantId ||
    !req.user.userId
  ) {
    throw {
      statusCode: 403,
      message: "The face attendance kiosk is available only to admin and HR",
    };
  }
};

export const getAttendanceKioskStatus = async (req, res) => {
  assertAttendanceKioskOperator(req);
  const today = getIndiaBusinessDate();
  const [attendanceLocked, nonWorkingDay] = await Promise.all([
    isAttendancePeriodLocked(req.user.tenantId, today),
    getNonWorkingDay(req.user.tenantId, today),
  ]);
  res.set("Cache-Control", "private, no-store");
  res.status(200).json({
    success: true,
    data: {
      attendanceLocked,
      nonWorkingDay,
    },
  });
};

export const createKioskFaceChallenge = async (req, res) => {
  assertAttendanceKioskOperator(req);
  await assertPunchAllowed(req.user.tenantId, getIndiaBusinessDate());
  const challenge = await issueFaceChallenge(
    req.user.tenantId,
    req.user.userId,
  );
  res.set("Cache-Control", "private, no-store");
  res.status(200).json({ success: true, data: challenge });
};

export const punchWithKioskFace = async (req, res) => {
  assertAttendanceKioskOperator(req);
  if (req.body?.consent !== "true" && req.body?.consent !== true) {
    throw {
      statusCode: 400,
      message:
        "Consent to face identification and one attendance photo is required",
    };
  }
  const geofenceLocation = readGeoLocation(req.body?.location);
  const uploadedFrames = Array.isArray(req.files) ? req.files : [];
  if (
    uploadedFrames.length !== 3 ||
    uploadedFrames.some(
      (frame) =>
        frame.mimetype !== "image/jpeg" ||
        !frame.buffer ||
        frame.buffer.length < 3 ||
        frame.buffer[0] !== 0xff ||
        frame.buffer[1] !== 0xd8 ||
        frame.buffer[2] !== 0xff,
    )
  ) {
    throw {
      statusCode: 400,
      message: "Three valid JPEG camera frames are required for face verification",
    };
  }

  const challenge = await consumeFaceChallenge(
    req.body?.challengeId,
    req.user.tenantId,
    req.user.userId,
  );
  const frames = await verifyFaceChallengeFrames(
    challenge,
    uploadedFrames.map((frame) => frame.buffer),
  );
  const profiles = await EmployeeFaceProfile.find({
    tenantId: req.user.tenantId,
    embeddingModel: "face-api-v1",
    consentAt: { $type: "date" },
  })
    .select("employeeId embedding")
    .lean();
  const employees = await Employee.find({
    tenantId: req.user.tenantId,
    isActive: true,
    $and: [
      { _id: { $in: profiles.map((profile) => profile.employeeId) } },
      employeeAssignmentFilter(req.user, "_id"),
    ],
  })
    .select("_id name employeeCode attendanceMode")
    .lean();
  const employeeById = new Map(
    employees.map((employee) => [employee._id.toString(), employee]),
  );
  const match = identifyFaceProfile(
    profiles
      .filter((profile) => employeeById.has(profile.employeeId.toString()))
      .map((profile) => ({
        employeeId: profile.employeeId.toString(),
        embedding: profile.embedding,
      })),
    frames.flatMap((frame) => (frame.embedding ? [frame.embedding] : [])),
  );
  const employee = match ? employeeById.get(match.employeeId) : undefined;
  if (!employee) {
    throw {
      statusCode: 403,
      apiCode: "FACE_NOT_MATCHED",
      message:
        "The face could not be uniquely matched to an active, enrolled employee. Try again or contact HR.",
    };
  }

  let location;
  let locationConsentAt;
  if (employee.attendanceMode === "FACE_WITH_LOCATION") {
    if (
      req.body?.locationConsent !== "true" &&
      req.body?.locationConsent !== true
    ) {
      throw {
        statusCode: 400,
        message:
          "This employee's attendance settings require explicit location tracking consent",
      };
    }
    location = geofenceLocation;
    locationConsentAt = new Date();
  }

  const { record, action } = await recordVerifiedFacePunch({
    tenantId: req.user.tenantId,
    employeeId: employee._id.toString(),
    image: uploadedFrames[2].buffer,
    location:
      employee.attendanceMode === "FACE_WITH_LOCATION" ? location : undefined,
    geofenceLocation,
    locationConsentAt,
  });
  const punchedAt =
    action === "PUNCH_IN" ? record.punchInTime : record.punchOutTime;
  res.set("Cache-Control", "private, no-store");
  res.status(200).json({
    success: true,
    data: {
      employee: {
        name: employee.name,
        employeeCode: employee.employeeCode,
      },
      action,
      punchedAt,
    },
  });
};

export const guideFaceAttendance = async (req, res) => {
  const employeeId = req.user.employeeId;
  if (req.user.role !== "employee" || !employeeId) {
    throw {
      statusCode: 403,
      message: "Face attendance is available only to a linked employee account",
    };
  }
  if (req.body?.consent !== "true" && req.body?.consent !== true) {
    throw {
      statusCode: 400,
      message: "Confirm consent before using face attendance",
    };
  }
  await assertPunchAllowed(req.user.tenantId, getIndiaBusinessDate());
  const frame = req.file;
  if (
    !frame ||
    frame.mimetype !== "image/jpeg" ||
    !frame.buffer ||
    frame.buffer.length < 3 ||
    frame.buffer[0] !== 0xff ||
    frame.buffer[1] !== 0xd8 ||
    frame.buffer[2] !== 0xff
  ) {
    throw {
      statusCode: 400,
      message: "A valid JPEG camera frame is required for face guidance",
    };
  }
  const guidance = await inspectFaceChallengeFrame(
    req.body?.challengeId,
    req.user.tenantId,
    employeeId,
    frame.buffer,
  );
  res.set("Cache-Control", "private, no-store");
  res.status(200).json({ success: true, data: guidance });
};

export const recordAttendanceLocation = async (req, res) => {
  if (req.user.role !== "employee" || !req.user.employeeId) {
    throw {
      statusCode: 403,
      message: "Location updates are available only to linked employees",
    };
  }
  const employee = await Employee.findOne({
    _id: req.user.employeeId,
    tenantId: req.user.tenantId,
    isActive: true,
  }).select("_id attendanceMode");
  if (!employee) {
    throw { statusCode: 404, message: "Active employee profile not found" };
  }
  if (employee.attendanceMode !== "FACE_WITH_LOCATION") {
    throw {
      statusCode: 403,
      message: "Location tracking is not enabled for this employee",
    };
  }
  await assertAttendancePeriodIsEditable(
    req.user.tenantId,
    getIndiaBusinessDate(),
    "Location updates",
  );
  const record = await AttendanceRecord.findOne({
    tenantId: req.user.tenantId,
    employeeId: employee._id,
    date: getIndiaBusinessDate(),
    punchInTime: { $exists: true },
    punchOutTime: { $exists: false },
    locationTrackingConsentAt: { $exists: true },
  }).select("_id");
  if (!record) {
    throw {
      statusCode: 409,
      message: "Location can only be recorded during an active attendance shift",
    };
  }
  const location = readGeoLocation(req.body?.location);
  const capturedAt = req.body?.capturedAt
    ? new Date(req.body.capturedAt)
    : new Date();
  if (
    Number.isNaN(capturedAt.getTime()) ||
    capturedAt.getTime() > Date.now() + 60_000
  ) {
    throw {
      statusCode: 400,
      message: "A valid location capture time is required",
    };
  }
  const result = await AttendanceRecord.updateOne(
    {
      _id: record._id,
      tenantId: req.user.tenantId,
      punchOutTime: { $exists: false },
      locationTrackingConsentAt: { $exists: true },
    },
    {
      $push: {
        locationUpdates: {
          $each: [{ ...location, recordedAt: new Date(), capturedAt }],
          $slice: -2000,
        },
      },
    },
  );
  if (result.matchedCount === 0) {
    throw {
      statusCode: 409,
      message: "Location can only be recorded during an active attendance shift",
    };
  }
  res.status(200).json({ success: true, data: { recorded: true } });
};

export const getAttendanceLocationHistory = async (req, res) => {
  const { date, employeeId } = req.query;
  if (typeof date !== "string" || !isValidDateOnly(date)) {
    throw { statusCode: 400, message: "A valid location history date is required" };
  }
  if (typeof employeeId !== "string" || !employeeId) {
    throw { statusCode: 400, message: "An employee is required" };
  }
  assertEmployeeAccess(req.user, employeeId);

  const employee = await Employee.findOne({
    _id: employeeId,
    tenantId: req.user.tenantId,
  })
    .select("_id name employeeCode")
    .lean();
  if (!employee) {
    throw { statusCode: 404, message: "Employee not found" };
  }

  const businessDate = getIndiaBusinessDate(
    new Date(`${date}T12:00:00.000Z`),
  );
  const record = await AttendanceRecord.findOne({
    tenantId: req.user.tenantId,
    employeeId,
    date: businessDate,
  })
    .select(
      "punchInTime punchOutTime punchInLocation punchOutLocation locationTrackingConsentAt locationTrackingConsentRevokedAt locationUpdates",
    )
    .lean();

  const routePoints = buildAttendanceRoutePoints(record);

  res.set("Cache-Control", "private, no-store");
  res.status(200).json({
    success: true,
    data: {
      employee,
      date,
      attendance: record
        ? {
            punchInTime: record.punchInTime,
            punchOutTime: record.punchOutTime,
            locationTrackingConsentAt:
              record.locationTrackingConsentAt ?? null,
            locationTrackingConsentRevokedAt:
              record.locationTrackingConsentRevokedAt ?? null,
            routePoints,
          }
        : null,
    },
  });
};

export const getLocationTrackingStatus = async (req, res) => {
  if (req.user.role !== "employee" || !req.user.employeeId) {
    throw {
      statusCode: 403,
      message: "Location tracking is available only to linked employees",
    };
  }
  const employee = await Employee.findOne({
    _id: req.user.employeeId,
    tenantId: req.user.tenantId,
    isActive: true,
  }).select("_id attendanceMode");
  if (!employee) {
    throw { statusCode: 404, message: "Active employee profile not found" };
  }
  if (employee.attendanceMode !== "FACE_WITH_LOCATION") {
    res.status(200).json({ success: true, data: { active: false } });
    return;
  }
  const record = await AttendanceRecord.findOne({
    tenantId: req.user.tenantId,
    employeeId: employee._id,
    date: getIndiaBusinessDate(),
    punchInTime: { $exists: true },
    punchOutTime: { $exists: false },
    locationTrackingConsentAt: { $exists: true },
  }).select("punchInTime punchInLocation");
  res.status(200).json({
    success: true,
    data: record
      ? {
          active: true,
          punchInTime: record.punchInTime,
          punchInLocation: record.punchInLocation,
        }
      : { active: false },
  });
};

export const updateAttendanceLocationConsent = async (req, res) => {
  if (req.user.role !== "employee" || !req.user.employeeId) {
    throw {
      statusCode: 403,
      message: "Location consent is available only to linked employees",
    };
  }
  if (typeof req.body?.consent !== "boolean") {
    throw {
      statusCode: 400,
      message: "A valid location consent choice is required",
    };
  }
  const employee = await Employee.findOne({
    _id: req.user.employeeId,
    tenantId: req.user.tenantId,
    isActive: true,
  }).select("_id attendanceMode");
  if (!employee) {
    throw { statusCode: 404, message: "Active employee profile not found" };
  }
  if (employee.attendanceMode !== "FACE_WITH_LOCATION") {
    throw {
      statusCode: 403,
      message: "Location tracking is not enabled for this employee",
    };
  }
  const record = await AttendanceRecord.findOne({
    tenantId: req.user.tenantId,
    employeeId: employee._id,
    date: getIndiaBusinessDate(),
    punchInTime: { $exists: true },
    punchOutTime: { $exists: false },
  }).select("_id");
  if (!record) {
    throw {
      statusCode: 409,
      message: "Location consent can only be changed during an active shift",
    };
  }
  const update = req.body.consent
    ? {
        $set: { locationTrackingConsentAt: new Date() },
        $unset: { locationTrackingConsentRevokedAt: "" },
      }
    : {
        $unset: { locationTrackingConsentAt: "" },
        $set: { locationTrackingConsentRevokedAt: new Date() },
      };
  const result = await AttendanceRecord.updateOne(
    {
      _id: record._id,
      tenantId: req.user.tenantId,
      punchOutTime: { $exists: false },
    },
    update,
  );
  if (result.matchedCount === 0) {
    throw {
      statusCode: 409,
      message: "Location consent can only be changed during an active shift",
    };
  }
  res.status(200).json({
    success: true,
    data: { consent: req.body.consent },
  });
};

export const getMusterRoll = async (req, res) => {
  const { month, year, branchId, departmentId } = req.query;
  if (!month || !year) {
    throw {
      statusCode: 400,
      message: "month and year query parameters are required",
    };
  }
  const data = await attendanceService.getMusterRoll(
    req.user.tenantId,
    Number(month),
    Number(year),
    branchId,
    departmentId,
    req.user.role === "hr" ? req.user.employeeIds : undefined,
  );
  res.status(200).json({ success: true, data });
};

export const getAttendanceSummary = async (req, res) => {
  const { date, branchId } = req.query;
  const data = await attendanceService.getAttendanceSummary(
    req.user.tenantId,
    date,
    branchId,
    req.user.role === "hr" ? req.user.employeeIds : undefined,
  );
  res.status(200).json({ success: true, data });
};
