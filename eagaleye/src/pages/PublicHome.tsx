import {
  ArrowRight,
  CalendarCheck,
  Clock3,
  FileText,
  ShieldCheck,
} from "lucide-react";
import { Link } from "react-router-dom";
import BrandMark from "../components/BrandMark";

const features = [
  {
    icon: CalendarCheck,
    title: "Employee attendance",
    description:
      "Keep daily attendance records and employee check-ins together in one workspace.",
  },
  {
    icon: ShieldCheck,
    title: "Optional face verification",
    description:
      "Support employee self-service attendance with consent-based face and liveness checks.",
  },
  {
    icon: Clock3,
    title: "Shifts and overtime",
    description:
      "Connect attendance with shift schedules and overtime review workflows.",
  },
  {
    icon: FileText,
    title: "Leave and payroll workflows",
    description:
      "Bring leave requests, payslips, and payroll tasks into the same people-operations flow.",
  },
];

const PublicHome = () => (
  <div className="relative min-h-screen overflow-hidden">
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      <div className="ambient-orb ambient-orb-cyan -right-24 top-20 h-80 w-80" />
      <div className="ambient-orb ambient-orb-blue -left-32 top-[28rem] h-96 w-96" />
    </div>

    <header className="relative mx-auto flex max-w-7xl flex-col items-center justify-between gap-5 px-4 py-6 sm:flex-row sm:px-8">
      <Link to="/" aria-label="Hansaria Book home">
        <BrandMark tone="light" />
      </Link>
      <nav
        aria-label="Main navigation"
        className="flex items-center gap-5 text-sm font-medium"
      >
        <a
          href="#features"
          className="text-primary-700 transition hover:text-secondary-700 dark:text-ink-soft dark:hover:text-secondary-300"
        >
          Features
        </a>
        <Link
          to="/login"
          className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary-900 px-5 py-2.5 font-semibold text-white shadow-soft transition hover:bg-primary-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary-400 focus-visible:ring-offset-2 dark:bg-primary-500 dark:hover:bg-primary-400"
        >
          Sign in <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </nav>
    </header>

    <main className="relative">
      <section className="mx-auto grid max-w-7xl items-center gap-12 px-4 pb-20 pt-10 sm:px-8 sm:pb-24 sm:pt-14 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16">
        <div className="text-center lg:text-left">
          <p className="page-kicker">Workforce operations, made clear</p>
          <h1 className="mt-4 font-heading text-[2.75rem] font-semibold leading-[1.05] tracking-tight text-primary-950 dark:text-ink sm:text-6xl lg:text-7xl">
            Employee attendance and people operations, together.
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-base leading-7 text-primary-600 dark:text-ink-muted sm:text-lg lg:mx-0">
            Hansaria Book helps teams manage attendance, shifts, leave,
            overtime, and payroll workflows in one workforce management
            platform.
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row lg:justify-start">
            <Link
              to="/login"
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary-900 px-6 py-3 font-semibold text-white shadow-soft transition hover:bg-primary-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary-400 focus-visible:ring-offset-2 dark:bg-primary-500 dark:hover:bg-primary-400 sm:w-auto"
            >
              Open Hansaria Book
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <a
              href="#features"
              className="inline-flex min-h-12 items-center justify-center rounded-xl px-5 py-3 text-sm font-semibold text-primary-700 transition hover:bg-white/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary-400 dark:text-ink-soft dark:hover:bg-night-panel"
            >
              Explore features
            </a>
          </div>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-x-3 gap-y-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-primary-500 dark:text-ink-muted lg:justify-start">
            {["Attendance", "Leave", "Overtime", "Payroll"].map(
              (label, index) => (
                <span key={label} className="inline-flex items-center gap-3">
                  {index > 0 && (
                    <span
                      aria-hidden="true"
                      className="h-1 w-1 rounded-full bg-secondary-500/70"
                    />
                  )}
                  {label}
                </span>
              ),
            )}
          </div>
        </div>

        <div className="mx-auto w-full max-w-xl">
          <div className="rounded-3xl border border-primary-950/[0.08] bg-white/85 p-5 shadow-lift backdrop-blur-md dark:border-night-line dark:bg-night-panel/90 sm:p-7">
            <div className="flex items-start justify-between gap-4 border-b border-primary-100 pb-5 dark:border-night-line">
              <div>
                <p className="page-kicker">One connected workspace</p>
                <h2 className="mt-2 font-heading text-2xl font-semibold text-primary-900 dark:text-ink">
                  Your people operations, organized
                </h2>
              </div>
              <span className="rounded-2xl bg-secondary-50 p-3 text-secondary-700 dark:bg-secondary-400/10 dark:text-secondary-300">
                <CalendarCheck className="h-6 w-6" aria-hidden="true" />
              </span>
            </div>
            <ul className="mt-5 space-y-3">
              {features.map(({ icon: Icon, title, description }) => (
                <li
                  key={title}
                  className="flex gap-3 rounded-2xl bg-primary-50/70 p-4 dark:bg-night-raised/70"
                >
                  <Icon
                    className="mt-0.5 h-5 w-5 shrink-0 text-secondary-700 dark:text-secondary-300"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="text-sm font-semibold text-primary-900 dark:text-ink">
                      {title}
                    </p>
                    <p className="mt-1 text-xs leading-5 text-primary-600 dark:text-ink-muted">
                      {description}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section
        id="features"
        className="border-y border-primary-950/[0.08] bg-white/45 py-16 dark:border-night-line dark:bg-night-panel/35 sm:py-20"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <p className="page-kicker">Workforce management tools</p>
            <h2 className="page-title mt-3">
              The everyday work, in one place
            </h2>
            <p className="page-subtitle mx-auto mt-3">
              Clear workflows help employees and administrators stay aligned
              across the working day.
            </p>
          </div>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {features.map(({ icon: Icon, title, description }, index) => (
              <article
                key={title}
                className="group relative rounded-2xl border border-primary-950/[0.08] bg-white/80 p-5 shadow-soft transition duration-300 hover:-translate-y-0.5 hover:border-secondary-300 hover:shadow-lift dark:border-night-line dark:bg-night-panel/80 dark:shadow-none dark:hover:border-secondary-500/60"
              >
                <div className="flex items-start justify-between gap-3">
                  <span className="inline-flex rounded-xl bg-secondary-50 p-3 text-secondary-700 dark:bg-secondary-400/10 dark:text-secondary-300">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="font-heading text-2xl font-semibold leading-none text-primary-200 dark:text-night-line">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                </div>
                <h3 className="mt-4 font-heading text-xl font-semibold text-primary-950 dark:text-ink">
                  {title}
                </h3>
                <p className="mt-2 text-sm leading-6 text-primary-600 dark:text-ink-muted">
                  {description}
                </p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-8 sm:py-20">
        <div className="relative flex flex-col items-center justify-between gap-6 overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-primary-950 via-primary-950 to-secondary-950 px-6 py-10 text-center text-white shadow-soft sm:px-10 lg:flex-row lg:text-left">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-secondary-300">
              Hansaria Book
            </p>
            <h2 className="mt-3 font-heading text-3xl font-semibold">
              Bring your workforce workflows together.
            </h2>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-primary-200">
              Sign in to manage your employee, attendance, leave, and payroll
              workspace.
            </p>
          </div>
          <Link
            to="/login"
            className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-white px-6 py-3 font-semibold text-primary-950 transition hover:bg-secondary-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary-300 focus-visible:ring-offset-2 focus-visible:ring-offset-primary-950"
          >
            Sign in
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </section>
    </main>

    <footer className="relative border-t border-primary-950/[0.08] dark:border-night-line">
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 py-6 text-center sm:flex-row sm:px-8 sm:text-left">
        <BrandMark tone="light" compact />
        <p className="text-xs text-primary-500 dark:text-ink-muted">
          © {new Date().getFullYear()} Hansaria Book. Workforce management for
          everyday operations.
        </p>
        <Link
          to="/login"
          className="text-sm font-medium text-primary-700 underline-offset-4 hover:underline dark:text-ink-soft"
        >
          Employee sign in
        </Link>
      </div>
    </footer>
  </div>
);

export default PublicHome;
