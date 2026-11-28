export const getPayslipPassword = (
  dateOfBirth: Date | string | null | undefined,
) => {
  if (!dateOfBirth) {
    throw {
      statusCode: 409,
      message:
        "A date of birth is required to issue a password-protected payslip",
    };
  }
  const date = new Date(dateOfBirth);
  if (Number.isNaN(date.getTime())) {
    throw {
      statusCode: 409,
      message:
        "A valid date of birth is required to issue a password-protected payslip",
    };
  }
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).formatToParts(date);
  const day = parts.find((part) => part.type === "day")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  const year = parts.find((part) => part.type === "year")?.value;
  if (!day || !month || !year) {
    throw {
      statusCode: 409,
      message:
        "A valid date of birth is required to issue a password-protected payslip",
    };
  }
  return `${day}${month}${year}`;
};
