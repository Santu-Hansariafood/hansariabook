import mongoose from "mongoose";
import Employee from "../models/Employee";
import SalaryStructure from "../models/SalaryStructure";
import Branch from "../models/Branch";
import Department from "../models/Department";
import Designation from "../models/Designation";
import Shift from "../models/Shift";
import User from "../models/User";
import {
  decrementActiveEmployeeCount,
  incrementActiveEmployeeCount,
} from "../services/employeeCountService";
import * as faceProfileService from "../services/faceProfileService";
import {
  deleteEmployeeProfilePhoto,
  getEmployeeProfilePhotoUrl,
  isEmployeeProfilePhotoPath,
  resolveEmployeeProfilePhoto,
  uploadEmployeeProfilePhoto as uploadProfilePhotoToStorage,
} from "../services/employeeProfilePhotoService";
import {
  assertEnrollmentFaceIsLive,
  extractFaceFrame,
} from "../services/faceVerificationService";
import type { FaceVerificationFrame } from "../services/faceVerificationRules";
import { releaseHeldPayslipsForEmployee } from "../services/payslipDeliveryService";
import {
  enqueueCurrentOfficePolicyEmails,
  processPendingEmailOutbox,
} from "../services/emailOutboxService";
import { ensureEmployeeLoginAccount } from "../services/employeeAccountService";
import { readPagination } from "../utils/pagination";
import {
  assertEmployeeAccess,
  employeeAssignmentFilter,
} from "../utils/hrEmployeeAccess";
import {
  mergeEmployeeEducation,
  normalizeEmployeeEmail,
  prepareEmployeeContactData,
  prepareEmployeePrivateData,
} from "../services/employeeRegistrationService";
import type { EmployeeEducation } from "../services/employeeRegistrationService";
import { lookupIfsc } from "../services/ifscLookupService";
import {
  employeeFieldRegex,
  isValidEmployeeBloodGroup,
  isValidEmployeeDateOfBirth,
  isValidEmployeeGender,
  isValidEmployeeMobile,
  isValidEmployeeName,
  isValidPfUan,
  normalizeEmployeeMobile,
} from "../utils/employeeFieldValidation";

const EMPLOYEE_PAGE_SIZE = 20;
const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const isEmploymentType = (
  value: string,
): value is "FULL_TIME" | "PART_TIME" | "CONTRACT" | "INTERN" =>
  ["FULL_TIME", "PART_TIME", "CONTRACT", "INTERN"].includes(value);

const linkMatchingEmployeeAccount = async (employee, email, tenantId) => {
  if (!email) return false;
  const normalizedEmail = email.trim();
  const user = await User.findOne({
    tenantId,
    role: "employee",
    email: new RegExp(`^${escapeRegExp(normalizedEmail)}$`, "i"),
  });
  if (
    !user ||
    (user.employeeId && user.employeeId.toString() !== employee._id.toString())
  )
    return false;

  if (employee.userId && employee.userId.toString() !== user._id.toString()) {
    await User.updateOne(
      { _id: employee.userId, tenantId, employeeId: employee._id },
      { $unset: { employeeId: 1 } },
    );
  }
  user.employeeId = employee._id;
  employee.userId = user._id;
  await Promise.all([user.save(), employee.save()]);
  return true;
};

const generateEmployeeCode = async (tenantId) => {
  const count = await Employee.countDocuments({ tenantId });
  const nextNumber = count + 1;
  return `EMP${String(nextNumber).padStart(3, "0")}`;
};

export const lookupEmployeeIfsc = async (req, res) => {
  const details = await lookupIfsc(req.query.ifsc);
  res.status(200).json({ success: true, data: details });
};

export const listEmployees = async (req, res) => {
  const { page, offset } = readPagination({
    page: req.query.page,
    limit: String(EMPLOYEE_PAGE_SIZE),
  });
  const limit = EMPLOYEE_PAGE_SIZE;
  const { departmentId, shiftId, status } = req.query;
  const validStatuses = ["ACTIVE", "INACTIVE", "TERMINATED"];
  if (
    departmentId !== undefined &&
    (typeof departmentId !== "string" ||
      !mongoose.isValidObjectId(departmentId))
  ) {
    throw { statusCode: 400, message: "Invalid department filter" };
  }
  if (
    shiftId !== undefined &&
    (typeof shiftId !== "string" || !mongoose.isValidObjectId(shiftId))
  ) {
    throw { statusCode: 400, message: "Invalid shift filter" };
  }
  if (status !== undefined && !validStatuses.includes(status)) {
    throw { statusCode: 400, message: "Invalid employee status filter" };
  }
  const filter = {
    tenantId: req.user.tenantId,
    ...employeeAssignmentFilter(req.user, "_id"),
    ...(departmentId && { departmentId }),
    ...(shiftId && { shiftId }),
    ...(status && { status }),
  };
  const items = await Employee.find(filter)
    .sort({ name: 1, _id: 1 })
    .collation({ locale: "en", strength: 2 })
    .skip(offset)
    .limit(limit)
    .lean();
  const idsFor = (field) => [
    ...new Set(items.map((item) => String(item[field])).filter(Boolean)),
  ];
  const [branches, departments, designations, shifts] = await Promise.all([
    Branch.find({
      _id: { $in: idsFor("branchId") },
      tenantId: req.user.tenantId,
    })
      .select("_id name")
      .lean(),
    Department.find({
      _id: { $in: idsFor("departmentId") },
      tenantId: req.user.tenantId,
    })
      .select("_id name")
      .lean(),
    Designation.find({
      _id: { $in: idsFor("designationId") },
      tenantId: req.user.tenantId,
    })
      .select("_id title")
      .lean(),
    Shift.find({ _id: { $in: idsFor("shiftId") }, tenantId: req.user.tenantId })
      .select("_id name")
      .lean(),
  ]);
  const namesById = (
    records: Array<{ _id: unknown; name?: string; title?: string }>,
  ) => new Map(records.map((record) => [String(record._id), record]));
  const branchesById = namesById(branches);
  const departmentsById = namesById(departments);
  const designationsById = namesById(designations);
  const shiftsById = namesById(shifts);
  const itemsWithLabels = items.map((employee) => ({
    ...employee,
    branchName: branchesById.get(String(employee.branchId))?.name,
    departmentName: departmentsById.get(String(employee.departmentId))?.name,
    designationTitle: designationsById.get(String(employee.designationId))
      ?.title,
    shiftName: shiftsById.get(String(employee.shiftId))?.name,
  }));
  const employeesWithProfilePhotos = await Promise.all(
    itemsWithLabels.map(resolveEmployeeProfilePhoto),
  );
  const total = await Employee.countDocuments(filter);
  res
    .status(200)
    .json({
      success: true,
      data: {
        items: employeesWithProfilePhotos,
        pagination: { page, limit, total, pages: Math.ceil(total / limit) },
      },
    });
};

