import { createCipheriv, randomBytes } from "node:crypto";
import {
  employeeFieldRegex,
  isValidAadhaar,
  isValidEmailAddress,
  isValidEmployeeMobile,
  isValidEmployeeName,
  isValidIfsc,
  isValidPan,
} from "../utils/employeeFieldValidation";

export interface EmployeeEducationRecord {
  institution: string;
  boardOrUniversity: string;
  passingYear: number;
  marksOrGrade: string;
}

export interface EmployeeAdditionalEducation extends EmployeeEducationRecord {
  qualification:
    | "HIGHER_SECONDARY"
    | "GRADUATION"
    | "MASTERS"
    | "DIPLOMA"
    | "ITI"
    | "CERTIFICATE"
    | "DOCTORATE"
    | "OTHER";
  customQualification?: string;
}

export interface EmployeeEducation {
  secondary?: EmployeeEducationRecord;
  higherSecondary?: EmployeeEducationRecord;
  graduation?: EmployeeEducationRecord;
  masters?: EmployeeEducationRecord;
  additional?: EmployeeAdditionalEducation[];
}

export type EmployeeHighestEducation =
  | "NONE"
  | "SECONDARY"
  | "HIGHER_SECONDARY"
  | "GRADUATION"
  | "MASTERS";

export interface EmployeeBankDetails {
  ifscCode: string;
  bankName: string;
  branchName: string;
  address: string;
  city: string;
  district: string;
  state: string;
}

export const mergeEmployeeEducation = (
  current: EmployeeEducation | undefined,
  submitted: EmployeeEducation | undefined,
  replace = false,
): EmployeeEducation | undefined => {
  if (replace) return submitted;
  if (!current && !submitted) return undefined;
  return {
    ...current,
    ...submitted,
    additional: [
      ...(current?.additional ?? []),
      ...(submitted?.additional ?? []),
    ],
  };
};

const invalidInput = (message: string): never => {
  throw { statusCode: 400, message };
};

const employeeEducationQualifications = [
  "HIGHER_SECONDARY",
  "GRADUATION",
  "MASTERS",
  "DIPLOMA",
  "ITI",
  "CERTIFICATE",
  "DOCTORATE",
  "OTHER",
] as const;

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
  const normalized = raw.trim();
  if (required && !normalized) {
    invalidInput(`${label} is required`);
  }
  return normalized;
};

const readEducation = (value: unknown): EmployeeEducation | undefined => {
  const levels = [
    ["secondary", "Secondary"],
    ["higherSecondary", "Higher Secondary"],
    ["graduation", "Graduation"],
    ["masters", "Masters"],
  ] as const;
  if (
    value !== undefined &&
    value !== null &&
    (typeof value !== "object" || Array.isArray(value))
  ) {
    invalidInput("Education details must be an object");
  }
  const source = (value ?? {}) as Record<string, unknown>;
  const currentYear = new Date().getFullYear();
  const education: EmployeeEducation = {};
  const hasAdditionalInput = source.additional !== undefined;
  if (hasAdditionalInput && !Array.isArray(source.additional)) {
    invalidInput("Additional education details must be a list");
  }
  const additionalInput = (source.additional ?? []) as unknown[];
  if (additionalInput.length > 10) {
    invalidInput("At most 10 additional education records are allowed");
  }

  const parseRecord = (
    record: unknown,
    label: string,
    recordRequired: boolean,
  ): EmployeeEducationRecord | undefined => {
    if (record === undefined || record === null || record === "") {
      if (recordRequired) invalidInput(`${label} education details are required`);
      return undefined;
    }
    if (typeof record !== "object" || Array.isArray(record)) {
      invalidInput(`${label} education details must be an object`);
    }
    const fields = record as Record<string, unknown>;
    const hasRecordValues = [
      fields.institution,
      fields.boardOrUniversity,
      fields.passingYear,
      fields.marksOrGrade,
    ].some((field) => field !== undefined && field !== null && field !== "");
    if (!hasRecordValues && !recordRequired) return undefined;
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
      invalidInput(
        `${label} passing year must be between 1900 and ${currentYear}`,
      );
    }
    const marksOrGrade = readIdentityField(
      fields,
      "marksOrGrade",
      `${label} marks / CGPA`,
      true,
    );
    if (institution.length > 160 || boardOrUniversity.length > 160) {
      invalidInput(
        `${label} institution and board / university must be 160 characters or fewer`,
      );
    }
    if (marksOrGrade.length > 32) {
      invalidInput(`${label} marks / CGPA must be 32 characters or fewer`);
    }
    return { institution, boardOrUniversity, passingYear, marksOrGrade };
  };

  for (const [key, label] of levels) {
    const record = parseRecord(source[key], label, false);
    if (record) education[key] = record;
  }

  education.additional = additionalInput.map((entry, index) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      invalidInput(`Additional education ${index + 1} must be an object`);
    }
    const fields = entry as Record<string, unknown>;
    const qualification = employeeEducationQualifications.find(
      (option) => option === fields.qualification,
    );
    if (!qualification) {
      invalidInput(`Additional education ${index + 1} has an invalid qualification`);
    }
    const customQualification = readIdentityField(
      fields,
      "customQualification",
      `Additional education ${index + 1} qualification`,
      qualification === "OTHER",
    );
    if (customQualification.length > 120) {
      invalidInput("Custom qualification must be 120 characters or fewer");
    }
    const record = parseRecord(entry, `Additional education ${index + 1}`, true);
    if (!record) {
      invalidInput(`Additional education ${index + 1} is incomplete`);
    }
    return {
      ...record,
      qualification,
      ...(customQualification && { customQualification }),
    };
  });

  const hasEducation =
    Object.keys(education).some((key) => key !== "additional") ||
    education.additional.length > 0;
  if (!hasEducation) return undefined;
  return education;
};

