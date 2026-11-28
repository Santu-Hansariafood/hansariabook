import { useEffect, useRef } from "react";

export const useVisibleInterval = (
  callback: () => void,
  intervalMs: number,
) => {
  const callbackRef = useRef(callback);

  useEffect(() => {
    callbackRef.current = callback;
  }, [callback]);

  useEffect(() => {
    const runIfVisible = () => {
      if (document.visibilityState === "visible") callbackRef.current();
    };
    const timer = window.setInterval(runIfVisible, intervalMs);
    document.addEventListener("visibilitychange", runIfVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", runIfVisible);
    };
  }, [intervalMs]);
};