export const createEmployee = async (req, res) => {
  const {
    name,
    mobile,
    email,
    dateOfBirth,
    gender,
    bloodGroup,
    address,
    village,
    postOffice,
    pinCode,
    district,
    state,
    country,
    pfUan,
    esicNumber,
    insuranceProvider,
    insurancePolicyNumber,
    profilePhoto,
    joiningDate,
    branchId,
    departmentId,
    designationId,
    reportingManagerId,
    shiftId,
    employmentType,
    attendanceMode,
    salaryStructure,
  } = req.body;
  if (reportingManagerId) assertEmployeeAccess(req.user, reportingManagerId);
  const normalizedName =
    typeof name === "string" ? name.trim() : "";
  const normalizedMobile = normalizeEmployeeMobile(mobile);
  const normalizedPfUan = typeof pfUan === "string" ? pfUan.trim() : "";
  if (profilePhoto) {
    throw {
      statusCode: 400,
      message: "Upload employee profile photos using the profile-photo endpoint",
    };
  }
  if (!isValidEmployeeDateOfBirth(dateOfBirth)) {
    throw {
      statusCode: 400,
      message: "Enter a valid date of birth that is not in the future",
    };
  }
  if (!isValidEmployeeGender(gender)) {
    throw { statusCode: 400, message: "Select a valid gender" };
  }
  if (!isValidEmployeeBloodGroup(bloodGroup)) {
    throw { statusCode: 400, message: "Select a valid blood group" };
  }
  if (
    attendanceMode !== undefined &&
    !["FACE_ONLY", "FACE_WITH_LOCATION"].includes(attendanceMode)
  ) {
    throw { statusCode: 400, message: "Select a valid face attendance mode" };
  }
  if (
    !isValidEmployeeName(name) ||
    !isValidEmployeeMobile(mobile) ||
    (pfUan !== undefined &&
      pfUan !== null &&
      typeof pfUan !== "string") ||
    (normalizedPfUan && !isValidPfUan(normalizedPfUan)) ||
    !joiningDate ||
    !branchId ||
    !departmentId ||
    !designationId ||
    !shiftId ||
    !employmentType
  ) {
    throw {
      statusCode: 400,
      message:
        "Enter a valid name, Indian mobile number, joining date, branch, department, designation, shift, and employment type; PF UAN must contain 12 digits when provided",
    };
  }
  const normalizedEmail = normalizeEmployeeEmail(email);
  const contactData = prepareEmployeeContactData(req.body);
  const privateData = prepareEmployeePrivateData(req.body, true);
  const bankDetails = await lookupIfsc(privateData.ifscCode);
  if (!salaryStructure || salaryStructure.salaryType !== "MONTHLY") {
    throw {
      statusCode: 400,
      message: "A monthly salary structure is required when adding an employee",
    };
  }
  const salaryAmounts = {
    basicSalary: Number(salaryStructure.basicSalary),
    hra: Number(salaryStructure.hra ?? 0),
    conveyance: Number(salaryStructure.conveyance ?? 0),
    specialAllowance: Number(salaryStructure.specialAllowance ?? 0),
    pfDeduction: Number(salaryStructure.pfDeduction ?? 0),
    employerPfContribution: Number(salaryStructure.employerPfContribution ?? 0),
    esiDeduction: Number(salaryStructure.esiDeduction ?? 0),
    ptDeduction: Number(salaryStructure.ptDeduction ?? 0),
  };
  if (
    Object.values(salaryAmounts).some(
      (amount) => !Number.isFinite(amount) || amount < 0,
    ) ||
    salaryAmounts.basicSalary === 0
  ) {
    throw {
      statusCode: 400,
      message:
        "Salary components must be non-negative and basic salary must be greater than zero",
    };
  }
  const grossSalary =
    salaryAmounts.basicSalary +
    salaryAmounts.hra +
    salaryAmounts.conveyance +
    salaryAmounts.specialAllowance;
  if (
    salaryAmounts.pfDeduction +
      salaryAmounts.esiDeduction +
      salaryAmounts.ptDeduction >
    grossSalary
  ) {
    throw {
      statusCode: 400,
      message: "Total deductions cannot exceed gross salary",
    };
  }
  const [branch, department, designation, shift, reportingManager] =
    await Promise.all([
      Branch.findOne({
        _id: branchId,
        tenantId: req.user.tenantId,
        isActive: true,
      }).select("_id"),
      Department.findOne({
        _id: departmentId,
        tenantId: req.user.tenantId,
        isActive: true,
      }).select("branchId"),
      Designation.findOne({
        _id: designationId,
        tenantId: req.user.tenantId,
        isActive: true,
      }).select("departmentId"),
      Shift.findOne({
        _id: shiftId,
        tenantId: req.user.tenantId,
        isActive: true,
      }).select("_id"),
      reportingManagerId
        ? Employee.findOne({
            _id: reportingManagerId,
            tenantId: req.user.tenantId,
            isActive: true,
          }).select("_id")
        : Promise.resolve(true),
    ]);
  if (!branch || !department || !designation || !shift || !reportingManager) {
    throw {
      statusCode: 400,
      message: "Select active employee references from your workspace",
    };
  }
  if (
    department.branchId &&
    department.branchId.toString() !== String(branchId)
  ) {
    throw {
      statusCode: 400,
      message: "The selected department does not belong to the selected branch",
    };
  }
  if (
    designation.departmentId &&
    designation.departmentId.toString() !== String(departmentId)
  ) {
    throw {
      statusCode: 400,
      message:
        "The selected designation does not belong to the selected department",
    };
  }
  await incrementActiveEmployeeCount(req.user.tenantId);
  let created = null;
  let accountLinked = false;
  try {
    let attempt = 0;
    while (!created && attempt < 5) {
      const employeeCode = await generateEmployeeCode(req.user.tenantId);
      const employeeData = {
        tenantId: req.user.tenantId,
        employeeCode,
        name: normalizedName,
        mobile: normalizedMobile,
        ...contactData,
        joiningDate,
        branchId,
        departmentId,
        designationId,
        shiftId,
        employmentType,
        attendanceMode: attendanceMode ?? "FACE_ONLY",
        status: "ACTIVE" as const,
        isActive: true,
        createdBy: req.user.userId,
        email: normalizedEmail,
        ...privateData,
        bankDetails,
        dateOfBirth,
        gender,
        bloodGroup,
        ...(address && { address }),
        ...(village && { village }),
        ...(postOffice && { postOffice }),
        ...(pinCode && { pinCode }),
        ...(district && { district }),
        ...(state && { state }),
        ...(country && { country }),
        ...(normalizedPfUan && { pfUan: normalizedPfUan }),
        ...(esicNumber && { esicNumber }),
        ...(insuranceProvider && { insuranceProvider }),
        ...(insurancePolicyNumber && { insurancePolicyNumber }),
        ...(reportingManagerId && { reportingManagerId }),
      };
      try {
        created = await Employee.create(employeeData);
      } catch (err) {
        if (err.code === 11000) {
          attempt += 1;
          continue;
        }
        throw err;
      }
    }
    if (!created) {
      throw {
        statusCode: 500,
        message: "Failed to generate a unique employee code, please try again",
      };
    }
    await SalaryStructure.create({
      tenantId: req.user.tenantId,
      employeeId: created._id,
      salaryType: salaryStructure.salaryType,
      ...salaryAmounts,
      grossSalary,
      isActive: true,
      createdBy: req.user.userId,
    });
    accountLinked = await ensureEmployeeLoginAccount(
      created,
      req.user.userId,
    );
    if (req.user.role === "hr") {
      const assignmentUpdate = await User.updateOne(
        { _id: req.user.userId, role: "hr" },
        {
          $addToSet: {
            [`employeeAssignments.${req.user.tenantId}`]: created._id,
          },
        },
      );
      if (assignmentUpdate.matchedCount !== 1) {
        throw {
          statusCode: 404,
          message: "Your HR account is no longer available",
        };
      }
    }
  } catch (salaryError) {
    if (created) {
      await SalaryStructure.deleteOne({
        tenantId: req.user.tenantId,
        employeeId: created._id,
      });
      await Employee.deleteOne({
        _id: created._id,
        tenantId: req.user.tenantId,
      });
    }
    await decrementActiveEmployeeCount(req.user.tenantId);
    throw salaryError;
  }
  try {
    const queued = await enqueueCurrentOfficePolicyEmails(req.user.tenantId, [
      created._id.toString(),
    ]);
    if (queued > 0) {
      void processPendingEmailOutbox().catch((error) => {
        console.error(
          "Unable to start new employee office policy email delivery:",
          error,
        );
      });
    }
  } catch (error) {
    console.error(
      `Unable to queue office policy email for employee ${created._id}:`,
      error,
    );
  }
  res
    .status(201)
    .json({
      success: true,
      data: {
        ...(await resolveEmployeeProfilePhoto(created)),
        accountLinked,
      },
    });
};

