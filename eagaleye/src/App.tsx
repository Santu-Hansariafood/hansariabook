import { Suspense, lazy } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import ErrorBoundary from "./components/ErrorBoundary";
import ProtectedRoute from "./components/ProtectedRoute";
import AppLayout from "./components/layout/AppLayout";
import Loading from "./components/ui/Loading";
import RouteMetadata from "./components/RouteMetadata";
import { useAuth } from "./context/AuthContext";

const PublicHome = lazy(() => import("./pages/PublicHome"));
const Login = lazy(() => import("./pages/Login"));
const NotFound = lazy(() => import("./pages/NotFound"));
const LegalPolicyPage = lazy(() => import("./pages/LegalPolicyPage"));
const EmployeeDashboard = lazy(
  () => import("./pages/employee/EmployeeDashboard"),
);
const AttendancePage = lazy(() => import("./pages/employee/AttendancePage"));
const LeaveApplicationForm = lazy(
  () => import("./pages/employee/LeaveApplicationForm"),
);
const PayslipView = lazy(() => import("./pages/employee/PayslipView"));
const AdminDashboard = lazy(() => import("./pages/admin/AdminDashboard"));
const CompanyBranding = lazy(() => import("./pages/admin/CompanyBranding"));
const EmployeeList = lazy(() => import("./pages/admin/EmployeeList"));
const HRManagement = lazy(() => import("./pages/admin/HRManagement"));
const AttendanceSummary = lazy(() => import("./pages/admin/AttendanceSummary"));
const AttendanceLocationHistory = lazy(
  () => import("./pages/admin/AttendanceLocationHistory"),
);
const LeaveApprovals = lazy(() => import("./pages/admin/LeaveApprovals"));
const LeaveBalances = lazy(() => import("./pages/admin/LeaveBalances"));
const AttendanceKiosk = lazy(() => import("./pages/admin/AttendanceKiosk"));
const AttendanceLens = lazy(() => import("./pages/admin/AttendanceLens"));
const OvertimeTimesheetPage = lazy(
  () => import("./pages/employee/OvertimeTimesheetPage"),
);
const OvertimeApprovals = lazy(() => import("./pages/admin/OvertimeApprovals"));
const PayslipDesigner = lazy(() => import("./pages/admin/PayslipDesigner"));
const PayrollImport = lazy(() => import("./pages/admin/PayrollImport"));
const Holidays = lazy(() => import("./pages/admin/Holidays"));
const OfficePolicy = lazy(() => import("./pages/admin/OfficePolicy"));
const OfficeLocation = lazy(() => import("./pages/admin/OfficeLocation"));
const Meetings = lazy(() => import("./pages/admin/Meetings"));
const AssetsManagement = lazy(
  () => import("./pages/admin/AssetsManagement"),
);
const SupportTickets = lazy(() => import("./pages/SupportTickets"));
const SuperAdminDashboard = lazy(
  () => import("./pages/superadmin/SuperAdminDashboard"),
);

const RouteFallback = () => <Loading fullscreen />;

const HomeRoute = () => {
  const { user } = useAuth();
  if (user) {
    const home =
      user.role === "admin" || user.role === "hr"
        ? "/admin"
        : user.role === "superadmin"
          ? "/super-admin"
          : "/dashboard";
    return <Navigate to={home} replace />;
  }
  return <PublicHome />;
};

const DashboardRoute = () => {
  const { user } = useAuth();
  if (user?.role === "admin" || user?.role === "hr") {
    return <Navigate to="/admin" replace />;
  }
  if (user?.role === "superadmin") {
    return <Navigate to="/super-admin" replace />;
  }
  return <EmployeeDashboard />;
};

const AssetsRoute = () => {
  const { user } = useAuth();
  if (user?.role === "superadmin") {
    return <Navigate to="/super-admin" replace />;
  }
  return <AssetsManagement />;
};

const SupportRoute = () => {
  const { user } = useAuth();
  if (user?.role === "superadmin") {
    return <Navigate to="/super-admin" replace />;
  }
  return <SupportTickets />;
};

