export const extractErrorMessage = (error: any): string => {
  if (error.response?.data?.message) {
    const message = error.response.data.message;
    const requestId = error.response.data.requestId;
    if (
      error.response.status >= 500 &&
      typeof requestId === "string" &&
      /^[a-zA-Z0-9-]{1,100}$/.test(requestId)
    ) {
      return `${message} (Reference ID: ${requestId})`;
    }
    return message;
  }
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