const readImportText = (row, key) => String(row[key] ?? "").trim();

const getImportErrorMessage = (error: unknown) =>
  typeof error === "object" &&
  error !== null &&
  "message" in error &&
  typeof error.message === "string"
    ? error.message
    : "Unable to verify IFSC code";

const readImportDate = (value, label, required = false) => {
  if (value === undefined || value === null || value === "") {
    if (required) throw new Error(`${label} is required`);
    return undefined;
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime()))
    throw new Error(`${label} is not a valid date`);
  return date;
};

const readImportAmount = (row, key, label, required = false) => {
  const value = row[key];
  if ((value === undefined || value === null || value === "") && !required)
    return 0;
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0)
    throw new Error(`${label} must be a non-negative number`);
  if (required && amount === 0)
    throw new Error(`${label} must be greater than zero`);
  return amount;
};

export const bulkImportEmployees = async (req, res) => {
  const rows = req.body?.rows;
  if (!Array.isArray(rows) || rows.length === 0) {
    throw { statusCode: 400, message: "Upload at least one employee row" };
  }
  if (rows.length > 500) {
    throw {
      statusCode: 400,
      message: "A maximum of 500 employee rows can be uploaded at once",
    };
  }

  const tenantFilter = { tenantId: req.user.tenantId, isActive: true };
  const [branches, departments, designations, shifts] = await Promise.all([
    Branch.find(tenantFilter).lean(),
    Department.find(tenantFilter).lean(),
    Designation.find(tenantFilter).lean(),
    Shift.find(tenantFilter).lean(),
  ]);
  const findByName = (items, name) =>
    items.find(
      (item) =>
        String(item.name ?? item.title ?? "")
          .trim()
          .toLocaleLowerCase() === name.trim().toLocaleLowerCase(),
    );

  const ifscCodes = [
    ...new Set(
      rows
        .map((row) =>
          readImportText(row || {}, "ifscCode").trim().toUpperCase(),
        )
        .filter(Boolean),
    ),
  ];
  const ifscLookupResults = new Map<
    string,
    {
      details?: Awaited<ReturnType<typeof lookupIfsc>>;
      message?: string;
    }
  >();
  for (let offset = 0; offset < ifscCodes.length; offset += 5) {
    const batchResults = await Promise.all(
      ifscCodes.slice(offset, offset + 5).map(async (ifscCode) => {
        try {
          return [ifscCode, { details: await lookupIfsc(ifscCode) }] as const;
        } catch (error) {
          return [
            ifscCode,
            { message: getImportErrorMessage(error) },
          ] as const;
        }
      }),
    );
    for (const [ifscCode, result] of batchResults) {
      ifscLookupResults.set(ifscCode, result);
    }
  }

  const results = [];
  const createdEmployeeIds = [];
  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index] || {};
    const rowNumber = Number(row.rowNumber) || index + 2;
    const name = readImportText(row, "name");
    let createdEmployee = null;
    let countIncremented = false;

    try {
      const mobileValue = readImportText(row, "mobile");
      const mobile = normalizeEmployeeMobile(mobileValue);
      const pfUan = readImportText(row, "pfUan");
      const contactData = prepareEmployeeContactData({
        guardianName: readImportText(row, "guardianName"),
        emergencyContactNumber: readImportText(row, "emergencyContactNumber"),
      });
      const branchName = readImportText(row, "branchName");
      const departmentName = readImportText(row, "departmentName");
      const designationName = readImportText(row, "designationTitle");
      const shiftName = readImportText(row, "shiftName");
      const branch = findByName(branches, branchName);
      if (!branch)
        throw new Error(`Branch "${branchName || "(blank)"}" was not found`);
      const department = departments.find(
        (item) =>
          String(item.name).trim().toLocaleLowerCase() ===
            departmentName.toLocaleLowerCase() &&
          (!item.branchId ||
            item.branchId.toString() === branch._id.toString()),
      );
      if (!department)
        throw new Error(
          `Department "${departmentName || "(blank)"}" was not found for branch "${branchName}"`,
        );
      const designation = designations.find(
        (item) =>
          String(item.title).trim().toLocaleLowerCase() ===
            designationName.toLocaleLowerCase() &&
          (!item.departmentId ||
            item.departmentId.toString() === department._id.toString()),
      );
      if (!designation)
        throw new Error(
          `Designation "${designationName || "(blank)"}" was not found for department "${departmentName}"`,
        );
      const shift = findByName(shifts, shiftName);
      if (!shift)
        throw new Error(`Shift "${shiftName || "(blank)"}" was not found`);
      if (!isValidEmployeeName(name)) {
        throw new Error("Enter a valid employee name");
      }
      if (!isValidEmployeeMobile(mobileValue)) {
        throw new Error("Enter a valid Indian mobile number");
      }
      if (pfUan && !isValidPfUan(pfUan)) {
        throw new Error("PF UAN must contain exactly 12 digits");
      }

      const joiningDate = readImportDate(row.joiningDate, "Joining date", true);
      const rawDateOfBirth = readImportText(row, "dateOfBirth");
      if (!isValidEmployeeDateOfBirth(rawDateOfBirth)) {
        throw new Error(
          "Date of birth is required, must be a valid YYYY-MM-DD date, and cannot be in the future",
        );
      }
      const dateOfBirth = readImportDate(
        rawDateOfBirth,
        "Date of birth",
        true,
      );
      const pinCode = readImportText(row, "pinCode");
      if (pinCode && !employeeFieldRegex.pinCode.test(pinCode)) {
        throw new Error("PIN code must contain exactly six digits");
      }
      const genderValue = readImportText(row, "gender")
        .toUpperCase()
        .replace(/[\s-]/g, "_");
      if (!isValidEmployeeGender(genderValue)) {
        throw new Error(
          genderValue
            ? `Gender "${genderValue}" is not supported`
            : "Gender is required",
        );
      }
      const gender = genderValue;
      const bloodGroupValue = readImportText(row, "bloodGroup").toUpperCase();
      if (!isValidEmployeeBloodGroup(bloodGroupValue)) {
        throw new Error(
          bloodGroupValue
            ? `Blood group "${bloodGroupValue}" is not supported`
            : "Blood group is required",
        );
      }
      const bloodGroup = bloodGroupValue;
      const employmentType = (
        readImportText(row, "employmentType") || "FULL_TIME"
      )
        .toUpperCase()
        .replace(/[ -]/g, "_");
      if (!isEmploymentType(employmentType)) {
        throw new Error(`Employment type "${employmentType}" is not supported`);
      }
      const email = normalizeEmployeeEmail(readImportText(row, "email"));
      const privateData = prepareEmployeePrivateData(
        {
          aadhaarNumber: readImportText(row, "aadhaarNumber"),
          panNumber: readImportText(row, "panNumber"),
          voterId: readImportText(row, "voterId"),
          bankAccountNumber: readImportText(row, "bankAccountNumber"),
          ifscCode: readImportText(row, "ifscCode"),
          education: {
            secondary: {
              institution: readImportText(row, "secondaryInstitution"),
              boardOrUniversity: readImportText(row, "secondaryBoardOrUniversity"),
              passingYear: readImportText(row, "secondaryPassingYear"),
              marksOrGrade: readImportText(row, "secondaryMarksOrGrade"),
            },
            higherSecondary: {
              institution: readImportText(row, "higherSecondaryInstitution"),
              boardOrUniversity: readImportText(
                row,
                "higherSecondaryBoardOrUniversity",
              ),
              passingYear: readImportText(row, "higherSecondaryPassingYear"),
              marksOrGrade: readImportText(row, "higherSecondaryMarksOrGrade"),
            },
            graduation: {
              institution: readImportText(row, "graduationInstitution"),
              boardOrUniversity: readImportText(
                row,
                "graduationBoardOrUniversity",
              ),
              passingYear: readImportText(row, "graduationPassingYear"),
              marksOrGrade: readImportText(row, "graduationMarksOrGrade"),
            },
            masters: {
              institution: readImportText(row, "mastersInstitution"),
              boardOrUniversity: readImportText(row, "mastersBoardOrUniversity"),
              passingYear: readImportText(row, "mastersPassingYear"),
              marksOrGrade: readImportText(row, "mastersMarksOrGrade"),
            },
          },
        },
        true,
      );
      const ifscLookup = ifscLookupResults.get(privateData.ifscCode ?? "");
      if (!ifscLookup?.details) {
        throw new Error(ifscLookup?.message ?? "IFSC code is required");
      }
      const bankDetails = ifscLookup.details;
      const salaryType = (
        readImportText(row, "salaryType") || "MONTHLY"
      ).toUpperCase();
      if (salaryType !== "MONTHLY")
        throw new Error("Only MONTHLY salary type is supported in this import");

      const salaryAmounts = {
        basicSalary: readImportAmount(row, "basicSalary", "Basic salary", true),
        hra: readImportAmount(row, "hra", "HRA"),
        conveyance: readImportAmount(row, "conveyance", "Conveyance"),
        specialAllowance: readImportAmount(
          row,
          "specialAllowance",
          "Special allowance",
        ),
        pfDeduction: readImportAmount(
          row,
          "pfDeduction",
          "Employee PF contribution",
        ),
        employerPfContribution: readImportAmount(
          row,
          "employerPfContribution",
          "Employer PF contribution",
        ),
        esiDeduction: readImportAmount(row, "esiDeduction", "ESI deduction"),
        ptDeduction: readImportAmount(row, "ptDeduction", "Professional tax"),
      };
      const grossSalary =
        salaryAmounts.basicSalary +
        salaryAmounts.hra +
        salaryAmounts.conveyance +
        salaryAmounts.specialAllowance;
      if (
        salaryAmounts.pfDeduction +
          salaryAmounts.esiDeduction +
          salaryAmounts.ptDeduction >
        grossSalary
      ) {
        throw new Error("Total deductions cannot exceed gross salary");
      }

      await incrementActiveEmployeeCount(req.user.tenantId);
      countIncremented = true;
      const employeeCode = await generateEmployeeCode(req.user.tenantId);
      createdEmployee = await Employee.create({
        tenantId: req.user.tenantId,
        employeeCode,
        name,
        mobile,
        ...contactData,
        joiningDate,
        email,
        ...privateData,
        bankDetails,
        branchId: branch._id,
        departmentId: department._id,
        designationId: designation._id,
        shiftId: shift._id,
        employmentType,
        status: "ACTIVE",
        isActive: true,
        createdBy: req.user.userId,
        dateOfBirth,
        gender,
        bloodGroup,
        ...(readImportText(row, "address") && {
          address: readImportText(row, "address"),
        }),
        ...(readImportText(row, "village") && {
          village: readImportText(row, "village"),
        }),
        ...(readImportText(row, "postOffice") && {
          postOffice: readImportText(row, "postOffice"),
        }),
        ...(pinCode && { pinCode }),
        ...(readImportText(row, "district") && {
          district: readImportText(row, "district"),
        }),
        ...(readImportText(row, "state") && {
          state: readImportText(row, "state"),
        }),
        ...(readImportText(row, "country") && {
          country: readImportText(row, "country"),
        }),
        ...(pfUan && { pfUan }),
        ...(readImportText(row, "esicNumber") && {
          esicNumber: readImportText(row, "esicNumber"),
        }),
        ...(readImportText(row, "insuranceProvider") && {
          insuranceProvider: readImportText(row, "insuranceProvider"),
        }),
        ...(readImportText(row, "insurancePolicyNumber") && {
          insurancePolicyNumber: readImportText(row, "insurancePolicyNumber"),
        }),
      });
      await SalaryStructure.create({
        tenantId: req.user.tenantId,
        employeeId: createdEmployee._id,
        salaryType,
        ...salaryAmounts,
        grossSalary,
        isActive: true,
        createdBy: req.user.userId,
      });
      const accountLinked = await ensureEmployeeLoginAccount(
        createdEmployee,
        req.user.userId,
      );
      countIncremented = false;
      createdEmployeeIds.push(createdEmployee._id.toString());
      results.push({
        rowNumber,
        name,
        status: "created",
        employeeCode,
        accountLinked,
      });
    } catch (error) {
      if (createdEmployee) {
        await User.updateMany(
          { tenantId: req.user.tenantId, employeeId: createdEmployee._id },
          { $unset: { employeeId: 1 } },
        );
        await SalaryStructure.deleteOne({
          tenantId: req.user.tenantId,
          employeeId: createdEmployee._id,
        });
        await Employee.deleteOne({
          _id: createdEmployee._id,
          tenantId: req.user.tenantId,
        });
      }
      if (countIncremented)
        await decrementActiveEmployeeCount(req.user.tenantId);
      results.push({
        rowNumber,
        name,
        status: "failed",
        message: error.message || "Unable to import this row",
      });
    }
  }

  try {
    const queued = await enqueueCurrentOfficePolicyEmails(
      req.user.tenantId,
      createdEmployeeIds,
    );
    if (queued > 0) {
      void processPendingEmailOutbox().catch((error) => {
        console.error(
          "Unable to start imported employee office policy email delivery:",
          error,
        );
      });
    }
  } catch (error) {
    console.error(
      "Unable to queue office policy emails for imported employees:",
      error,
    );
  }

  const created = results.filter(
    (result) => result.status === "created",
  ).length;
  res.status(200).json({
    success: true,
    data: { created, failed: results.length - created, results },
  });
};

