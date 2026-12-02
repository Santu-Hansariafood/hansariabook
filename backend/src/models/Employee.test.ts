import assert from "node:assert/strict";
import test from "node:test";
import Employee from "./Employee";

test("never serializes encrypted identity, bank, or education fields", () => {
  const employee = new Employee({
    email: "employee@example.com",
    aadhaarEncrypted: "encrypted-aadhaar",
    panEncrypted: "encrypted-pan",
    voterIdEncrypted: "encrypted-voter-id",
    bankAccountEncrypted: "encrypted-account",
    education: {
      secondary: {
        institution: "School",
        boardOrUniversity: "Board",
        passingYear: 2010,
        marksOrGrade: "80%",
      },
      higherSecondary: {
        institution: "Higher Secondary School",
        boardOrUniversity: "Board",
        passingYear: 2012,
        marksOrGrade: "80%",
      },
      graduation: {
        institution: "College",
        boardOrUniversity: "University",
        passingYear: 2016,
        marksOrGrade: "80%",
      },
      masters: {
        institution: "University",
        boardOrUniversity: "University",
        passingYear: 2018,
        marksOrGrade: "80%",
      },
    },
  });

  for (const serialized of [employee.toObject(), employee.toJSON()]) {
    assert.equal("aadhaarEncrypted" in serialized, false);
    assert.equal("panEncrypted" in serialized, false);
    assert.equal("voterIdEncrypted" in serialized, false);
    assert.equal("bankAccountEncrypted" in serialized, false);
    assert.equal("education" in serialized, false);
  }
});

test("marks private fields as excluded from default database projections", () => {
  assert.equal(Employee.schema.path("aadhaarEncrypted")?.options.select, false);
  assert.equal(Employee.schema.path("panEncrypted")?.options.select, false);
  assert.equal(Employee.schema.path("voterIdEncrypted")?.options.select, false);
  assert.equal(
    Employee.schema.path("bankAccountEncrypted")?.options.select,
    false,
  );
  assert.equal(Employee.schema.path("education")?.options.select, false);
});

test("requires a guardian name and a valid emergency contact number", async () => {
  const employee = new Employee({
    guardianName: "Alex Morgan",
    emergencyContactNumber: "+91 9876543210",
  });
  const validContactError = await employee.validate().then(
    () => null,
    (error) => error,
  );
  assert.equal(validContactError?.errors.guardianName, undefined);
  assert.equal(validContactError?.errors.emergencyContactNumber, undefined);

  const missingContactError = await new Employee().validate().then(
    () => null,
    (error) => error,
  );
  assert.ok(missingContactError?.errors.guardianName);
  assert.ok(missingContactError?.errors.emergencyContactNumber);
});

test("supports secondary-only education and optional additional qualifications", async () => {
  const employee = new Employee({
    education: {
      secondary: {
        institution: "School",
        boardOrUniversity: "Board",
        passingYear: 2010,
        marksOrGrade: "80%",
      },
      additional: [
        {
          qualification: "DIPLOMA",
          institution: "College",
          boardOrUniversity: "Technical Board",
          passingYear: 2014,
          marksOrGrade: "Pass",
        },
      ],
    },
  });
  const error = await employee.validate().then(
    () => null,
    (validationError) => validationError,
  );

  assert.equal(error?.errors.education, undefined);
  assert.equal(error?.errors["education.secondary"], undefined);
  assert.equal(error?.errors["education.additional.0"], undefined);
});

test("allows education and PF UAN to be omitted but validates PF UAN when supplied", async () => {
  const employeeWithoutOptionalDetails = new Employee();
  const omittedDetailsError = await employeeWithoutOptionalDetails
    .validate()
    .then(() => null, (error) => error);

  assert.equal(omittedDetailsError?.errors.education, undefined);
  assert.equal(omittedDetailsError?.errors.pfUan, undefined);

  const invalidPfUanEmployee = new Employee({ pfUan: "12345" });
  const invalidPfUanError = await invalidPfUanEmployee
    .validate()
    .then(() => null, (error) => error);
  assert.ok(invalidPfUanError?.errors.pfUan);
});

test("defaults new and legacy employees to face-only attendance", () => {
  const employee = new Employee();
  assert.equal(employee.attendanceMode, "FACE_ONLY");
});

test("accepts location-enabled face attendance and rejects unknown modes", async () => {
  const locationEnabledEmployee = new Employee({
    attendanceMode: "FACE_WITH_LOCATION",
  });
  const validModeError = await locationEnabledEmployee
    .validate()
    .then(() => null, (error) => error);
  assert.equal(
    validModeError?.errors.attendanceMode,
    undefined,
  );

  const invalidEmployee = new Employee({ attendanceMode: "GPS" });
  const invalidModeError = await invalidEmployee
    .validate()
    .then(() => null, (error) => error);
  assert.ok(invalidModeError?.errors.attendanceMode);
});

test("accepts supported blood groups and rejects values outside the dropdown options", async () => {
  const validEmployee = new Employee({ bloodGroup: "AB-" });
  const validBloodGroupError = await validEmployee
    .validate()
    .then(() => null, (error) => error);
  assert.equal(validBloodGroupError?.errors.bloodGroup, undefined);

  const invalidEmployee = new Employee({ bloodGroup: "C+" });
  const invalidBloodGroupError = await invalidEmployee
    .validate()
    .then(() => null, (error) => error);
  assert.ok(invalidBloodGroupError?.errors.bloodGroup);
});
