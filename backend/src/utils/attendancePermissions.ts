export const requireEmployeeFacePunch = (role: string) => {
  if (role === "employee") {
    throw {
      statusCode: 403,
      message: "Employee attendance must be recorded using face verification.",
    };
  }
};
