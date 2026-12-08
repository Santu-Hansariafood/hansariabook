import { useEffect, useState } from "react";
import { BellOff, BellRing } from "lucide-react";
import Button from "../ui/Button";
import { shiftReminderService } from "../../services/shiftReminderService";
import { extractErrorMessage } from "../../utils/errorHandler";

const ShiftReminderControl = () => {
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isEnabled, setIsEnabled] = useState(false);
  const [available, setAvailable] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let isCurrent = true;
    const load = async () => {
      try {
        const [config, subscribed] = await Promise.all([
          shiftReminderService.getConfig(),
          Promise.resolve(shiftReminderService.isSupported()).then((supported) =>
            supported ? shiftReminderService.isSubscribed() : false,
          ),
        ]);
        if (!isCurrent) return;
        setAvailable(config.enabled && Boolean(config.publicKey));
        setIsEnabled(subscribed);
      } catch (loadError) {
        if (isCurrent) setMessage(extractErrorMessage(loadError));
      } finally {
        if (isCurrent) setIsLoading(false);
      }
    };
    void load();
    return () => {
      isCurrent = false;
    };
  }, []);

  const updateReminder = async () => {
    setIsSaving(true);
    setMessage("");
    try {
      if (isEnabled) {
        await shiftReminderService.disable();
        setIsEnabled(false);
        setMessage("Shift reminders are turned off.");
      } else {
        const config = await shiftReminderService.getConfig();
        if (!config.enabled || !config.publicKey) {
          throw new Error("Shift reminders are not configured on this server.");
        }
        await shiftReminderService.enable(config.publicKey);
        setIsEnabled(true);
        setMessage(
          "Shift reminders are enabled. Your device controls notification sounds.",
        );
      }
    } catch (updateError) {
      setMessage(extractErrorMessage(updateError));
    } finally {
      setIsSaving(false);
    }
  };

  if (!shiftReminderService.isSupported()) {
    return (
      <section
        className="surface flex items-start gap-3 p-4 sm:p-5"
        aria-label="Shift reminders"
      >
        <BellOff className="mt-0.5 h-5 w-5 shrink-0 text-primary-500" aria-hidden="true" />
        <p className="text-sm text-primary-600 dark:text-ink-muted">
          This browser does not support shift reminder notifications.
        </p>
      </section>
    );
  }

  return (
    <section
      className="surface flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"
      aria-label="Shift reminders"
    >
      <div className="flex items-start gap-3">
        <BellRing
          className="mt-0.5 h-5 w-5 shrink-0 text-secondary-600 dark:text-secondary-300"
          aria-hidden="true"
        />
        <div>
          <h2 className="font-semibold text-primary-900 dark:text-ink">
            Shift reminders
          </h2>
          <p className="mt-1 text-sm text-primary-600 dark:text-ink-muted">
            Get a notification at shift start and, after punching in, at shift
            end. Holidays and approved leave are excluded. Background delivery
            depends on browser/device support, and your device controls the
            notification sound. If email is configured, we also email you when
            no punch-in is recorded at shift start.
          </p>
          {message && (
            <p className="mt-2 text-sm text-primary-700 dark:text-ink-soft" role="status">
              {message}
            </p>
          )}
          {!available && !isLoading && !message && (
            <p className="mt-2 text-sm text-amber-700 dark:text-amber-200" role="status">
              Shift reminders are not configured on this server.
            </p>
          )}
        </div>
      </div>
      <Button
        type="button"
        variant={isEnabled ? "outline" : "secondary"}
        size="sm"
        onClick={() => void updateReminder()}
        isLoading={isLoading || isSaving}
        disabled={!available && !isEnabled}
        className="shrink-0"
      >
        {isEnabled ? "Turn off reminders" : "Enable reminders"}
      </Button>
    </section>
  );
};

export default ShiftReminderControl;
