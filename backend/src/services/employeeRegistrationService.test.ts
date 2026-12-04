import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { after, test } from "node:test";
import {
  encryptEmployeePrivateValue,
  mergeEmployeeEducation,
  normalizeEmployeeEmail,
  prepareEmployeeContactData,
  prepareEmployeePrivateData,
} from "./employeeRegistrationService";
import {
  isValidAadhaar,
  isValidEmployeeBloodGroup,
  isValidEmployeeDateOfBirth,
  isValidEmployeeGender,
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

test("validates required employee date of birth, gender, and blood group values", () => {
  assert.equal(isValidEmployeeDateOfBirth("2000-02-29"), true);
  assert.equal(isValidEmployeeDateOfBirth("2001-02-29"), false);
  assert.equal(isValidEmployeeDateOfBirth("2099-01-01"), false);
  assert.equal(isValidEmployeeGender("FEMALE"), true);
  assert.equal(isValidEmployeeGender(""), false);
  assert.equal(isValidEmployeeBloodGroup("O+"), true);
  assert.equal(isValidEmployeeBloodGroup("C+"), false);
});

test("validates required private details and encrypts identifiers", () => {
  const data = prepareEmployeePrivateData(validPrivateData, true);

  assert.equal(data.education?.secondary?.passingYear, 2010);
  assert.equal(data.highestEducation, "MASTERS");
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
  assert.equal(data.highestEducation, "GRADUATION");
});

test("accepts no education details for a new employee", () => {
  const data = prepareEmployeePrivateData(
    { ...validPrivateData, education: undefined },
    true,
  );

  assert.equal(data.education, undefined);
  assert.equal(data.highestEducation, undefined);
});

test("supports a No education selection without persisting education records", () => {
  const data = prepareEmployeePrivateData(
    {
      ...validPrivateData,
      highestEducation: "NONE",
      education: {
        secondary: {
          institution: "",
          boardOrUniversity: "",
          passingYear: "",
          marksOrGrade: "",
        },
      },
    },
    true,
  );

  assert.equal(data.highestEducation, "NONE");
  assert.equal(data.education, undefined);
  assert.throws(
    () =>
      prepareEmployeePrivateData(
        {
          ...validPrivateData,
          highestEducation: "NONE",
          education: validEducation,
        },
        true,
      ),
    hasMessage("Education details must be empty when No education is selected"),
  );
  assert.throws(
    () =>
      prepareEmployeePrivateData(
        {
          ...validPrivateData,
          highestEducation: "SECONDARY",
          education: { masters: validEducation.masters },
        },
        true,
      ),
    hasMessage(
      "masters details cannot be above the selected highest education level",
    ),
  );
  assert.throws(
    () =>
      prepareEmployeePrivateData(
        { ...validPrivateData, highestEducation: "UNSUPPORTED" },
        true,
      ),
    hasMessage("Select a valid highest education level"),
  );
});

test("requires valid guardian and emergency contact details", () => {
  assert.deepEqual(
    prepareEmployeeContactData({
      guardianName: "  Alex Morgan  ",
      emergencyContactNumber: " +91 9876543210 ",
    }),
    {
      guardianName: "Alex Morgan",
      emergencyContactNumber: "+91 9876543210",
    },
  );
  assert.throws(
    () =>
      prepareEmployeeContactData({
        guardianName: "",
        emergencyContactNumber: "+91 9876543210",
      }),
    hasMessage("Guardian name is required"),
  );
  assert.throws(
    () =>
      prepareEmployeeContactData({
        guardianName: "Alex Morgan",
        emergencyContactNumber: "1234567890",
      }),
    hasMessage("Enter a valid emergency contact number"),
  );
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

test("replaces loaded education without duplicating additional records", () => {
  const record = {
    institution: "Training Center",
    boardOrUniversity: "State Board",
    passingYear: 2020,
    marksOrGrade: "Pass",
    qualification: "OTHER" as const,
  };
  const saved = { additional: [record] };
  const edited = { additional: [record] };

  assert.deepEqual(mergeEmployeeEducation(saved, edited, true), edited);
  assert.equal(mergeEmployeeEducation(saved, edited, true)?.additional?.length, 1);
  assert.equal(mergeEmployeeEducation(saved, undefined, true), undefined);
  assert.equal(mergeEmployeeEducation(saved, edited)?.additional?.length, 2);
});

test("normalizes and validates employee email addresses", () => {
  assert.equal(normalizeEmployeeEmail(" HR@Example.COM "), "hr@example.com");
  assert.throws(
    () => normalizeEmployeeEmail("not-an-email"),
    hasMessage("Enter a valid email address"),
  );
});
