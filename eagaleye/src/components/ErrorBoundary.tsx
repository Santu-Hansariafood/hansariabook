import { Component, type ReactNode } from "react";
import { AlertTriangle } from "lucide-react";

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}
interface State {
  hasError: boolean;
  error: Error | null;
}

class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, error: null };
  static getDerivedStateFromError(error: Error): Partial<State> {
    return { hasError: true, error };
  }
  render() {
    if (this.state.hasError) {
      return (
        this.props.fallback ?? (
          <div
            className="flex min-h-[100dvh] flex-col items-center justify-center p-8 text-center"
            role="alert"
          >
            <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-rose-50 dark:bg-rose-950/40">
              <AlertTriangle className="h-8 w-8 text-rose-600 dark:text-rose-400" />
            </div>
            <h2 className="mb-2 font-heading text-2xl font-semibold text-primary-900 dark:text-ink">
              Something went wrong
            </h2>
            <p className="mb-6 font-body text-primary-500 dark:text-ink-muted">
              {this.state.error?.message || "An unexpected error occurred"}
            </p>
            <button
              onClick={() => window.location.reload()}
              className="rounded-xl bg-primary-900 px-6 py-2.5 font-medium text-secondary-100 transition hover:bg-primary-800 dark:bg-primary-500 dark:text-white dark:hover:bg-primary-400"
            >
              Try Again
            </button>
          </div>
        )
      );
    }
    return this.props.children;
  }
}

export default ErrorBoundary;