export const getEmployee = async (req, res) => {
  assertEmployeeAccess(req.user, req.params.id);
  if (req.user.role === "employee" && req.user.employeeId !== req.params.id) {
    throw {
      statusCode: 403,
      message: "You can only access your own employee profile",
    };
  }
  const employee = await Employee.findOne({
    _id: req.params.id,
    tenantId: req.user.tenantId,
  });
  if (!employee) {
    throw { statusCode: 404, message: "Employee not found" };
  }
  res.status(200).json({
    success: true,
    data: await resolveEmployeeProfilePhoto(employee),
  });
};

export const getEmployeeEditDetails = async (req, res) => {
  assertEmployeeAccess(req.user, req.params.id);
  const employee = await Employee.findOne({
    _id: req.params.id,
    tenantId: req.user.tenantId,
  }).select(
    "+education +aadhaarEncrypted +panEncrypted +voterIdEncrypted +bankAccountEncrypted",
  );
  if (!employee) {
    throw { statusCode: 404, message: "Employee not found" };
  }
  const data = await resolveEmployeeProfilePhoto(employee);
  res.status(200).json({
    success: true,
    data: {
      ...data,
      education: employee.get("education") ?? null,
      hasAadhaar: Boolean(employee.get("aadhaarEncrypted")),
      hasPan: Boolean(employee.get("panEncrypted")),
      hasVoterId: Boolean(employee.get("voterIdEncrypted")),
      hasBankAccount: Boolean(employee.get("bankAccountEncrypted")),
    },
  });
};

