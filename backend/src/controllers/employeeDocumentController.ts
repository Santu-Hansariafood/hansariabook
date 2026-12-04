import Employee from "../models/Employee";
import Holiday from "../models/Holiday";
import SalaryStructure from "../models/SalaryStructure";
import Tenant from "../models/Tenant";
import User from "../models/User";
import { downloadCompanyLogo } from "../services/companyLogoService";
import {
  buildEmployeeLetterContent,
  buildEmployeeLetterPdf,
  getEmployeeLetterTitle,
  type EmployeeLetterType,
  type EmployeeLetterhead,
  type EmployeeLetterProfile,
  type EmployeeLetterSalary,
} from "../services/employeeLetterService";
import { sendEmail } from "../services/emailService";
import { buildEmployeeEmailSignature } from "../services/employeeEmailSignatureService";
import { assertEmployeeAccess } from "../utils/hrEmployeeAccess";
import { getCompanyLogoUrl } from "../services/companyLogoService";
import { getIndiaCalendarDateParts } from "../utils/businessTime";
import { renderBrandedEmail } from "../utils/emailLayout";
import { escapeHtml } from "../utils/html";

const letterTypes: EmployeeLetterType[] = ["joining", "experience", "bonus"];

const readDateOnly = (value: unknown, field: string) => {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    Number.isNaN(new Date(`${value}T00:00:00.000Z`).getTime()) ||
    new Date(`${value}T00:00:00.000Z`).toISOString().slice(0, 10) !== value
  ) {
    throw { statusCode: 400, message: `${field} must be a valid date` };
  }
  return value;
};

const hasStringProperty = (
  value: unknown,
  property: string,
): value is Record<string, string> =>
  typeof value === "object" &&
  value !== null &&
  property in value &&
  typeof (value as Record<string, unknown>)[property] === "string";

