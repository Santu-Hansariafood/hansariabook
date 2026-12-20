export type UserRole = "superadmin" | "admin" | "hr" | "employee";
export type AttendanceMode = "FACE_ONLY" | "FACE_WITH_LOCATION";
export type BloodGroup = "A+" | "A-" | "B+" | "B-" | "AB+" | "AB-" | "O+" | "O-";

export interface AuthUser {
  _id: string;
  tenantId?: string;
  name: string;
  email: string;
  role: UserRole;
  employeeId?: string;
  isActive: boolean;
}

export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface Employee {
  _id: string;
  tenantId: string;
  userId?: string;
  accountLinked?: boolean;
  employeeCode: string;
  name: string;
  mobile: string;
  email?: string;
  guardianName?: string;
  emergencyContactNumber?: string;
  highestEducation?: "NONE" | "SECONDARY" | "HIGHER_SECONDARY" | "GRADUATION" | "MASTERS";
  ifscCode?: string;
  bankDetails?: EmployeeBankDetails;
  dateOfBirth?: string;
  gender?: string;
  bloodGroup?: BloodGroup;
  address?: string;
  village?: string;
  postOffice?: string;
  pinCode?: string;
  district?: string;
  state?: string;
  country?: string;
  pfUan?: string;
  esicNumber?: string;
  insuranceProvider?: string;
  insurancePolicyNumber?: string;
  profilePhoto?: string;
  joiningDate: string;
  branchId: string;
  departmentId: string;
  designationId: string;
  reportingManagerId?: string;
  shiftId: string;
  employmentType: string;
  attendanceMode?: AttendanceMode;
  status: "ACTIVE" | "INACTIVE" | "TERMINATED";
  isActive: boolean;
}

export interface EmployeeBankDetails {
  ifscCode: string;
  bankName: string;
  branchName: string;
  address: string;
  city: string;
  district: string;
  state: string;
}

export interface FaceProfileStatus {
  hasFaceProfile: boolean;
  consentAt: string | null;
  profileImageUrl?: string | null;
}

export interface LeaveBalance {
  _id: string;
  employeeId: string;
  leaveTypeId: string | { _id: string; name: string };
  year: number;
  allotted: number;
  carryForwarded?: number;
  used: number;
  remaining: number;
  isActive: boolean;
}

export interface Holiday {
  _id: string;
  tenantId: string;
  name: string;
  date: string;
}

export interface HolidaySummary {
  year: number;
  remainingCount: number;
  upcoming: Array<Pick<Holiday, "_id" | "name" | "date">>;
}

export interface UpcomingBirthday {
  name: string;
  date: string;
  daysUntil: number;
}

export interface OfficePolicy {
  _id: string;
  tenantId: string;
  content: string;
  pdfFilename?: string;
  pdfSize?: number;
  pdfUrl?: string;
  version: number;
  updatedAt: string;
}

export interface OfficeLocation {
  _id: string;
  tenantId: string;
  lat: number;
  lng: number;
  updatedAt: string;
}

export interface SalaryStructure {
  _id: string;
  employeeId: string;
  salaryType: string;
  basicSalary: number;
  hra: number;
  conveyance: number;
  specialAllowance: number;
  pfDeduction: number;
  employerPfContribution?: number;
  esiDeduction: number;
  ptDeduction: number;
  grossSalary: number;
  isActive: boolean;
}

export interface GeoLocation {
  lat: number;
  lng: number;
  accuracy?: number;
}

export interface AttendanceLocationRoutePoint extends GeoLocation {
  capturedAt: string;
  recordedAt: string;
  source: "punch-in" | "tracking" | "punch-out";
}

export interface AttendanceLocationHistory {
  employee: Pick<Employee, "_id" | "name" | "employeeCode">;
  date: string;
  attendance: {
    punchInTime?: string;
    punchOutTime?: string;
    locationTrackingConsentAt: string | null;
    locationTrackingConsentRevokedAt: string | null;
    routePoints: AttendanceLocationRoutePoint[];
  } | null;
}

export interface AttendanceLocationTrackingStatus {
  active: boolean;
  punchInTime?: string;
  punchInLocation?: GeoLocation;
}