export const getEmployeeProfilePhoto = async (req, res) => {
  assertEmployeeAccess(req.user, req.params.id);
  if (req.user.role === "employee" && req.user.employeeId !== req.params.id) {
    throw {
      statusCode: 403,
      message: "You can only access your own employee profile photo",
    };
  }
  const employee = await Employee.findOne({
    _id: req.params.id,
    tenantId: req.user.tenantId,
  }).select("tenantId profilePhoto");
  if (!employee) {
    throw { statusCode: 404, message: "Employee not found" };
  }
  const profilePhoto =
    employee.profilePhoto &&
    isEmployeeProfilePhotoPath(
      employee.tenantId.toString(),
      employee._id.toString(),
      employee.profilePhoto,
    )
      ? await getEmployeeProfilePhotoUrl(employee.profilePhoto)
      : employee.profilePhoto ?? null;
  res.status(200).json({
    success: true,
    data: { profilePhoto },
  });
};

const updateEmployeePhotoAndFaceProfile = async (
  employee,
  image: { buffer: Buffer; mimeType: string },
  faceFrame: FaceVerificationFrame | null,
) => {
  const tenantId = employee.tenantId.toString();
  const employeeId = employee._id.toString();
  const newPath = await uploadProfilePhotoToStorage(
    tenantId,
    employeeId,
    image,
  );
  let newProfilePhotoUrl: string;
  try {
    newProfilePhotoUrl = await getEmployeeProfilePhotoUrl(newPath);
  } catch (error) {
    try {
      await deleteEmployeeProfilePhoto(newPath);
    } catch (cleanupError) {
      console.error(
        "Unable to clean up an unresolvable profile photo:",
        cleanupError,
      );
    }
    throw error;
  }

  const previousPath = employee.profilePhoto;
  let faceProfile;
  try {
    employee.profilePhoto = newPath;
    await employee.save();
    if (faceFrame) {
      faceProfile = await faceProfileService.saveFaceProfile(
        tenantId,
        employeeId,
        faceFrame.embedding,
        image,
      );
    }
  } catch (error) {
    employee.profilePhoto = previousPath;
    try {
      await employee.save();
    } catch (rollbackError) {
      console.error(
        "Unable to roll back the employee profile photo:",
        rollbackError,
      );
      throw {
        statusCode: 500,
        message:
          "The face photo could not be updated and the previous profile photo could not be restored. Contact an administrator.",
      };
    }
    try {
      await deleteEmployeeProfilePhoto(newPath);
    } catch (cleanupError) {
      console.error(
        "Unable to clean up failed employee profile photo upload:",
        cleanupError,
      );
    }
    throw error;
  }

  if (
    previousPath &&
    isEmployeeProfilePhotoPath(tenantId, employeeId, previousPath)
  ) {
    try {
      await deleteEmployeeProfilePhoto(previousPath);
    } catch (cleanupError) {
      console.error(
        "Unable to remove replaced employee profile photo:",
        cleanupError,
      );
    }
  }
  return {
    profilePhoto: newProfilePhotoUrl,
    faceProfile: faceProfile ?? null,
  };
};

