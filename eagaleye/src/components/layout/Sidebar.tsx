import { NavLink } from "react-router-dom";
import {
  LayoutDashboard,
  CalendarDays,
  Clock3,
  FileText,
  Users,
  ClipboardCheck,
  ScanFace,
  Palette,
  Upload,
  X,
  Package,
  LifeBuoy,
  UserPlus,
  Video,
  Building2,
  MapPin,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import BrandMark from "../BrandMark";

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
}

interface NavItem {
  title: string;
  path: string;
  icon: LucideIcon;
  /** Match the path exactly so parent routes don't stay highlighted on child pages. */
  end?: boolean;
}

const employeeNav: NavItem[] = [
  { title: "Dashboard", path: "/dashboard", icon: LayoutDashboard },
  { title: "Apply Leave", path: "/leave/apply", icon: CalendarDays },
  { title: "Payslips", path: "/payslips", icon: FileText },
  { title: "Assets", path: "/assets", icon: Package },
  { title: "IT support", path: "/support", icon: LifeBuoy },
];

const employeeToolsNav: NavItem[] = [
  { title: "Apply Leave", path: "/leave/apply", icon: CalendarDays },
  { title: "Payslips", path: "/payslips", icon: FileText },
];

const adminNav: NavItem[] = [
  { title: "Dashboard", path: "/admin", icon: LayoutDashboard, end: true },
  { title: "Employees", path: "/admin/employees", icon: Users },
  { title: "Assets", path: "/assets", icon: Package },
  { title: "IT support", path: "/support", icon: LifeBuoy },
  {
    title: "Attendance",
    path: "/admin/attendance",
    icon: CalendarDays,
    end: true,
  },
  {
    title: "Employee locations",
    path: "/admin/attendance/locations",
    icon: MapPin,
  },
  { title: "Face attendance", path: "/admin/attendance/kiosk", icon: ScanFace },
  { title: "Meetings", path: "/admin/meetings", icon: Video },
  {
    title: "Leave Approvals",
    path: "/admin/leave-approvals",
    icon: ClipboardCheck,
  },
  {
    title: "Leave Balances",
    path: "/admin/leave-balances",
    icon: CalendarDays,
  },
  { title: "Overtime Approvals", path: "/admin/overtime", icon: Clock3 },
  {
    title: "Holidays",
    path: "/admin/holidays",
    icon: CalendarDays,
  },
  {
    title: "Office policy",
    path: "/admin/office-policy",
    icon: FileText,
  },
  { title: "Payslip designer", path: "/admin/payslip", icon: Palette },
];

const companyBrandingNav: NavItem[] = [
  { title: "Business branding", path: "/admin/branding", icon: Building2 },
  { title: "Office location", path: "/admin/office-location", icon: MapPin },
];

const companyManagementNav: NavItem[] = [
  { title: "Companies", path: "/admin/companies", icon: Building2 },
];

const superAdminNav: NavItem[] = [
  { title: "Companies", path: "/super-admin", icon: LayoutDashboard },
];

const Sidebar = ({ isOpen, onClose }: SidebarProps) => {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin" || user?.role === "hr";
  const payrollNav: NavItem[] =
    user?.role === "admin"
      ? [{ title: "Payroll register", path: "/admin/payroll", icon: Upload }]
      : [];
  const hrManagementNav: NavItem[] =
    user?.role === "admin"
      ? [{ title: "HR accounts", path: "/admin/hr", icon: UserPlus }]
      : [];
  const companySettingsNav: NavItem[] =
    user?.role === "admin" ? companyBrandingNav : [];
  const companyManagementItems: NavItem[] =
    user?.role === "admin" ? companyManagementNav : [];
  const navItems =
    user?.role === "superadmin"
      ? superAdminNav
      : isAdmin
        ? [
            ...adminNav,
            ...companyManagementItems,
            ...companySettingsNav,
            ...hrManagementNav,
            ...employeeToolsNav,
            ...payrollNav,
          ]
        : employeeNav;

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 z-30 animate-fade-in bg-primary-950/50 backdrop-blur-sm lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}
      <aside
        className={`fixed left-0 top-0 z-40 flex h-[100dvh] w-[min(18.5rem,88vw)] transform flex-col bg-gradient-to-b from-primary-950 via-primary-950 to-primary-900 text-primary-100 shadow-2xl shadow-primary-950/40 will-change-transform transition-transform duration-300 ease-out lg:sticky lg:translate-x-0 lg:shadow-none ${
          isOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-20 items-center justify-between border-b border-white/10 px-5">
          <BrandMark compact />
          <button
            onClick={onClose}
            aria-label="Close menu"
            className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-xl p-2 text-primary-300 transition-colors duration-200 hover:bg-white/10 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary-400 active:scale-95 lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <nav
          className="no-scrollbar flex-1 overflow-y-auto overscroll-contain px-3 py-5"
          aria-label="Main navigation"
        >
          <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.22em] text-secondary-300/80">
            {user?.role === "superadmin"
              ? "Platform"
              : isAdmin
                ? "Workspace"
                : "Your desk"}
          </p>
          <ul className="space-y-1">
            {navItems.map((item) => (
              <li key={item.path}>
                <NavLink
                  to={item.path}
                  end={item.end}
                  onClick={onClose}
                  className={({ isActive }) =>
                    `flex min-h-11 items-center gap-3 rounded-xl px-3.5 py-2.5 font-body text-sm font-medium transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary-400 ${
                      isActive
                        ? "bg-white/[0.08] text-white shadow-[inset_3px_0_0_rgba(95,134,247,0.95),inset_0_0_0_1px_rgba(95,134,247,0.35)]"
                        : "text-primary-200/80 hover:bg-white/5 hover:text-white"
                    }`
                  }
                >
                  <item.icon className="h-5 w-5" aria-hidden="true" />
                  {item.title}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <div className="border-t border-white/10 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <p className="truncate text-sm font-medium text-white">
            {user?.name}
          </p>
          <p className="mt-0.5 text-xs capitalize text-primary-300">
            {user?.role}
          </p>
        </div>
      </aside>
    </>
  );
};

export default Sidebar;