const getPreparedLetter = async (req) => {
  assertEmployeeAccess(req.user, req.params.id);
  const type = req.params.type as EmployeeLetterType;
  if (!letterTypes.includes(type)) {
    throw { statusCode: 400, message: "Unsupported employee letter type" };
  }

  const employee = await Employee.findOne({
    _id: req.params.id,
    tenantId: req.user.tenantId,
  })
    .populate({ path: "designationId", select: "title" })
    .populate({ path: "departmentId", select: "name" })
    .populate({ path: "branchId", select: "name" });
  if (!employee) {
    throw { statusCode: 404, message: "Active employee not found" };
  }
  const employeeTenantId = employee.tenantId;
  const employeeProfile: EmployeeLetterProfile = {
    name: employee.name,
    employeeCode: employee.employeeCode,
    joiningDate: employee.joiningDate,
    email: employee.email,
    mobile: employee.mobile,
    address: [
      employee.address,
      [employee.village, employee.postOffice].filter(Boolean).join(", "),
      [employee.district, employee.state, employee.pinCode]
        .filter(Boolean)
        .join(", "),
      employee.country,
    ].filter(Boolean),
    employmentType: employee.employmentType,
    designation: hasStringProperty(employee.designationId, "title")
      ? employee.designationId.title
      : undefined,
    department: hasStringProperty(employee.departmentId, "name")
      ? employee.departmentId.name
      : undefined,
    branch: hasStringProperty(employee.branchId, "name")
      ? employee.branchId.name
      : undefined,
  };

  let letterhead: EmployeeLetterhead = "company";
  if (type === "joining" && req.body.letterhead !== undefined) {
    if (!["company", "text"].includes(req.body.letterhead)) {
      throw { statusCode: 400, message: "Choose a valid appointment letterhead" };
    }
    letterhead = req.body.letterhead;
  }

  let lastWorkingDate: string | undefined;
  let bonusAmount: number | undefined;
  if (type === "experience") {
    lastWorkingDate = readDateOnly(
      req.body.lastWorkingDate,
      "Last working date",
    );
    const joiningDate = employee.joiningDate.toISOString().slice(0, 10);
    const { year, month, day } = getIndiaCalendarDateParts(new Date());
    const today = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    if (lastWorkingDate < joiningDate) {
      throw {
        statusCode: 400,
        message: "Last working date cannot be before the joining date",
      };
    }
    if (lastWorkingDate > today) {
      throw {
        statusCode: 400,
        message: "Last working date cannot be in the future",
      };
    }
  }
  if (type === "bonus") {
    bonusAmount = Number(req.body.bonusAmount);
    if (!Number.isFinite(bonusAmount) || bonusAmount <= 0) {
      throw {
        statusCode: 400,
        message: "Bonus amount must be greater than zero",
      };
    }
  }

  const tenant = await Tenant.findById(employeeTenantId)
    .select("name tagline address email phone logoPath")
    .lean();
  if (!tenant) {
    throw { statusCode: 404, message: "Company details are not available" };
  }
  const companyName = tenant.name;
  const companyTagline = tenant.tagline ?? "";
  const companyAddress = tenant.address ?? "";
  const companyEmail = tenant.email ?? "";
  const companyPhone = tenant.phone ?? "";

  let salary: EmployeeLetterSalary | undefined;
  let holidays: Array<{ name: string; date: string }> = [];
  const signedBy = await User.findOne({
    _id: req.user.userId,
    tenantId: employeeTenantId,
    role: { $in: ["admin", "hr"] },
    isActive: true,
  })
    .select("name role")
    .lean();
  if (!signedBy) {
    throw {
      statusCode: 409,
      message: "An active HR or admin account is required to sign the letter",
    };
  }
  const signatory = {
    name: signedBy.name,
    title: signedBy.role === "hr" ? "Human Resources" : "Company Administrator",
  };
  let companyLogo: Buffer | undefined;
  if (type === "joining") {
    const joiningYear = employee.joiningDate.getUTCFullYear();
    const [activeSalary, companyHolidays] = await Promise.all([
      SalaryStructure.findOne({
        tenantId: employeeTenantId,
        employeeId: employee._id,
        isActive: true,
      })
        .sort({ createdAt: -1 })
        .lean(),
      Holiday.find({
        tenantId: employeeTenantId,
        date: {
          $gte: `${joiningYear}-01-01`,
          $lte: `${joiningYear}-12-31`,
        },
      })
        .select("name date")
        .sort({ date: 1 })
        .lean(),
    ]);
    if (!activeSalary) {
      throw {
        statusCode: 409,
        message:
          "Add an active salary structure before generating the appointment letter",
      };
    }
    salary = {
      salaryType: activeSalary.salaryType,
      basicSalary: activeSalary.basicSalary,
      hra: activeSalary.hra ?? 0,
      conveyance: activeSalary.conveyance ?? 0,
      specialAllowance: activeSalary.specialAllowance ?? 0,
      pfDeduction: activeSalary.pfDeduction ?? 0,
      esiDeduction: activeSalary.esiDeduction ?? 0,
      ptDeduction: activeSalary.ptDeduction ?? 0,
      grossSalary: activeSalary.grossSalary,
    };
    holidays = companyHolidays.map((holiday) => ({
      name: holiday.name,
      date: holiday.date,
    }));
  }
  if (letterhead === "company" && tenant.logoPath) {
    companyLogo = await downloadCompanyLogo(tenant.logoPath);
  }

  const letterDate = new Date();
  const title = getEmployeeLetterTitle(type);
  const content = buildEmployeeLetterContent({
    type,
    employee: employeeProfile,
    lastWorkingDate,
    bonusAmount,
    letterDate,
    salary,
    holidays,
    signatory,
  });
  return {
    employee,
    employeeProfile,
    title,
    content,
    letterDate,
    type,
    letterhead,
    companyName,
    companyTagline,
    companyAddress,
    companyEmail,
    companyPhone,
    companyLogo,
    salary,
    holidays,
    signatory,
    lastWorkingDate,
    bonusAmount,
  };
};

export const previewEmployeeLetter = async (req, res) => {
  const letter = await getPreparedLetter(req);
  res.status(200).json({
    success: true,
    data: {
      email: letter.employee.email ?? "",
      title: letter.title,
      content: letter.content,
      companyName: letter.companyName,
      companyTagline: letter.companyTagline,
      pdfBase64: (
        await buildEmployeeLetterPdf({
          type: letter.type,
          title: letter.title,
          employeeCode: letter.employee.employeeCode,
          companyName: letter.companyName,
          companyTagline: letter.companyTagline,
          companyAddress: letter.companyAddress,
          companyEmail: letter.companyEmail,
          companyPhone: letter.companyPhone,
          companyLogo: letter.companyLogo,
          content: letter.content,
          letterhead: letter.letterhead,
          employee:
            letter.type === "joining" ? letter.employeeProfile : undefined,
          letterDate: letter.letterDate,
          salary: letter.salary,
          holidays: letter.holidays,
          signatory: letter.signatory,
          lastWorkingDate: letter.lastWorkingDate,
          bonusAmount: letter.bonusAmount,
        })
      ).buffer.toString("base64"),
    },
  });
};