export const uploadEmployeeProfilePhoto = async (req, res) => {
  assertEmployeeAccess(req.user, req.params.id);
  if (
    req.user.role === "employee" &&
    req.user.employeeId !== req.params.id
  ) {
    throw {
      statusCode: 403,
      message: "You can only update your own employee profile photo",
    };
  }
  if (!["admin", "hr", "employee"].includes(req.user.role)) {
    throw { statusCode: 403, message: "Profile photo upload is not available" };
  }
  if (!req.file) {
    throw { statusCode: 400, message: "A profile photo image is required" };
  }
  const employee = await Employee.findOne({
    _id: req.params.id,
    tenantId: req.user.tenantId,
    isActive: true,
  });
  if (!employee) {
    throw { statusCode: 404, message: "Active employee not found" };
  }
  const tenantId = employee.tenantId.toString();
  const employeeId = employee._id.toString();
  const image = { buffer: req.file.buffer, mimeType: req.file.mimetype };
  const faceConsent =
    req.body?.faceConsent === true || req.body?.faceConsent === "true";
  if (faceConsent && req.user.role !== "admin") {
    throw {
      statusCode: 403,
      message: "Only an administrator can update an employee face template",
    };
  }
  const hasExistingFaceProfile = await faceProfileService.hasFaceProfile(
    tenantId,
    employeeId,
  );
  if (hasExistingFaceProfile && !faceConsent) {
    throw {
      statusCode: 400,
      message:
        "Employee consent is required to update a photo linked to face verification",
    };
  }
  const faceFrame = faceConsent ? await extractFaceFrame(image.buffer) : null;
  if (faceFrame) assertEnrollmentFaceIsLive(faceFrame);
  const updatedPhoto = await updateEmployeePhotoAndFaceProfile(
    employee,
    image,
    faceFrame,
  );
  res.status(200).json({
    success: true,
    data: { employeeId: employee._id, ...updatedPhoto },
  });
};

export const getEmployeeFaceProfile = async (req, res) => {
  assertEmployeeAccess(req.user, req.params.id);
  if (req.user.role === "employee" && req.user.employeeId !== req.params.id) {
    throw {
      statusCode: 403,
      message: "You can only access your own face profile status",
    };
  }
  const employee = await Employee.findOne({
    _id: req.params.id,
    tenantId: req.user.tenantId,
  }).select("_id");
  if (!employee) throw { statusCode: 404, message: "Employee not found" };
  const profile = await faceProfileService.getFaceProfileMetadata(
    req.user.tenantId,
    employee._id.toString(),
  );
  res.set("Cache-Control", "private, no-store");
  res.status(200).json({ success: true, data: profile });
};

export const saveEmployeeFaceProfile = async (req, res) => {
  assertEmployeeAccess(req.user, req.params.id);
  if (req.body?.consent !== true && req.body?.consent !== "true") {
    throw {
      statusCode: 400,
      message: "Confirm that the employee has consented to face verification",
    };
  }
  const image = req.file;
  const imageBytes = image?.buffer;
  const validImage =
    image?.mimetype === "image/jpeg"
      ? imageBytes?.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))
      : image?.mimetype === "image/png"
        ? imageBytes
            ?.subarray(0, 8)
            .equals(
              Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
            )
        : image?.mimetype === "image/webp"
          ? imageBytes?.toString("ascii", 0, 4) === "RIFF" &&
            imageBytes?.toString("ascii", 8, 12) === "WEBP"
          : false;
  if (!image || !imageBytes || imageBytes.length < 12 || !validImage) {
    throw {
      statusCode: 400,
      message: "A valid JPEG, PNG, or WebP face enrollment image is required",
    };
  }
  const employee = await Employee.findOne({
    _id: req.params.id,
    tenantId: req.user.tenantId,
    isActive: true,
  });
  if (!employee) throw { statusCode: 404, message: "Employee not found" };
  const faceFrame = await extractFaceFrame(imageBytes);
  assertEnrollmentFaceIsLive(faceFrame);
  const updatedPhoto = await updateEmployeePhotoAndFaceProfile(
    employee,
    { buffer: imageBytes, mimeType: image.mimetype },
    faceFrame,
  );
  await Employee.collection.updateOne(
    { _id: employee._id },
    {
      $unset: {
        facePhotoData: 1,
        facePhotoMimeType: 1,
        facePhotoConsentAt: 1,
        hasFacePhoto: 1,
      },
    },
  );
  await Employee.updateOne(
    { _id: employee._id },
    { $set: { updatedBy: req.user.userId } },
  );
  res.status(200).json({
    success: true,
    data: {
      employeeId: employee._id,
      ...(updatedPhoto.faceProfile ?? {}),
      profilePhoto: updatedPhoto.profilePhoto,
    },
  });
};

export const deleteEmployeeFaceProfile = async (req, res) => {
  assertEmployeeAccess(req.user, req.params.id);
  const employee = await Employee.findOne({
    _id: req.params.id,
    tenantId: req.user.tenantId,
  });
  if (!employee) throw { statusCode: 404, message: "Employee not found" };
  await faceProfileService.deleteFaceProfile(
    req.user.tenantId,
    employee._id.toString(),
  );
  await Employee.collection.updateOne(
    { _id: employee._id },
    {
      $unset: {
        facePhotoData: 1,
        facePhotoMimeType: 1,
        facePhotoConsentAt: 1,
        hasFacePhoto: 1,
      },
    },
  );
  await Employee.updateOne(
    { _id: employee._id },
    { $set: { updatedBy: req.user.userId } },
  );
  res
    .status(200)
    .json({
      success: true,
      data: { employeeId: employee._id, hasFaceProfile: false },
    });
};

