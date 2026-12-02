import { NavLink } from "react-router-dom";
import { motion } from "framer-motion";
import {
  CalendarDays,
  ClipboardCheck,
  Clock3,
  FileText,
  LayoutDashboard,
  ScanFace,
  Users,
  Package,
  LifeBuoy,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useAuth } from "../../context/AuthContext";

interface NavItem {
  title: string;
  path: string;
  icon: LucideIcon;
  /** Match the path exactly so parent routes don't stay highlighted on child pages. */
  end?: boolean;
}

const employeeItems: NavItem[] = [
  { title: "Home", path: "/dashboard", icon: LayoutDashboard },
  { title: "Attendance", path: "/attendance", icon: ScanFace },
  { title: "Overtime", path: "/overtime", icon: Clock3 },
  { title: "Leave", path: "/leave/apply", icon: CalendarDays },
  { title: "Payslips", path: "/payslips", icon: FileText },
  { title: "Assets", path: "/assets", icon: Package },
  { title: "Support", path: "/support", icon: LifeBuoy },
];

const adminItems: NavItem[] = [
  { title: "Home", path: "/admin", icon: LayoutDashboard, end: true },
  { title: "People", path: "/admin/employees", icon: Users },
  { title: "Assets", path: "/assets", icon: Package },
  { title: "Support", path: "/support", icon: LifeBuoy },
  {
    title: "Attendance",
    path: "/admin/attendance",
    icon: CalendarDays,
    end: true,
  },
  { title: "Approvals", path: "/admin/leave-approvals", icon: ClipboardCheck },
  { title: "Overtime", path: "/admin/overtime", icon: Clock3 },
];

const BottomNav = () => {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin" || user?.role === "hr";
  const items = isAdmin ? adminItems : employeeItems;

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-primary-950/95 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 backdrop-blur-xl max-sm:backdrop-blur-none lg:hidden"
      aria-label="Mobile navigation"
    >
      <ul className="mx-auto flex w-full max-w-lg items-center lg:max-w-xl">
        {items.map((item) => (
          <li key={item.path} className="min-w-0 flex-1">
            <NavLink
              to={item.path}
              end={item.end}
              className={({ isActive }) =>
                `group flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl px-1 text-[11px] font-medium tracking-wide transition-colors duration-200 active:scale-95 max-sm:px-0 ${
                  isActive
                    ? "text-white"
                    : "text-primary-200/70 hover:text-primary-100"
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span className="relative flex h-7 w-11 items-center justify-center rounded-full max-sm:h-9 max-sm:w-9 max-sm:rounded-2xl">
                    {isActive ? (
                      <motion.span
                        layoutId="bottom-nav-active"
                        className="absolute inset-0 rounded-full bg-secondary-600 shadow-glow max-sm:rounded-2xl max-sm:shadow-lg max-sm:shadow-secondary-950/30"
                        transition={{
                          type: "spring",
                          stiffness: 480,
                          damping: 38,
                        }}
                        aria-hidden="true"
                      />
                    ) : (
                      <span
                        className="absolute inset-0 rounded-full transition-colors duration-200 group-hover:bg-white/10 max-sm:rounded-2xl"
                        aria-hidden="true"
                      />
                    )}
                    <motion.span
                      className={`relative ${isActive ? "text-white" : ""}`}
                      animate={{ scale: isActive ? 1.08 : 1 }}
                      transition={{ type: "spring", stiffness: 500, damping: 30 }}
                    >
                      <item.icon className="h-5 w-5" aria-hidden="true" />
                    </motion.span>
                  </span>
                  <span className="max-sm:sr-only">{item.title}</span>
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
};

export default BottomNav;
