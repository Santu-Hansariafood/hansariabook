export const employeeFieldRegex = {
  name: /^[\p{L}\p{M}][\p{L}\p{M} .'’-]{0,119}$/u,
  mobile: /^(?:\+?91[\s-]?)?[6-9]\d{9}$/,
  pfUan: /^\d{12}$/,
  pan: /^[A-Za-z]{5}\d{4}[A-Za-z]$/,
  aadhaar: /^[2-9]\d{11}$/,
  email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
  voterId: /^[A-Za-z0-9]{8,12}$/,
  bankAccount: /^\d{9,18}$/,
  ifsc: /^[A-Za-z]{4}0[A-Za-z0-9]{6}$/,
  pinCode: /^\d{6}$/,
  passingYear: /^\d{4}$/,
};

export const employeeGenders = [
  "FEMALE",
  "MALE",
  "NON_BINARY",
  "OTHER",
] as const;
export type EmployeeGender = (typeof employeeGenders)[number];

export const employeeBloodGroups = [
  "A+",
  "A-",
  "B+",
  "B-",
  "AB+",
  "AB-",
  "O+",
  "O-",
] as const;
export type EmployeeBloodGroup = (typeof employeeBloodGroups)[number];

const aadhaarVerhoeffD = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 2, 3, 4, 0, 6, 7, 8, 9, 5],
  [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
  [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
  [4, 0, 1, 2, 3, 9, 5, 6, 7, 8],
  [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
  [6, 5, 9, 8, 7, 1, 0, 4, 3, 2],
  [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
  [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
  [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
];
const aadhaarVerhoeffP = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 5, 7, 6, 2, 8, 3, 0, 9, 4],
  [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
  [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
  [9, 4, 5, 3, 1, 2, 6, 8, 7, 0],
  [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
  [2, 7, 9, 3, 8, 0, 6, 4, 1, 5],
  [7, 0, 4, 6, 9, 1, 3, 2, 5, 8],
];

export const normalizeEmployeeMobile = (value: unknown) =>
  typeof value === "string" ? value.trim().replace(/[\s-]/g, "") : "";

export const isValidEmployeeName = (value: unknown) =>
  typeof value === "string" && employeeFieldRegex.name.test(value.trim());

export const isValidEmployeeMobile = (value: unknown) =>
  employeeFieldRegex.mobile.test(
    typeof value === "string" ? value.trim() : "",
  );

export const isValidEmployeeDateOfBirth = (value: unknown) => {
  let date: Date;
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    date = new Date(`${value}T00:00:00.000Z`);
  } else if (value instanceof Date) {
    date = value;
  } else {
    return false;
  }
  if (Number.isNaN(date.getTime())) return false;

  const dateOnly = date.toISOString().slice(0, 10);
  if (typeof value === "string" && dateOnly !== value) return false;
  return dateOnly <= new Date().toISOString().slice(0, 10);
};

export const isValidEmployeeGender = (
  value: unknown,
): value is EmployeeGender =>
  typeof value === "string" &&
  employeeGenders.some((gender) => gender === value);

export const isValidEmployeeBloodGroup = (
  value: unknown,
): value is EmployeeBloodGroup =>
  typeof value === "string" &&
  employeeBloodGroups.some((bloodGroup) => bloodGroup === value);

export const isValidPfUan = (value: unknown) =>
  typeof value === "string" && employeeFieldRegex.pfUan.test(value.trim());

export const isValidPan = (value: unknown) =>
  typeof value === "string" &&
  employeeFieldRegex.pan.test(value.trim().toUpperCase());

export const isValidAadhaar = (value: string) => {
  if (!employeeFieldRegex.aadhaar.test(value)) return false;
  let checksum = 0;
  const digits = value.split("").reverse().map(Number);
  for (let index = 0; index < digits.length; index += 1) {
    checksum =
      aadhaarVerhoeffD[checksum][aadhaarVerhoeffP[index % 8][digits[index]]];
  }
  return checksum === 0;
};

export const isValidEmailAddress = (value: unknown) =>
  typeof value === "string" &&
  value.length <= 254 &&
  employeeFieldRegex.email.test(value.trim());

export const isValidIfsc = (value: string) =>
  employeeFieldRegex.ifsc.test(value);