export const emailEmployeeLetter = async (req, res) => {
  const letter = await getPreparedLetter(req);
  if (!letter.employee.email?.trim()) {
    throw {
      statusCode: 409,
      message: "Add an email address to the employee profile before sending",
    };
  }
  const pdf = await buildEmployeeLetterPdf({
    type: letter.type,
    title: letter.title,
    employeeCode: letter.employee.employeeCode,
    companyName: letter.companyName,
    companyTagline: letter.companyTagline,
    companyAddress: letter.companyAddress,
    companyEmail: letter.companyEmail,
    companyPhone: letter.companyPhone,
    companyLogo: letter.companyLogo,
    content: letter.content,
    letterhead: letter.letterhead,
    employee:
      letter.type === "joining" ? letter.employeeProfile : undefined,
    letterDate: letter.letterDate,
    salary: letter.salary,
    holidays: letter.holidays,
    signatory: letter.signatory,
    lastWorkingDate: letter.lastWorkingDate,
    bonusAmount: letter.bonusAmount,
  });
  await sendEmail({
    to: letter.employee.email.trim(),
    subject: `${letter.companyName} ${letter.title} - ${letter.employee.name}`,
    text: `Hello ${letter.employee.name},\n\nPlease find your ${letter.title.toLowerCase()} attached as a PDF.\n\nRegards,\n${letter.companyName}${letter.companyTagline ? `\n${letter.companyTagline}` : ""}`,
    html: renderBrandedEmail({
      companyName: letter.companyName,
      companyTagline: letter.companyTagline,
      eyebrow: "Document",
      heading: letter.title,
      preheader: `Your ${letter.title.toLowerCase()} is attached`,
      bodyHtml: `<p style="margin:0">Hello ${escapeHtml(letter.employee.name)}, please find your ${escapeHtml(letter.title.toLowerCase())} attached as a PDF.</p>`,
      footerHtml: `${escapeHtml(letter.companyName)}${letter.companyTagline ? ` · ${escapeHtml(letter.companyTagline)}` : ""}`,
    }),
    attachments: [
      {
        filename: pdf.filename,
        content: pdf.buffer,
        contentType: "application/pdf",
      },
    ],
  });
  res.status(200).json({
    success: true,
    message: `${letter.title} emailed to ${letter.employee.email.trim()}`,
  });
};

const getPreparedEmployeeEmailSignature = async (req) => {
  assertEmployeeAccess(req.user, req.params.id);
  const employee = await Employee.findOne({
    _id: req.params.id,
    tenantId: req.user.tenantId,
  })
    .populate({ path: "designationId", select: "title" })
    .populate({ path: "departmentId", select: "name" })
    .lean();
  if (!employee) {
    throw { statusCode: 404, message: "Employee not found" };
  }
  const tenant = await Tenant.findById(employee.tenantId)
    .select("name tagline email phone logoPath")
    .lean();
  if (!tenant) {
    throw { statusCode: 404, message: "Company details are not available" };
  }
  const signature = buildEmployeeEmailSignature({
    employee: {
      name: employee.name,
      employeeCode: employee.employeeCode,
      email: employee.email,
      mobile: employee.mobile,
      designation: hasStringProperty(employee.designationId, "title")
        ? employee.designationId.title
        : undefined,
      department: hasStringProperty(employee.departmentId, "name")
        ? employee.departmentId.name
        : undefined,
    },
    company: {
      name: tenant.name,
      tagline: tenant.tagline,
      email: tenant.email,
      phone: tenant.phone,
      logoUrl: tenant.logoPath ? getCompanyLogoUrl(tenant.logoPath) : undefined,
    },
  });
  return { employee, signature };
};

export const previewEmployeeEmailSignature = async (req, res) => {
  const { employee, signature } =
    await getPreparedEmployeeEmailSignature(req);
  res.status(200).json({
    success: true,
    data: {
      to: employee.email ?? "",
      ...signature,
    },
  });
};

export const emailEmployeeSignature = async (req, res) => {
  const { employee, signature } =
    await getPreparedEmployeeEmailSignature(req);
  if (!employee.email?.trim()) {
    throw {
      statusCode: 409,
      message: "Add an email address to the employee profile before sending",
    };
  }
  await sendEmail({
    to: employee.email.trim(),
    subject: signature.subject,
    text: signature.text,
    html: signature.html,
  });
  res.status(200).json({
    success: true,
    message: `Email signature sent to ${employee.email.trim()}`,
  });
};