const highestEducationValues: EmployeeHighestEducation[] = [
  "NONE",
  "SECONDARY",
  "HIGHER_SECONDARY",
  "GRADUATION",
  "MASTERS",
];

const inferHighestEducation = (
  education: EmployeeEducation | undefined,
): EmployeeHighestEducation | undefined => {
  if (education?.masters) return "MASTERS";
  if (education?.graduation) return "GRADUATION";
  if (education?.higherSecondary) return "HIGHER_SECONDARY";
  if (education?.secondary) return "SECONDARY";
  return undefined;
};

export const prepareEmployeeContactData = (body: Record<string, unknown>) => {
  const guardianName = readIdentityField(
    body,
    "guardianName",
    "Guardian name",
    true,
  );
  const emergencyContactNumber = readIdentityField(
    body,
    "emergencyContactNumber",
    "Emergency contact number",
    true,
  );
  if (!isValidEmployeeName(guardianName)) {
    invalidInput("Enter a valid guardian name");
  }
  if (!isValidEmployeeMobile(emergencyContactNumber)) {
    invalidInput("Enter a valid emergency contact number");
  }
  return { guardianName, emergencyContactNumber };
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

  const submittedEducation = readEducation(body.education);
  const highestEducation =
    body.highestEducation === undefined || body.highestEducation === ""
      ? inferHighestEducation(submittedEducation)
      : highestEducationValues.find(
          (level) => level === body.highestEducation,
        );
  if (
    body.highestEducation !== undefined &&
    body.highestEducation !== "" &&
    !highestEducation
  ) {
    invalidInput("Select a valid highest education level");
  }
  const selectedHighestEducation = highestEducation ?? undefined;
  const formalEducationLevels = [
    "secondary",
    "higherSecondary",
    "graduation",
    "masters",
  ] as const;
  if (selectedHighestEducation === "NONE" && submittedEducation) {
    invalidInput("Education details must be empty when No education is selected");
  }
  if (selectedHighestEducation && selectedHighestEducation !== "NONE") {
    const selectedRank = highestEducationValues.indexOf(
      selectedHighestEducation,
    );
    formalEducationLevels.forEach((key, index) => {
      if (index + 1 > selectedRank && submittedEducation?.[key]) {
        invalidInput(
          `${key} details cannot be above the selected highest education level`,
        );
      }
    });
  }
  const education =
    selectedHighestEducation === "NONE" ? undefined : submittedEducation;
  return {
    ...(aadhaar && { aadhaarEncrypted: encryptEmployeePrivateValue(aadhaar) }),
    ...(pan && { panEncrypted: encryptEmployeePrivateValue(pan) }),
    ...(voterId && { voterIdEncrypted: encryptEmployeePrivateValue(voterId) }),
    ...(bankAccount && {
      bankAccountEncrypted: encryptEmployeePrivateValue(bankAccount),
    }),
    ...(ifscCode && { ifscCode }),
    ...(education && { education }),
    ...(selectedHighestEducation && {
      highestEducation: selectedHighestEducation,
    }),
  };
};
