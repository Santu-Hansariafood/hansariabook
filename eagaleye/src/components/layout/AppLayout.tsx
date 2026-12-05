import { Suspense, useEffect, useState } from "react";
import { Link, Outlet } from "react-router-dom";
import { LogOut, Menu } from "lucide-react";
import Sidebar from "./Sidebar";
import BottomNav from "./BottomNav";
import PageTransition from "./PageTransition";
import ProfileAvatar from "./ProfileAvatar";
import Toast from "../Toast";
import BrandMark from "../BrandMark";
import Loading from "../ui/Loading";
import BackendActivityMonitor from "./BackendActivityMonitor";
import AttendanceLocationTracker from "./AttendanceLocationTracker";
import { useAuth } from "../../context/AuthContext";
import { authService } from "../../services/authService";
import { employeeService } from "../../services/employeeService";
import { extractErrorMessage } from "../../utils/errorHandler";

const AppLayout = () => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [companies, setCompanies] = useState<
    Array<{ id: string; name: string }>
  >([]);
  const [companyError, setCompanyError] = useState("");
  const [isSwitchingCompany, setIsSwitchingCompany] = useState(false);
  const [profilePhoto, setProfilePhoto] = useState<string | null>(null);
  const { user, logout, setSession } = useAuth();
  const isEmployee = user?.role === "employee";

  useEffect(() => {
    if (!user?.employeeId || !user.tenantId) {
      setProfilePhoto(null);
      return;
    }
    let isCurrent = true;
    setProfilePhoto(null);
    employeeService
      .getProfilePhoto(user.employeeId)
      .then((photo) => {
        if (isCurrent) setProfilePhoto(photo);
      })
      .catch((error: unknown) => {
        if (!isCurrent) return;
        console.error("Unable to load the navigation profile photo:", error);
        setProfilePhoto(null);
      });
    return () => {
      isCurrent = false;
    };
  }, [user?.employeeId, user?.role, user?.tenantId]);

  useEffect(() => {
    if (!sidebarOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [sidebarOpen]);

  useEffect(() => {
    if (user?.role !== "hr" && user?.role !== "admin") {
      setCompanies([]);
      setCompanyError("");
      return;
    }
    let isMounted = true;
    authService
      .companies()
      .then(({ items }) => {
        if (!isMounted) return;
        setCompanies(items);
        if (
          items.length > 0 &&
          !items.some((company) => company.id === user.tenantId)
        ) {
          setIsSwitchingCompany(true);
          void authService
            .switchCompany(items[0].id)
            .then((session) => {
              if (isMounted) setSession(session.token, session.user);
            })
            .catch((error: unknown) => {
              if (isMounted) setCompanyError(extractErrorMessage(error));
            })
            .finally(() => {
              if (isMounted) setIsSwitchingCompany(false);
            });
        }
      })
      .catch((error: unknown) => {
        if (isMounted) setCompanyError(extractErrorMessage(error));
      });
    return () => {
      isMounted = false;
    };
  }, [user?.role, user?.tenantId, setSession]);

  const handleCompanyChange = async (tenantId: string) => {
    if (!tenantId || tenantId === user?.tenantId) return;
    setCompanyError("");
    setIsSwitchingCompany(true);
    try {
      const session = await authService.switchCompany(tenantId);
      setSession(session.token, session.user);
    } catch (error) {
      setCompanyError(extractErrorMessage(error));
    } finally {
      setIsSwitchingCompany(false);
    }
  };

  return (
    <div
      className={`relative flex bg-canvas dark:bg-night ${
        isEmployee
          ? "min-h-[100dvh] lg:h-[100dvh] lg:overflow-hidden"
          : "min-h-[100dvh]"
      }`}
    >
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="ambient-orb ambient-orb-cyan left-[8%] top-[-6%] h-72 w-72" />
        <div className="ambient-orb ambient-orb-blue right-[-4%] top-[12%] h-80 w-80" />
      </div>
      {!isEmployee && (
        <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      )}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header
          className={`z-20 flex h-16 shrink-0 items-center justify-between border-b border-primary-950/[0.08] bg-canvas/80 px-4 backdrop-blur-xl dark:border-night-line dark:bg-night/80 sm:px-6 ${
            isEmployee ? "sticky top-0 lg:static" : "sticky top-0"
          }`}
        >
          {isEmployee ? (
            <Link
              to="/dashboard"
              aria-label="Go to your dashboard"
              className="rounded-xl animate-fade-in-up transition-opacity duration-200 hover:opacity-80 focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary-400 motion-reduce:animate-none"
            >
              <BrandMark tone="light" compact />
            </Link>
          ) : (
            <>
              <button
                onClick={() => setSidebarOpen(true)}
                aria-label="Open menu"
                aria-expanded={sidebarOpen}
                className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-xl p-2 text-primary-700 transition-colors duration-200 hover:bg-white/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary-400 active:scale-95 dark:text-ink-soft dark:hover:bg-white/10 lg:hidden"
              >
                <Menu className="h-6 w-6" />
              </button>
              <span
                aria-label="Hansaria Book"
                className="hidden rounded-xl lg:inline-flex"
              >
                <BrandMark tone="light" compact />
              </span>
            </>
          )}
          <div className="flex flex-1 items-center justify-end gap-3">
            {(user?.role === "hr" || user?.role === "admin") &&
              companies.length > 1 && (
                <label className="flex items-center gap-2 text-xs font-medium text-primary-700 dark:text-ink-soft">
                  <span className="hidden sm:inline">Company</span>
                  <select
                    aria-label="Switch company"
                    className="min-h-10 max-w-40 rounded-lg border border-primary-200 bg-white px-2 text-sm text-primary-900 outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-100 disabled:opacity-60 dark:border-night-line dark:bg-night-raised dark:text-ink"
                    value={user.tenantId ?? ""}
                    disabled={isSwitchingCompany}
                    onChange={(event) =>
                      void handleCompanyChange(event.target.value)
                    }
                  >
                    {companies.map((company) => (
                      <option key={company.id} value={company.id}>
                        {company.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            <div className="flex items-center gap-3">
                <ProfileAvatar
                  name={user?.name ?? ""}
                  profilePhoto={profilePhoto}
                />
                <span className="hidden max-w-[10rem] truncate text-sm text-primary-700 dark:text-ink-soft sm:inline">
                {user?.name}
              </span>
            </div>
            <button
              onClick={() => void logout()}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium text-primary-600 transition-colors duration-200 hover:bg-white hover:text-rose-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary-400 active:scale-95 dark:text-ink-muted dark:hover:bg-white/10 dark:hover:text-rose-300"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Log out</span>
            </button>
          </div>
        </header>
        {companyError && (
          <p role="alert" className="px-4 pt-2 text-sm text-rose-700 dark:text-rose-300 sm:px-6">
            {companyError}
          </p>
        )}
        <BackendActivityMonitor />
        <AttendanceLocationTracker />
        <main
          className={
            isEmployee
              ? "mobile-scroll-region relative flex-1 px-4 pb-8 pt-5 sm:px-6 lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain lg:px-8"
              : "relative flex-1 px-4 pb-28 pt-5 sm:px-6 sm:pt-6 lg:px-8 lg:pb-10"
          }
        >
          <PageTransition>
            <Suspense
              key={user?.tenantId ?? "platform"}
              fallback={<Loading />}
            >
              <Outlet />
            </Suspense>
          </PageTransition>
        </main>
      </div>
      {!isEmployee && <BottomNav />}
      <Toast />
    </div>
  );
};

export default AppLayout;
