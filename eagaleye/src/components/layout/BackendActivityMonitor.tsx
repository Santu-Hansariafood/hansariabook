import { useEffect, useState } from "react";
import { api } from "../../services/api";

const HEARTBEAT_INTERVAL_MS = 20_000;
const ACTIVE_WINDOW_MS = 5 * 60_000;

const BackendActivityMonitor = () => {
  const [isUnavailable, setIsUnavailable] = useState(false);

  useEffect(() => {
    let lastActivityAt = Date.now();
    let lastPingAt = 0;
    let requestInProgress = false;
    const checkBackend = async () => {
      const now = Date.now();
      if (
        document.visibilityState !== "visible" ||
        now - lastActivityAt > ACTIVE_WINDOW_MS ||
        now - lastPingAt < HEARTBEAT_INTERVAL_MS ||
        requestInProgress
      ) {
        return;
      }
      lastPingAt = now;
      requestInProgress = true;
      try {
        await api.get("/health", { timeout: 10_000 });
        setIsUnavailable(false);
      } catch {
        setIsUnavailable(true);
      } finally {
        requestInProgress = false;
      }
    };
    const noteActivity = () => {
      lastActivityAt = Date.now();
      void checkBackend();
    };

    const activityEvents = [
      "pointermove",
      "pointerdown",
      "keydown",
      "input",
      "change",
      "scroll",
      "wheel",
      "touchstart",
    ] as const;
    activityEvents.forEach((eventName) =>
      document.addEventListener(eventName, noteActivity, true),
    );
    const timer = window.setInterval(
      () => void checkBackend(),
      HEARTBEAT_INTERVAL_MS,
    );

    return () => {
      window.clearInterval(timer);
      activityEvents.forEach((eventName) =>
        document.removeEventListener(eventName, noteActivity, true),
      );
    };
  }, []);

  if (!isUnavailable) return null;

  return (
    <p
      role="status"
      aria-live="polite"
      className="mx-4 mt-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200 sm:mx-6"
    >
      The server is temporarily unreachable. Keep this page open; unsaved
      changes are not confirmed until the form reports success.
    </p>
  );
};

export default BackendActivityMonitor;