export const updateEmployee = async (req, res) => {
  assertEmployeeAccess(req.user, req.params.id);
  const {
    name,
    mobile,
    email,
    dateOfBirth,
    gender,
    bloodGroup,
    address,
    village,
    postOffice,
    pinCode,
    district,
    state,
    country,
    guardianName,
    emergencyContactNumber,
    pfUan,
    esicNumber,
    insuranceProvider,
    insurancePolicyNumber,
    profilePhoto,
    joiningDate,
    branchId,
    departmentId,
    designationId,
    reportingManagerId,
    shiftId,
    employmentType,
    attendanceMode,
  } = req.body;
  if (reportingManagerId) assertEmployeeAccess(req.user, reportingManagerId);
  const normalizedEmail =
    email === undefined ? undefined : normalizeEmployeeEmail(email);
  const normalizedName =
    name === undefined ? undefined : typeof name === "string" ? name.trim() : "";
  const normalizedMobile =
    mobile === undefined ? undefined : normalizeEmployeeMobile(mobile);
  const normalizedPfUan =
    pfUan === undefined ? undefined : typeof pfUan === "string" ? pfUan.trim() : "";
  const contactData =
    guardianName !== undefined || emergencyContactNumber !== undefined
      ? prepareEmployeeContactData(req.body)
      : undefined;
  const optionalFields = [
    "dateOfBirth",
    "gender",
    "bloodGroup",
    "address",
    "village",
    "postOffice",
    "pinCode",
    "district",
    "state",
    "country",
    "guardianName",
    "emergencyContactNumber",
    "pfUan",
    "esicNumber",
    "insuranceProvider",
    "insurancePolicyNumber",
    "profilePhoto",
  ];
  const replaceEducation = req.body.replaceEducation === true;
  const requiredFields = [
    "name",
    "mobile",
    "email",
    "joiningDate",
    "employmentType",
  ];
  for (const [field, value] of Object.entries(req.body)) {
    if (value === undefined) continue;
    if (field === "education") continue;
    if (field === "replaceEducation") {
      if (typeof value !== "boolean") {
        throw { statusCode: 400, message: "replaceEducation must be a boolean" };
      }
      continue;
    }
    if (typeof value !== "string" && value !== null) {
      throw { statusCode: 400, message: `${field} must be a text value` };
    }
    if (
      requiredFields.includes(field) &&
      (typeof value !== "string" || value.trim() === "")
    ) {
      throw { statusCode: 400, message: `${field} is required` };
    }
  }
  if (name !== undefined && !isValidEmployeeName(normalizedName)) {
    throw { statusCode: 400, message: "Enter a valid employee name" };
  }
  if (mobile !== undefined && !isValidEmployeeMobile(mobile)) {
    throw { statusCode: 400, message: "Enter a valid Indian mobile number" };
  }
  if (normalizedPfUan && !isValidPfUan(normalizedPfUan)) {
    throw { statusCode: 400, message: "PF UAN must contain exactly 12 digits" };
  }
  if (
    attendanceMode !== undefined &&
    !["FACE_ONLY", "FACE_WITH_LOCATION"].includes(attendanceMode)
  ) {
    throw { statusCode: 400, message: "Select a valid face attendance mode" };
  }
  if (
    bloodGroup !== undefined &&
    bloodGroup !== null &&
    bloodGroup !== "" &&
    !isValidEmployeeBloodGroup(bloodGroup)
  ) {
    throw { statusCode: 400, message: "Select a valid blood group" };
  }
  const currentEmployee = await Employee.findOne({
    _id: req.params.id,
    tenantId: req.user.tenantId,
  }).select(
    "branchId departmentId designationId reportingManagerId shiftId ifscCode profilePhoto +education",
  );
  if (!currentEmployee) {
    throw { statusCode: 404, message: "Employee not found" };
  }
  if (
    (profilePhoto === null || profilePhoto === "") &&
    currentEmployee.profilePhoto &&
    (await faceProfileService.hasFaceProfile(
      req.user.tenantId,
      currentEmployee._id.toString(),
    ))
  ) {
    throw {
      statusCode: 400,
      message:
        "Remove the face profile before removing its linked employee photo",
    };
  }
  if (
    profilePhoto !== undefined &&
    profilePhoto !== null &&
    profilePhoto !== "" &&
    profilePhoto !== currentEmployee.profilePhoto
  ) {
    throw {
      statusCode: 400,
      message: "Upload employee profile photos using the profile-photo endpoint",
    };
  }
  const privateData = prepareEmployeePrivateData(req.body, false);
  const currentEducation = currentEmployee.get("education") as
    | EmployeeEducation
    | undefined;
  const educationUpdate =
    privateData.highestEducation === "NONE"
      ? undefined
      : mergeEmployeeEducation(
          currentEducation,
          privateData.education,
          replaceEducation,
        );
  if (educationUpdate && privateData.highestEducation) {
    const educationLevelRank = {
      NONE: -1,
      SECONDARY: 0,
      HIGHER_SECONDARY: 1,
      GRADUATION: 2,
      MASTERS: 3,
    } as const;
    const selectedRank = educationLevelRank[privateData.highestEducation];
    const formalLevels = [
      "secondary",
      "higherSecondary",
      "graduation",
      "masters",
    ] as const;
    formalLevels.forEach((level, index) => {
      if (index > selectedRank) delete educationUpdate[level];
    });
  }
  const bankDetails =
    privateData.ifscCode &&
    privateData.ifscCode !== currentEmployee.ifscCode?.toUpperCase()
    ? await lookupIfsc(privateData.ifscCode)
    : undefined;
  const hasReferenceChanges = [
    branchId,
    departmentId,
    designationId,
    reportingManagerId,
    shiftId,
  ].some((value) => value !== undefined);
  if (hasReferenceChanges) {
    if (
      [branchId, departmentId, designationId, shiftId].some(
        (value) => value === "",
      )
    ) {
      throw {
        statusCode: 400,
        message:
          "Branch, department, designation, and shift must be selected by ID",
      };
    }
    const nextBranchId = branchId ?? currentEmployee.branchId;
    const nextDepartmentId = departmentId ?? currentEmployee.departmentId;
    const nextDesignationId = designationId ?? currentEmployee.designationId;
    const nextShiftId = shiftId ?? currentEmployee.shiftId;
    const nextReportingManagerId =
      reportingManagerId === "" || reportingManagerId === null
        ? undefined
        : (reportingManagerId ?? currentEmployee.reportingManagerId);
    if (
      nextReportingManagerId &&
      nextReportingManagerId.toString() === req.params.id
    ) {
      throw {
        statusCode: 400,
        message: "An employee cannot report to themselves",
      };
    }
    const [branch, department, designation, shift, reportingManager] =
      await Promise.all([
        Branch.findOne({
          _id: nextBranchId,
          tenantId: req.user.tenantId,
          isActive: true,
        }).select("_id"),
        Department.findOne({
          _id: nextDepartmentId,
          tenantId: req.user.tenantId,
          isActive: true,
        }).select("branchId"),
        Designation.findOne({
          _id: nextDesignationId,
          tenantId: req.user.tenantId,
          isActive: true,
        }).select("departmentId"),
        Shift.findOne({
          _id: nextShiftId,
          tenantId: req.user.tenantId,
          isActive: true,
        }).select("_id"),
        nextReportingManagerId
          ? Employee.findOne({
              _id: nextReportingManagerId,
              tenantId: req.user.tenantId,
              isActive: true,
            }).select("_id")
          : Promise.resolve(true),
      ]);
    if (!branch || !department || !designation || !shift || !reportingManager) {
      throw {
        statusCode: 400,
        message: "Select active employee references from your workspace",
      };
    }
    if (
      department.branchId &&
      department.branchId.toString() !== nextBranchId.toString()
    ) {
      throw {
        statusCode: 400,
        message:
          "The selected department does not belong to the selected branch",
      };
    }
    if (
      designation.departmentId &&
      designation.departmentId.toString() !== nextDepartmentId.toString()
    ) {
      throw {
        statusCode: 400,
        message:
          "The selected designation does not belong to the selected department",
      };
    }
  }
  const updates = {
    ...(normalizedName !== undefined && { name: normalizedName }),
    ...(normalizedMobile !== undefined && { mobile: normalizedMobile }),
    ...(normalizedEmail && { email: normalizedEmail }),
    ...privateData,
    ...(contactData && contactData),
    ...(educationUpdate && { education: educationUpdate }),
    ...(bankDetails && { bankDetails }),
    ...(dateOfBirth && { dateOfBirth }),
    ...(gender && { gender }),
    ...(bloodGroup && { bloodGroup }),
    ...(address && { address }),
    ...(village && { village }),
    ...(postOffice && { postOffice }),
    ...(pinCode && { pinCode }),
    ...(district && { district }),
    ...(state && { state }),
    ...(country && { country }),
    ...(normalizedPfUan && { pfUan: normalizedPfUan }),
    ...(esicNumber && { esicNumber }),
    ...(insuranceProvider && { insuranceProvider }),
    ...(insurancePolicyNumber && { insurancePolicyNumber }),
    ...(joiningDate !== undefined && { joiningDate }),
    ...(branchId && { branchId }),
    ...(departmentId && { departmentId }),
    ...(designationId && { designationId }),
    ...(reportingManagerId && { reportingManagerId }),
    ...(shiftId && { shiftId }),
    ...(employmentType !== undefined && { employmentType }),
    ...(attendanceMode !== undefined && { attendanceMode }),
    updatedBy: req.user.userId,
  };
  const unset = Object.fromEntries(
    optionalFields
      .filter(
        (field) =>
          req.body[field] === null ||
          (typeof req.body[field] === "string" &&
            req.body[field].trim() === ""),
      )
      .map((field) => [field, 1]),
  );
  if (
    privateData.highestEducation === "NONE" ||
    (replaceEducation && !privateData.education)
  ) {
    unset.education = 1;
  }
  if (reportingManagerId === "" || reportingManagerId === null)
    unset.reportingManagerId = 1;
  const employee = await Employee.findOneAndUpdate(
    { _id: req.params.id, tenantId: req.user.tenantId },
    { $set: updates, ...(Object.keys(unset).length > 0 && { $unset: unset }) },
    { new: true, runValidators: true },
  );
  if (!employee) {
    throw { statusCode: 404, message: "Employee not found" };
  }
  if (
    (profilePhoto === null || profilePhoto === "") &&
    currentEmployee.profilePhoto &&
    isEmployeeProfilePhotoPath(
      currentEmployee.tenantId.toString(),
      currentEmployee._id.toString(),
      currentEmployee.profilePhoto,
    )
  ) {
    try {
      await deleteEmployeeProfilePhoto(currentEmployee.profilePhoto);
    } catch (cleanupError) {
      console.error(
        "Unable to remove cleared employee profile photo:",
        cleanupError,
      );
    }
  }
  const accountLinked = await linkMatchingEmployeeAccount(
    employee,
    normalizedEmail,
    req.user.tenantId,
  ).catch(() => false);
  const payslipDelivery = dateOfBirth
    ? await releaseHeldPayslipsForEmployee(req.user.tenantId, employee._id)
    : undefined;
  res
    .status(200)
    .json({
      success: true,
      data: {
        ...(await resolveEmployeeProfilePhoto(employee)),
        accountLinked,
        ...(payslipDelivery && { payslipDelivery }),
      },
    });
};

