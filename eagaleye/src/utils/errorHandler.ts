export const extractErrorMessage = (error: any): string => {
  if (error.response?.data?.message) return error.response.data.message;
  if (typeof error.response?.data?.error === "string")
    return error.response.data.error;
  const errs = error.response?.data?.errors;
  if (Array.isArray(errs) && errs.length)
    return errs[0].message || errs[0].msg || "Validation error";
  if (error.request && !error.response)
    return "Network error. Please check your connection and try again.";
  if (error.code === "ECONNABORTED")
    return "Request timed out. Please try again.";
  if (error.message) return error.message;
  return "An unexpected error occurred";
};
