import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { after, test } from "node:test";
import {
  encryptEmployeePrivateValue,
  normalizeEmployeeEmail,
  prepareEmployeePrivateData,
} from "./employeeRegistrationService";
import {
  isValidAadhaar,
  isValidEmployeeMobile,
  isValidEmployeeName,
  isValidPan,
  isValidPfUan,
} from "../utils/employeeFieldValidation";

const previousEncryptionKey = process.env.EMPLOYEE_PII_ENCRYPTION_KEY;
process.env.EMPLOYEE_PII_ENCRYPTION_KEY = randomBytes(32).toString("base64");
after(() => {
  if (previousEncryptionKey === undefined) {
    delete process.env.EMPLOYEE_PII_ENCRYPTION_KEY;
  } else {
    process.env.EMPLOYEE_PII_ENCRYPTION_KEY = previousEncryptionKey;
  }
});

const validEducation = {
  secondary: {
    institution: "School",
    boardOrUniversity: "State Board",
    passingYear: "2010",
    marksOrGrade: "80%",
  },
  higherSecondary: {
    institution: "Higher Secondary School",
    boardOrUniversity: "State Board",
    passingYear: "2012",
    marksOrGrade: "8.0 CGPA",
  },
  graduation: {
    institution: "College",
    boardOrUniversity: "State University",
    passingYear: "2016",
    marksOrGrade: "75%",
  },
  masters: {
    institution: "University",
    boardOrUniversity: "State University",
    passingYear: "2018",
    marksOrGrade: "8.5 CGPA",
  },
};

const validPrivateData = {
  aadhaarNumber: "200000000009",
  panNumber: "ABCDE1234F",
  voterId: "",
  bankAccountNumber: "123456789",
  ifscCode: "HDFC0000001",
  education: validEducation,
};

const hasMessage =
  (message: string) =>
  (error: unknown): boolean =>
    typeof error === "object" &&
    error !== null &&
    "message" in error &&
    error.message === message;

test("validates Aadhaar format and Verhoeff checksum", () => {
  assert.equal(isValidAadhaar("200000000009"), true);
  assert.equal(isValidAadhaar("200000000008"), false);
  assert.equal(isValidAadhaar("100000000009"), false);
});

test("validates name, Indian mobile, PF UAN, PAN, and email formats", () => {
  assert.equal(isValidEmployeeName("Mary-Jane O'Connor"), true);
  assert.equal(isValidEmployeeName("Employee123"), false);
  assert.equal(isValidEmployeeMobile("+91 9876543210"), true);
  assert.equal(isValidEmployeeMobile("1234567890"), false);
  assert.equal(isValidPfUan("123456789012"), true);
  assert.equal(isValidPfUan("12345"), false);
  assert.equal(isValidPan("ABCDE1234F"), true);
  assert.equal(isValidPan("ABCDE12345"), false);
});

test("validates required private details and encrypts identifiers", () => {
  const data = prepareEmployeePrivateData(validPrivateData, true);

  assert.equal(data.education?.secondary?.passingYear, 2010);
  assert.equal("voterIdEncrypted" in data, false);
  assert.ok(data.aadhaarEncrypted);
  assert.ok(data.panEncrypted);
  assert.ok(data.bankAccountEncrypted);
  assert.equal(data.ifscCode, "HDFC0000001");
  assert.equal(data.aadhaarEncrypted.includes("200000000009"), false);
  assert.equal(data.panEncrypted.includes("ABCDE1234F"), false);
  assert.equal(data.bankAccountEncrypted.includes("123456789"), false);
  assert.notEqual(
    encryptEmployeePrivateValue("200000000009"),
    encryptEmployeePrivateValue("200000000009"),
  );
});

test("rejects invalid identifiers and incomplete supplied education", () => {
  assert.throws(
    () =>
      prepareEmployeePrivateData(
        { ...validPrivateData, aadhaarNumber: "200000000008" },
        true,
      ),
    hasMessage("Aadhaar number must be valid and pass its checksum"),
  );
  assert.throws(
    () =>
      prepareEmployeePrivateData(
        { ...validPrivateData, panNumber: "INVALID1234" },
        true,
      ),
    hasMessage("PAN must use the valid 10-character format"),
  );
  assert.throws(
    () =>
      prepareEmployeePrivateData(
        {
          ...validPrivateData,
          education: {
            ...validEducation,
            secondary: {
              ...validEducation.secondary,
              institution: "",
            },
          },
        },
        true,
      ),
    hasMessage("Secondary institution is required"),
  );
});

test("accepts any complete education record without requiring Secondary", () => {
  const data = prepareEmployeePrivateData(
    {
      ...validPrivateData,
      education: { graduation: validEducation.graduation },
    },
    true,
  );

  assert.equal(data.education?.secondary, undefined);
  assert.equal(data.education?.graduation?.passingYear, 2016);
  assert.equal(data.education?.additional?.length, 0);
});

test("accepts no education details for a new employee", () => {
  const data = prepareEmployeePrivateData(
    { ...validPrivateData, education: undefined },
    true,
  );

  assert.equal(data.education, undefined);
});

test("validates additional education choices and retains partial edit input", () => {
  const education = {
    secondary: {
      institution: "",
      boardOrUniversity: "",
      passingYear: "",
      marksOrGrade: "",
    },
    additional: [
      {
        qualification: "OTHER",
        customQualification: "Vocational course",
        institution: "Training Center",
        boardOrUniversity: "State Board",
        passingYear: "2020",
        marksOrGrade: "Pass",
      },
    ],
  };
  const data = prepareEmployeePrivateData(
    { ...validPrivateData, education },
    false,
  );

  assert.equal(data.education?.secondary, undefined);
  assert.equal(
    data.education?.additional?.[0]?.customQualification,
    "Vocational course",
  );
  assert.throws(
    () =>
      prepareEmployeePrivateData(
        {
          ...validPrivateData,
          education: {
            ...education,
            additional: [{ ...education.additional[0], qualification: "UNLISTED" }],
          },
        },
        false,
      ),
    hasMessage("Additional education 1 has an invalid qualification"),
  );
  assert.throws(
    () =>
      prepareEmployeePrivateData(
        {
          ...validPrivateData,
          education: {
            ...education,
            additional: [
              { ...education.additional[0], customQualification: "  " },
            ],
          },
        },
        false,
      ),
    hasMessage("Additional education 1 qualification is required"),
  );
});

test("normalizes and validates employee email addresses", () => {
  assert.equal(normalizeEmployeeEmail(" HR@Example.COM "), "hr@example.com");
  assert.throws(
    () => normalizeEmployeeEmail("not-an-email"),
    hasMessage("Enter a valid email address"),
  );
});
