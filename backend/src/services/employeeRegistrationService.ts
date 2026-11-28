import { createCipheriv, randomBytes } from "node:crypto";
import {
  employeeFieldRegex,
  isValidAadhaar,
  isValidEmailAddress,
  isValidIfsc,
  isValidPan,
} from "../utils/employeeFieldValidation";

export interface EmployeeEducationRecord {
  institution: string;
  boardOrUniversity: string;
  passingYear: number;
  marksOrGrade: string;
}

export type EmployeeEducation = Record<
  "secondary" | "higherSecondary" | "graduation" | "masters",
  EmployeeEducationRecord
>;

export interface EmployeeBankDetails {
  ifscCode: string;
  bankName: string;
  branchName: string;
  address: string;
  city: string;
  district: string;
  state: string;
}

const invalidInput = (message: string): never => {
  throw { statusCode: 400, message };
};

const getEncryptionKey = () => {
  const encoded = process.env.EMPLOYEE_PII_ENCRYPTION_KEY?.trim();
  if (!encoded) {
    throw new Error(
      "EMPLOYEE_PII_ENCRYPTION_KEY must be configured before employee identity details can be stored",
    );
  }
  const key = Buffer.from(encoded, "base64");
  if (key.length !== 32 || key.toString("base64") !== encoded) {
    throw new Error(
      "EMPLOYEE_PII_ENCRYPTION_KEY must be a base64-encoded 32-byte key",
    );
  }
  return key;
};

export const validateEmployeePiiEncryptionKey = () => {
  getEncryptionKey();
};

export const encryptEmployeePrivateValue = (value: string) => {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", getEncryptionKey(), iv);
  const ciphertext = Buffer.concat([
    cipher.update(value, "utf8"),
    cipher.final(),
  ]);
  return `v1:${iv.toString("hex")}:${cipher.getAuthTag().toString("hex")}:${ciphertext.toString("base64")}`;
};

const readIdentityField = (
  body: Record<string, unknown>,
  field: string,
  label: string,
  required: boolean,
) => {
  const raw = body[field];
  if (raw === undefined || raw === null || raw === "") {
    if (required) invalidInput(`${label} is required`);
    return "";
  }
  if (typeof raw !== "string") {
    return invalidInput(`${label} must be a text value`);
  }
  return raw.trim();
};

const readEducation = (
  value: unknown,
  required: boolean,
): EmployeeEducation | undefined => {
  const levels = [
    ["secondary", "Secondary"],
    ["higherSecondary", "Higher Secondary"],
    ["graduation", "Graduation"],
    ["masters", "Masters"],
  ] as const;
  if (value !== undefined && value !== null && typeof value !== "object") {
    invalidInput("Education details must be an object");
  }
  const source = (value ?? {}) as Record<string, unknown>;
  const hasAnyValue = levels.some(([key]) => {
    const record = source[key];
    return (
      record &&
      typeof record === "object" &&
      Object.values(record).some((field) => field !== undefined && field !== "")
    );
  });
  if (!required && !hasAnyValue) return undefined;

  const currentYear = new Date().getFullYear();
  const education = {} as EmployeeEducation;
  for (const [key, label] of levels) {
    const record = source[key];
    if (!record || typeof record !== "object" || Array.isArray(record)) {
      invalidInput(`${label} education details are required`);
    }
    const fields = record as Record<string, unknown>;
    const institution = readIdentityField(
      fields,
      "institution",
      `${label} institution`,
      true,
    );
    const boardOrUniversity = readIdentityField(
      fields,
      "boardOrUniversity",
      `${label} board / university`,
      true,
    );
    const yearValue = fields.passingYear;
    const yearText =
      typeof yearValue === "number" ? String(yearValue) : yearValue;
    if (
      typeof yearText !== "string" ||
      !employeeFieldRegex.passingYear.test(yearText)
    ) {
      invalidInput(`${label} passing year must be a four-digit year`);
    }
    const passingYear = Number(yearText);
    if (passingYear < 1900 || passingYear > currentYear) {
      invalidInput(`${label} passing year must be between 1900 and ${currentYear}`);
    }
    const marksOrGrade = readIdentityField(
      fields,
      "marksOrGrade",
      `${label} marks / CGPA`,
      true,
    );
    if (institution.length > 160 || boardOrUniversity.length > 160) {
      invalidInput(`${label} institution and board / university must be 160 characters or fewer`);
    }
    if (marksOrGrade.length > 32) {
      invalidInput(`${label} marks / CGPA must be 32 characters or fewer`);
    }
    education[key] = {
      institution,
      boardOrUniversity,
      passingYear,
      marksOrGrade,
    };
  }
  return education;
};

export const normalizeEmployeeEmail = (value: unknown) => {
  if (typeof value !== "string" || value.trim() === "") {
    return invalidInput("Email is required");
  }
  const email = value.trim().toLowerCase();
  if (!isValidEmailAddress(email)) {
    invalidInput("Enter a valid email address");
  }
  return email;
};

export const prepareEmployeePrivateData = (
  body: Record<string, unknown>,
  required: boolean,
) => {
  const aadhaar = readIdentityField(body, "aadhaarNumber", "Aadhaar number", required)
    .replace(/[\s-]/g, "");
  const pan = readIdentityField(body, "panNumber", "PAN", required).toUpperCase();
  const voterId = readIdentityField(body, "voterId", "Voter ID", false)
    .replace(/[\s-]/g, "")
    .toUpperCase();
  const bankAccount = readIdentityField(
    body,
    "bankAccountNumber",
    "Bank account number",
    required,
  ).replace(/[\s-]/g, "");
  const ifscCode = readIdentityField(body, "ifscCode", "IFSC code", required)
    .toUpperCase();

  if (aadhaar && !isValidAadhaar(aadhaar)) {
    invalidInput("Aadhaar number must be valid and pass its checksum");
  }
  if (pan && !isValidPan(pan)) {
    invalidInput("PAN must use the valid 10-character format");
  }
  if (voterId && !employeeFieldRegex.voterId.test(voterId)) {
    invalidInput("Voter ID must contain 8 to 12 letters or digits");
  }
  if (bankAccount && !employeeFieldRegex.bankAccount.test(bankAccount)) {
    invalidInput("Bank account number must contain 9 to 18 digits");
  }
  if (ifscCode && !isValidIfsc(ifscCode)) {
    invalidInput("Enter a valid 11-character IFSC code");
  }

  const education = readEducation(body.education, required);
  return {
    ...(aadhaar && { aadhaarEncrypted: encryptEmployeePrivateValue(aadhaar) }),
    ...(pan && { panEncrypted: encryptEmployeePrivateValue(pan) }),
    ...(voterId && { voterIdEncrypted: encryptEmployeePrivateValue(voterId) }),
    ...(bankAccount && {
      bankAccountEncrypted: encryptEmployeePrivateValue(bankAccount),
    }),
    ...(ifscCode && { ifscCode }),
    ...(education && { education }),
  };
};
