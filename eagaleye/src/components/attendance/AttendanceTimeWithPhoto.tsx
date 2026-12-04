import { useEffect, useState } from "react";
import { Camera, X } from "lucide-react";

interface AttendanceTimeWithPhotoProps {
  time: string;
  imageUrl?: string;
  imageLabel: string;
}

const AttendanceTimeWithPhoto = ({
  time,
  imageUrl,
  imageLabel,
}: AttendanceTimeWithPhotoProps) => {
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [isOpen]);

  if (!imageUrl) {
    return <span>{time}</span>;
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        aria-label={`View ${imageLabel.toLowerCase()} for ${time}`}
        className="inline-flex min-h-8 items-center gap-1.5 rounded-md font-medium text-primary-700 underline decoration-dotted underline-offset-4 hover:text-primary-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 dark:text-ink-soft dark:hover:text-ink"
      >
        {time}
        <Camera className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
      {isOpen && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/85 p-2 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={imageLabel}
          onClick={() => setIsOpen(false)}
        >
          <div
            className="relative flex max-h-[94dvh] w-full max-w-6xl items-center justify-center"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="Close attendance photo"
              className="absolute -right-3 -top-3 z-10 rounded-full bg-white p-2 text-primary-900 shadow-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
            <img
              src={imageUrl}
              alt={imageLabel}
              className="max-h-[90dvh] max-w-full rounded-xl object-contain shadow-2xl"
            />
          </div>
        </div>
      )}
    </>
  );
};

export default AttendanceTimeWithPhoto;
