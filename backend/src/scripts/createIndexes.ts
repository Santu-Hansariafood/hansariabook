import '../config/loadEnvironment';
import mongoose from 'mongoose';
import { connectDatabase } from '../config/database';
import AttendanceRecord from '../models/AttendanceRecord';
import AttendanceMissedPunchMonth from '../models/AttendanceMissedPunchMonth';
import AttendanceFaceImageRegistry from '../models/AttendanceFaceImageRegistry';
import AssetItem from '../models/AssetItem';
import AssetRequest from '../models/AssetRequest';
import AuthSession from '../models/AuthSession';
import Branch from '../models/Branch';
import Department from '../models/Department';
import Designation from '../models/Designation';
import Employee from '../models/Employee';
import EmployeeFaceProfile from '../models/EmployeeFaceProfile';
import FaceVerificationChallenge from '../models/FaceVerificationChallenge';
import GoogleCalendarIntegration from '../models/GoogleCalendarIntegration';
import GoogleOAuthState from '../models/GoogleOAuthState';
import EmailOutbox from '../models/EmailOutbox';
import Holiday from '../models/Holiday';
import LeaveBalance from '../models/LeaveBalance';
import LeaveRequest from '../models/LeaveRequest';
import LeaveType from '../models/LeaveType';
import LoginOtp from '../models/LoginOtp';
import Meeting from '../models/Meeting';
import OvertimeTimesheet from '../models/OvertimeTimesheet';
import OfficePolicy from '../models/OfficePolicy';
import OfficeLocation from '../models/OfficeLocation';
import PayrollImportBatch from '../models/PayrollImportBatch';
import PayrollRun from '../models/PayrollRun';
import Payslip from '../models/Payslip';
import PayslipTemplate from '../models/PayslipTemplate';
import SalaryStructure from '../models/SalaryStructure';
import SupportTicket from '../models/SupportTicket';
import Shift from '../models/Shift';
import ShiftReminderDelivery from '../models/ShiftReminderDelivery';
import ShiftReminderSubscription from '../models/ShiftReminderSubscription';
import Tenant from '../models/Tenant';
import User from '../models/User';

const indexedModels = [
  AttendanceRecord,
  AttendanceMissedPunchMonth,
  AttendanceFaceImageRegistry,
  AssetItem,
  AssetRequest,
  AuthSession,
  Branch,
  Department,
  Designation,
  Employee,
  EmployeeFaceProfile,
  FaceVerificationChallenge,
  GoogleCalendarIntegration,
  GoogleOAuthState,
  EmailOutbox,
  Holiday,
  LeaveBalance,
  LeaveRequest,
  LeaveType,
  LoginOtp,
  Meeting,
  OvertimeTimesheet,
  OfficePolicy,
  OfficeLocation,
  PayrollImportBatch,
  PayrollRun,
  Payslip,
  PayslipTemplate,
  SalaryStructure,
  SupportTicket,
  Shift,
  ShiftReminderDelivery,
  ShiftReminderSubscription,
  Tenant,
  User,
];

const migrateMeetingGoogleEventIndex = async () => {
  const indexes = await Meeting.collection.indexes().catch((error: unknown) => {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === 26
    ) {
      return [];
    }
    throw error;
  });
  const existing = indexes.find(
    (index) => index.name === "tenant_google_event_unique",
  );
  if (!existing) return;
  const expectedKey =
    Object.keys(existing.key).length === 2 &&
    existing.key.tenantId === 1 &&
    existing.key.googleEventId === 1;
  const expectedPartialFilter =
    JSON.stringify(existing.partialFilterExpression) ===
    JSON.stringify({ googleEventId: { $type: "string" } });
  if (expectedKey && existing.unique && expectedPartialFilter) return;
  if (
    !expectedKey ||
    !existing.unique ||
    existing.partialFilterExpression ||
    existing.sparse
  ) {
    throw new Error(
      "Refusing to replace unexpected index Meeting.tenant_google_event_unique",
    );
  }
  await Meeting.collection.dropIndex("tenant_google_event_unique");
  console.log(
    "Removed the previous Google event index before enabling local meetings",
  );
};

const createIndexes = async () => {
  await connectDatabase();
  await migrateMeetingGoogleEventIndex();
  for (const model of indexedModels) {
    await model.createIndexes();
    console.log(`Indexes ready: ${model.collection.collectionName}`);
  }

  const legacyIndexes = [
    { collection: Employee.collection, name: 'employeeCode_1', key: { employeeCode: 1 }, unique: true },
    {
      collection: AttendanceRecord.collection,
      name: 'tenantId_1_employeeId_1_date_1',
      key: { tenantId: 1, employeeId: 1, date: 1 },
    },
    { collection: LeaveRequest.collection, name: 'tenantId_1', key: { tenantId: 1 } },
    { collection: LeaveRequest.collection, name: 'employeeId_1', key: { employeeId: 1 } },
    { collection: LeaveRequest.collection, name: 'status_1', key: { status: 1 } },
    { collection: PayrollRun.collection, name: 'tenantId_1_month_1_year_1', key: { tenantId: 1, month: 1, year: 1 } },
  ];
  for (const legacy of legacyIndexes) {
    const indexes = await legacy.collection.indexes();
    const index = indexes.find((candidate) => candidate.name === legacy.name);
    if (!index) continue;
    const matchesExpectedKey = Object.keys(index.key).length === Object.keys(legacy.key).length
      && Object.entries(legacy.key).every(([field, direction]) => index.key[field] === direction);
    if (!matchesExpectedKey || (legacy.unique !== undefined && index.unique !== legacy.unique)) {
      throw new Error(`Refusing to remove unexpected index ${legacy.collection.collectionName}.${legacy.name}`);
    }
    await legacy.collection.dropIndex(legacy.name);
    console.log(`Removed superseded index ${legacy.collection.collectionName}.${legacy.name}`);
  }
};

createIndexes()
  .catch((error) => {
    console.error('Database index setup failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
