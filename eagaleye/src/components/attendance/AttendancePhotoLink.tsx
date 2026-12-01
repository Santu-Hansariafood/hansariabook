import { ExternalLink, ImageOff } from "lucide-react";
import LazyImage from "../ui/LazyImage";

interface AttendancePhotoLinkProps {
  label: string;
  url?: string;
}

const AttendancePhotoLink = ({ label, url }: AttendancePhotoLinkProps) => {
  if (!url) return null;

  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-2 rounded-lg text-left text-xs font-medium text-primary-700 hover:text-primary-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 dark:text-ink-soft dark:hover:text-ink"
      aria-label={`Open ${label.toLowerCase()}`}
    >
      <LazyImage
        src={url}
        alt=""
        className="h-12 w-12 rounded-md border border-primary-200 object-cover dark:border-night-line"
        fallback={
          <span className="flex h-12 w-12 items-center justify-center rounded-md border border-primary-200 text-primary-400 dark:border-night-line dark:text-ink-muted">
            <ImageOff className="h-5 w-5" aria-hidden="true" />
          </span>
        }
      />
      <span className="inline-flex items-center gap-1">
        {label}
        <ExternalLink className="h-3 w-3" aria-hidden="true" />
      </span>
    </a>
  );
};

export default AttendancePhotoLink;
