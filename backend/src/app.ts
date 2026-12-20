import express from "express";
import cors from "cors";
import helmet from "helmet";
import path from "path";
import mongoose from "mongoose";
import swaggerUi from "swagger-ui-express";
import { getAllowedOrigins, getTrustProxyHops } from "./config/environment";
import { swaggerSpec } from "./config/swagger";
import { errorHandler } from "./middleware/errorHandler";
import { getSpaceByteMedia } from "./controllers/spaceByteMediaController";
import {
  assignRequestId,
  validateRequestKeys,
} from "./middleware/requestSecurity";
import { validateObjectIdReferences } from "./utils/requestValidation";
import authRoutes from "./routes/authRoutes";
import companyRoutes from "./routes/companyRoutes";
import userRoutes from "./routes/userRoutes";
import branchRoutes from "./routes/branchRoutes";
import departmentRoutes from "./routes/departmentRoutes";
import designationRoutes from "./routes/designationRoutes";
import shiftRoutes from "./routes/shiftRoutes";
import employeeRoutes from "./routes/employeeRoutes";
import attendanceRoutes from "./routes/attendanceRoutes";
import overtimeTimesheetRoutes from "./routes/overtimeTimesheetRoutes";
import leaveTypeRoutes from "./routes/leaveTypeRoutes";
import leaveRequestRoutes from "./routes/leaveRequestRoutes";
import leaveBalanceRoutes from "./routes/leaveBalanceRoutes";
import holidayRoutes from "./routes/holidayRoutes";
import officePolicyRoutes from "./routes/officePolicyRoutes";
import officeLocationRoutes from "./routes/officeLocationRoutes";
import salaryStructureRoutes from "./routes/salaryStructureRoutes";
import payrollRunRoutes from "./routes/payrollRunRoutes";
import payrollImportRoutes from "./routes/payrollImportRoutes";
import payslipRoutes from "./routes/payslipRoutes";
import payslipTemplateRoutes from "./routes/payslipTemplateRoutes";
import assetRoutes from "./routes/assetRoutes";
import supportTicketRoutes from "./routes/supportTicketRoutes";
import superAdminRoutes from "./routes/superAdminRoutes";
import calendarRoutes from "./routes/calendarRoutes";
import shiftReminderRoutes from "./routes/shiftReminderRoutes";

const app = express();
const allowedOrigins = new Set(getAllowedOrigins());

app.disable("x-powered-by");
app.set("trust proxy", getTrustProxyHops());
app.use(assignRequestId);
app.use(helmet());
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.has(origin)) return callback(null, true);
      return callback(null, false);
    },
    credentials: true,
  }),
);
app.use("/api", (_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
});
app.use(express.json({ limit: "1mb" }));
app.use(
  express.urlencoded({ extended: true, limit: "64kb", parameterLimit: 100 }),
);
app.use(validateRequestKeys);
app.use("/api", validateObjectIdReferences);
app.use("/uploads", express.static(path.join(__dirname, "../uploads")));
app.get("/media/spacebyte/:fileId", getSpaceByteMedia);

app.get("/health", (req, res) => {
  const databaseReady = mongoose.connection.readyState === 1;
  res.status(databaseReady ? 200 : 503).json({
    success: databaseReady,
    message: databaseReady
      ? "Server and database are healthy"
      : "Database connection is unavailable",
    statusCode: databaseReady ? 200 : 503,
    requestId: res.locals.requestId,
  });
});

app.get("/live", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "Backend process is running",
    statusCode: 200,
    requestId: res.locals.requestId,
  });
});

app.use("/api", (_req, res, next) => {
  if (mongoose.connection.readyState === 1) {
    next();
    return;
  }
  res.setHeader("Retry-After", "5");
  res.status(503).json({
    success: false,
    message: "Database is temporarily unavailable. Please retry shortly.",
    statusCode: 503,
    requestId: res.locals.requestId,
  });
});

if (process.env.NODE_ENV !== "production") {
  app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(swaggerSpec));
}

app.use("/api/auth", authRoutes);
app.use("/api/company", companyRoutes);
app.use("/api/super-admin", superAdminRoutes);
app.use("/api/users", userRoutes);
app.use("/api/branches", branchRoutes);
app.use("/api/departments", departmentRoutes);
app.use("/api/designations", designationRoutes);
app.use("/api/shifts", shiftRoutes);
app.use("/api/employees", employeeRoutes);
app.use("/api/attendance-records", attendanceRoutes);
app.use("/api/attendance", attendanceRoutes);
app.use("/api/overtime-timesheets", overtimeTimesheetRoutes);
app.use("/api/leave-types", leaveTypeRoutes);
app.use("/api/leave-requests", leaveRequestRoutes);
app.use("/api/leave-balances", leaveBalanceRoutes);
app.use("/api/holidays", holidayRoutes);
app.use("/api/office-policy", officePolicyRoutes);
app.use("/api/office-location", officeLocationRoutes);
app.use("/api/salary-structures", salaryStructureRoutes);
app.use("/api/payroll-runs", payrollRunRoutes);
app.use("/api/payroll-imports", payrollImportRoutes);
app.use("/api/payslips", payslipRoutes);
app.use("/api/payslip-template", payslipTemplateRoutes);
app.use("/api/assets", assetRoutes);
app.use("/api/support-tickets", supportTicketRoutes);
app.use("/api/calendar", calendarRoutes);
app.use("/api/shift-reminders", shiftReminderRoutes);

app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "Route not found",
    statusCode: 404,
    requestId: res.locals.requestId,
  });
});

app.use(errorHandler);

export default app;
