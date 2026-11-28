import type { LucideIcon } from "lucide-react";
import { Inbox } from "lucide-react";

interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description?: string;
  action?: React.ReactNode;
}

const EmptyState = ({
  icon: Icon = Inbox,
  title,
  description,
  action,
}: EmptyStateProps) => (
  <div className="flex animate-fade-in flex-col items-center justify-center px-4 py-12 text-center sm:py-16">
    <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-secondary-50 ring-1 ring-secondary-200/60 dark:bg-night-raised dark:ring-night-line">
      <Icon
        className="h-7 w-7 text-secondary-700 dark:text-secondary-300"
        aria-hidden="true"
      />
    </div>
    <h3 className="mb-1 font-heading text-xl font-semibold text-primary-900 dark:text-ink">
      {title}
    </h3>
    {description && (
      <p className="mb-4 max-w-sm font-body text-sm text-primary-500 dark:text-ink-muted">
        {description}
      </p>
    )}
    {action}
  </div>
);

export default EmptyState;
