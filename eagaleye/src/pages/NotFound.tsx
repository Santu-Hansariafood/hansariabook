import { Link } from "react-router-dom";
import { FileQuestion } from "lucide-react";

const NotFound = () => (
  <div className="flex min-h-[100dvh] flex-col items-center justify-center px-4 text-center">
    <FileQuestion
      className="mb-4 h-16 w-16 text-secondary-500"
      aria-hidden="true"
    />
    <p className="page-kicker">404</p>
    <h1 className="page-title">Page not found</h1>
    <p className="page-subtitle mb-8">
      The page you&apos;re looking for doesn&apos;t exist.
    </p>
    <Link
      to="/dashboard"
      className="inline-flex min-h-11 items-center rounded-xl bg-primary-900 px-6 py-3 font-medium text-secondary-100 transition hover:bg-primary-800 dark:bg-primary-500 dark:text-white dark:hover:bg-primary-400"
    >
      Go to Dashboard
    </Link>
  </div>
);

export default NotFound;