const MeetingsRoute = () => {
  const { user } = useAuth();
  if (user?.role !== "admin" && user?.role !== "hr") {
    return <Navigate to="/dashboard" replace />;
  }
  return <Meetings />;
};

const CompanyBrandingRoute = () => {
  const { user } = useAuth();
  return user?.role === "admin" ? (
    <CompanyBranding />
  ) : (
    <Navigate to="/admin" replace />
  );
};

const OfficeLocationRoute = () => {
  const { user } = useAuth();
  return user?.role === "admin" ? (
    <OfficeLocation />
  ) : (
    <Navigate to="/admin" replace />
  );
};

const CompanyManagementRoute = () => {
  const { user } = useAuth();
  return user?.role === "admin" ? (
    <SuperAdminDashboard />
  ) : (
    <Navigate to="/admin" replace />
  );
};

const SuperAdminRoute = () => {
  const { user } = useAuth();
  return user?.role === "superadmin" ? (
    <SuperAdminDashboard />
  ) : (
    <Navigate to="/admin" replace />
  );
};

function App() {
  return (
    <ErrorBoundary>
      <RouteMetadata />
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          <Route path="/" element={<HomeRoute />} />
          <Route path="/login" element={<Login />} />
          <Route
            path="/privacy-policy"
            element={<LegalPolicyPage slug="privacy-policy" />}
          />
          <Route
            path="/terms-and-conditions"
            element={<LegalPolicyPage slug="terms-and-conditions" />}
          />
          <Route
            path="/data-deletion-policy"
            element={<LegalPolicyPage slug="data-deletion-policy" />}
          />
          <Route
            path="/employee-exit-policy"
            element={<LegalPolicyPage slug="employee-exit-policy" />}
          />

          <Route element={<ProtectedRoute />}>
            <Route path="/lens" element={<AttendanceLens />} />
          </Route>

          <Route element={<ProtectedRoute />}>
            <Route element={<AppLayout />}>
              <Route path="/dashboard" element={<DashboardRoute />} />
              <Route path="/attendance" element={<AttendancePage />} />
              <Route path="/overtime" element={<OvertimeTimesheetPage />} />
              <Route path="/leave/apply" element={<LeaveApplicationForm />} />
              <Route
                path="/leave/apply/:id"
                element={<LeaveApplicationForm />}
              />
              <Route path="/payslips" element={<PayslipView />} />

              <Route path="/admin" element={<AdminDashboard />} />
              <Route
                path="/admin/companies"
                element={<CompanyManagementRoute />}
              />
              <Route
                path="/admin/branding"
                element={<CompanyBrandingRoute />}
              />
              <Route path="/assets" element={<AssetsRoute />} />
              <Route path="/support" element={<SupportRoute />} />
              <Route path="/admin/employees" element={<EmployeeList />} />
              <Route path="/admin/hr" element={<HRManagement />} />
              <Route path="/admin/attendance" element={<AttendanceSummary />} />
              <Route
                path="/admin/attendance/locations"
                element={<AttendanceLocationHistory />}
              />
              <Route
                path="/admin/attendance/kiosk"
                element={<AttendanceKiosk />}
              />
              <Route path="/admin/overtime" element={<OvertimeApprovals />} />
              <Route
                path="/admin/leave-approvals"
                element={<LeaveApprovals />}
              />
              <Route
                path="/admin/leave-balances"
                element={<LeaveBalances />}
              />
              <Route path="/admin/payslip" element={<PayslipDesigner />} />
              <Route path="/admin/payroll" element={<PayrollImport />} />
              <Route
                path="/admin/holidays"
                element={<Holidays />}
              />
              <Route path="/admin/office-policy" element={<OfficePolicy />} />
              <Route
                path="/admin/office-location"
                element={<OfficeLocationRoute />}
              />
              <Route path="/admin/meetings" element={<MeetingsRoute />} />
              <Route
                path="/admin/holidays-policy"
                element={<Navigate to="/admin/holidays" replace />}
              />
              <Route path="/super-admin" element={<SuperAdminRoute />} />
            </Route>
          </Route>

          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </ErrorBoundary>
  );
}

export default App;
