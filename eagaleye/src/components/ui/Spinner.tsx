import { Loader2 } from "lucide-react";

interface SpinnerProps {
  size?: "sm" | "md" | "lg";
}

const sizeClasses = { sm: "w-4 h-4", md: "w-6 h-6", lg: "w-10 h-10" };

const Spinner = ({ size = "md" }: SpinnerProps) => (
  <Loader2
    className={`animate-spin text-primary-600 dark:text-primary-300 ${sizeClasses[size]}`}
    aria-hidden="true"
  />
);

export default Spinner;