export const deleteEmployee = async (req, res) => {
  assertEmployeeAccess(req.user, req.params.id);
  const previous = await Employee.findOne({
    _id: req.params.id,
    tenantId: req.user.tenantId,
  });
  if (!previous) throw { statusCode: 404, message: "Employee not found" };
  const employee = await Employee.findOneAndUpdate(
    { _id: req.params.id, tenantId: req.user.tenantId, isActive: true },
    { $set: { isActive: false, status: "INACTIVE" } },
    { new: true, runValidators: true },
  );
  if (previous.isActive && employee)
    await decrementActiveEmployeeCount(req.user.tenantId);
  if (!employee) {
    return res
      .status(200)
      .json({ success: true, message: "Employee was already inactive" });
  }
  res
    .status(200)
    .json({ success: true, message: "Employee deleted successfully" });
};

export const updateEmployeeStatus = async (req, res) => {
  assertEmployeeAccess(req.user, req.params.id);
  const { status } = req.body;
  const validStatuses = ["ACTIVE", "INACTIVE", "TERMINATED"];
  if (!status || !validStatuses.includes(status)) {
    throw {
      statusCode: 400,
      message: "Status must be one of ACTIVE, INACTIVE, TERMINATED",
    };
  }
  const existing = await Employee.findOne({
    _id: req.params.id,
    tenantId: req.user.tenantId,
  });
  if (!existing) throw { statusCode: 404, message: "Employee not found" };
  const willBeActive = status === "ACTIVE";
  const needsCountIncrement = willBeActive && !existing.isActive;
  if (needsCountIncrement)
    await incrementActiveEmployeeCount(req.user.tenantId);
  let countIncremented = needsCountIncrement;
  let employee;
  try {
    employee = await Employee.findOneAndUpdate(
      {
        _id: req.params.id,
        tenantId: req.user.tenantId,
        isActive: existing.isActive,
      },
      {
        $set: { status, isActive: willBeActive, updatedBy: req.user.userId },
        ...(needsCountIncrement && {
          $inc: { policyDeliveryGeneration: 1 },
        }),
      },
      { new: true, runValidators: true },
    );
    if (!employee) {
      throw {
        statusCode: 409,
        message: "Employee status changed. Refresh and try again.",
      };
    }
    countIncremented = false;
    if (existing.isActive && !willBeActive)
      await decrementActiveEmployeeCount(req.user.tenantId);
  } catch (error) {
    if (countIncremented)
      await decrementActiveEmployeeCount(req.user.tenantId);
    throw error;
  }
  if (!existing.isActive && willBeActive) {
    try {
      const queued = await enqueueCurrentOfficePolicyEmails(req.user.tenantId, [
        employee._id.toString(),
      ]);
      if (queued > 0) {
        void processPendingEmailOutbox().catch((deliveryError) => {
          console.error(
            "Unable to start reactivated employee office policy email delivery:",
            deliveryError,
          );
        });
      }
    } catch (queueError) {
      console.error(
        `Unable to queue office policy email for employee ${employee._id}:`,
        queueError,
      );
    }
  }
  res.status(200).json({ success: true, data: employee });
};
