export const swaggerSpec = {
  openapi: "3.0.0",
  info: {
    title: "Hansaria Book Attendance API",
    version: "1.0.0",
    description:
      "Hansaria Book API for employee attendance, face verification, shifts, leave, and workforce reporting.",
  },
  servers: [{ url: "http://localhost:5000" }],
  components: {
    securitySchemes: {
      bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" },
    },
  },
  paths: {
    "/api/auth/register": {
      post: {
        summary: "Register a new user account",
        responses: { "201": { description: "User created" } },
      },
    },
    "/api/auth/login": {
      post: {
        summary: "Authenticate a user and issue a JWT",
        responses: { "200": { description: "Login successful" } },
      },
    },
    "/api/auth/logout": {
      post: {
        summary: "Log out the current user session",
        responses: { "200": { description: "Logged out" } },
      },
    },
    "/api/auth/refresh": {
      post: {
        summary: "Rotate the refresh session and issue a new access JWT",
        responses: { "200": { description: "Session refreshed" } },
      },
    },
    "/api/auth/me": {
      get: {
        summary: "Get current authenticated user",
        responses: { "200": { description: "Current user data" } },
      },
    },
    "/api/auth/demo-credentials": {
      get: {
        summary: "Get demo credentials (development only)",
        responses: {
          "200": {
            description: "Demo accounts, including the configured demo admin OTP",
          },
        },
      },
    },
    "/api/users": {
      get: { summary: "List users", security: [{ bearerAuth: [] }] },
    },
    "/api/users/{id}": {
      get: { summary: "Get user by ID" },
      put: { summary: "Update user" },
      delete: { summary: "Delete user" },
    },
    "/api/branches": {
      get: { summary: "List branches" },
      post: { summary: "Create branch" },
    },
    "/api/branches/{id}": {
      get: { summary: "Get branch" },
      put: { summary: "Update branch" },
      delete: { summary: "Delete branch" },
    },
    "/api/departments": {
      get: { summary: "List departments" },
      post: { summary: "Create department" },
    },
    "/api/departments/{id}": {
      get: { summary: "Get department" },
      put: { summary: "Update department" },
      delete: { summary: "Delete department" },
    },
    "/api/designations": {
      get: { summary: "List designations" },
      post: { summary: "Create designation" },
    },
    "/api/designations/{id}": {
      get: { summary: "Get designation" },
      put: { summary: "Update designation" },
      delete: { summary: "Delete designation" },
    },
    "/api/shifts": {
      get: { summary: "List shifts" },
      post: { summary: "Create shift" },
    },
    "/api/shifts/{id}": {
      get: { summary: "Get shift" },
      put: { summary: "Update shift" },
      delete: { summary: "Delete shift" },
    },
    "/api/employees": {
      get: { summary: "List employees" },
      post: { summary: "Create employee" },
    },
    "/api/employees/{id}": {
      get: { summary: "Get employee" },
      put: { summary: "Update employee" },
      delete: { summary: "Delete employee" },
    },
    "/api/employees/{id}/status": {
      patch: { summary: "Update employee status" },
    },
    "/api/attendance-records": { get: { summary: "List attendance records" } },
    "/api/attendance-records/{id}": {
      get: { summary: "Get attendance record" },
      put: { summary: "Update attendance record" },
    },
    "/api/attendance/today": {
      get: { summary: "Get today's attendance record" },
    },
    "/api/attendance/punch-in": { post: { summary: "Punch in" } },
    "/api/attendance/punch-out": { post: { summary: "Punch out" } },
    "/api/attendance/muster-roll": { get: { summary: "Get muster roll" } },
    "/api/attendance/summary": { get: { summary: "Get attendance summary" } },
    "/api/attendance/monthly-report": {
      get: { summary: "Download monthly attendance data" },
    },
    "/api/leave-types": {
      get: { summary: "List leave types" },
      post: { summary: "Create leave type" },
    },
    "/api/leave-types/{id}": {
      get: { summary: "Get leave type" },
      put: { summary: "Update leave type" },
      delete: { summary: "Delete leave type" },
    },
    "/api/leave-requests": {
      get: { summary: "List leave requests" },
      post: { summary: "Create leave request" },
    },
    "/api/leave-requests/{id}": {
      get: { summary: "Get leave request" },
      delete: { summary: "Delete leave request" },
    },
    "/api/leave-requests/{id}/approve": {
      patch: { summary: "Approve leave request" },
    },
    "/api/leave-requests/{id}/reject": {
      patch: { summary: "Reject leave request" },
    },
    "/api/leave-balances": {
      get: { summary: "List leave balances" },
      post: { summary: "Assign employee annual leave balance" },
    },
    "/api/leave-balances/{id}": { get: { summary: "Get leave balance" } },
    "/api/salary-structures": {
      get: { summary: "List salary structures" },
      post: { summary: "Create salary structure" },
    },
    "/api/salary-structures/{id}": {
      get: { summary: "Get salary structure" },
      put: { summary: "Update salary structure" },
    },
    "/api/payroll-runs": { get: { summary: "List payroll runs" } },
    "/api/payroll-runs/{id}": {
      get: { summary: "Get payroll run" },
      delete: { summary: "Delete payroll run" },
    },
    "/api/payroll-runs/calculate": { post: { summary: "Calculate payroll" } },
    "/api/payroll-runs/{id}/approve": {
      patch: { summary: "Approve payroll run" },
    },
    "/api/payroll-runs/{id}/lock": { patch: { summary: "Lock payroll run" } },
    "/api/payroll-imports": {
      get: { summary: "List payroll import batches" },
      post: { summary: "Upload a payroll register for approval" },
    },
    "/api/payroll-imports/{id}": {
      get: { summary: "Get payroll import batch details" },
    },
    "/api/payroll-imports/{id}/approve": {
      patch: { summary: "Approve payroll import and issue payslips" },
    },
    "/api/payroll-imports/{id}/reject": {
      patch: { summary: "Reject payroll import" },
    },
    "/api/payslips": { get: { summary: "List payslips" } },
    "/api/payslips/{id}": { get: { summary: "Get payslip" } },
    "/api/payslips/{id}/pdf": { get: { summary: "Download payslip PDF" } },
    "/api/payslip-template": {
      get: { summary: "Get payslip template" },
      put: { summary: "Update payslip template" },
    },
  },
};