export interface AttendanceRecord {
  _id: string;
  tenantId: string;
  employeeId: string;
  date: string;
  punchInTime?: string;
  punchOutTime?: string;
  punchInSource?: "mobile" | "office" | "manual" | "face" | "selfie";
  punchOutSource?: "mobile" | "office" | "manual" | "face" | "selfie";
  punchInFaceImageUrl?: string;
  punchOutFaceImageUrl?: string;
  attendanceLocked?: boolean;
  punchInSelfieReviewStatus?: "NOT_REQUIRED" | "PENDING" | "REVIEWED";
  punchOutSelfieReviewStatus?: "NOT_REQUIRED" | "PENDING" | "REVIEWED";
  stationApprovalStatus?: "NOT_REQUIRED" | "PENDING" | "APPROVED";
  punchInLocation?: GeoLocation;
  punchOutLocation?: GeoLocation;
  locationTrackingConsentAt?: string;
  locationTrackingConsentRevokedAt?: string;
  locationUpdates?: Array<
    GeoLocation & { recordedAt: string; capturedAt?: string }
  >;
  workingHours?: number;
  overtimeMinutes?: number;
  fineAmount?: number;
  attendanceReason?: string;
  missedPunchOutOccurrence?: number;
  missedPunchOutAutoAbsent?: boolean;
  missedPunchOutLeaveDeductedAt?: string;
  missedPunchOutLeaveReversedAt?: string;
  status:
    | "IN_PROGRESS"
    | "PRESENT"
    | "ABSENT"
    | "LATE"
    | "HALF_DAY"
    | "LEAVE"
    | "WEEK_OFF"
    | "HOLIDAY";
  isActive: boolean;
}

export interface TodayAttendanceData {
  record: AttendanceRecord | null;
  attendanceLocked: boolean;
  officeLocationRequired: boolean;
  officeLocationRadiusMeters: number;
  officeLocation: GeoLocation | null;
  nonWorkingDay: {
    type: "SUNDAY" | "HOLIDAY";
    name: string;
  } | null;
}

export interface OvertimeTimesheetEntry {
  _id: string;
  startTime: string;
  endTime: string;
  minutes: number;
  description: string;
}

export interface OvertimeTimesheet {
  _id: string;
  tenantId: string;
  employeeId: string | { _id: string; name: string; employeeCode: string };
  workDate: string;
  entries: OvertimeTimesheetEntry[];
  totalMinutes: number;
  status: "PENDING" | "APPROVED" | "REJECTED";
  reviewedAt?: string;
  reviewNote?: string;
  createdAt: string;
}

export interface AttendanceSummary {
  present?: number;
  absent?: number;
  late?: number;
  total?: number;
  totalEmployees?: number;
  halfDay?: number;
  onLeave?: number;
  mobilePunches?: number;
  officePunches?: number;
  facePunches?: number;
  selfiePunches?: number;
  manualPunches?: number;
  [key: string]: unknown;
}

export interface LeaveRequest {
  _id: string;
  tenantId: string;
  employeeId: string;
  leaveTypeId: string;
  startDate: string;
  endDate: string;
  totalDays?: number;
  reason?: string;
  attachmentUrl?: string;
  status: "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";
  approvedBy?: string;
  actionedAt?: string;
  isActive: boolean;
}

export interface PayslipEarnings {
  basic?: number;
  hra?: number;
  conveyance?: number;
  specialAllowance?: number;
}

export interface PayslipDeductions {
  pf?: number;
  esi?: number;
  pt?: number;
}

export interface PayslipEmployerContributions {
  pf?: number;
}

export interface PayslipEmployee {
  _id: string;
  name: string;
  employeeCode: string;
  email?: string;
  pfUan?: string;
  esicNumber?: string;
  departmentId?: string | { _id: string; name: string };
  designationId?: string | { _id: string; title: string };
}

export interface PayslipLeaveBalance {
  _id: string;
  leaveTypeId: string | { _id: string; name: string };
  allotted: number;
  carryForwarded?: number;
  used: number;
  remaining: number;
}

export interface Payslip {
  _id: string;
  tenantId: string;
  payrollRunId: string | { _id: string; month: number; year: number };
  employeeId: string | PayslipEmployee;
  presentDays: number;
  absentDays: number;
  leaveDays: number;
  leaveBalances?: PayslipLeaveBalance[];
  lopDays: number;
  overtimeHours: number;
  grossSalary: number;
  totalDeductions: number;
  netSalary: number;
  earnings?: PayslipEarnings;
  deductions?: PayslipDeductions;
  employerContributions?: PayslipEmployerContributions;
  isActive: boolean;
  createdAt: string;
}

export interface PayslipTemplate {
  _id?: string;
  companyName: string;
  companyTagline: string;
  companyAddress: string;
  companyEmail: string;
  companyPhone: string;
  logoUrl: string;
  accentColor: string;
  headerColor: string;
  documentTitle: string;
  footerNote: string;
  currency: string;
  showAttendance: boolean;
  showEmployeeCode: boolean;
}

export interface PaginatedResult<T> {
  items: T[];
  pagination: PaginationMeta;
}
