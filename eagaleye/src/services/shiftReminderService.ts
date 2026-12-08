import { api } from "./api";

interface ShiftReminderConfig {
  enabled: boolean;
  publicKey: string | null;
}

const decodeVapidPublicKey = (key: string) => {
  const padding = "=".repeat((4 - (key.length % 4)) % 4);
  const base64 = (key + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  return Uint8Array.from(raw, (character) => character.charCodeAt(0));
};

const encodeBase64Url = (bytes: Uint8Array) =>
  window
    .btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");

const isSameApplicationServerKey = (
  subscription: PushSubscription,
  publicKey: string,
) => {
  const currentKey = subscription.options.applicationServerKey;
  return (
    currentKey !== null &&
    encodeBase64Url(new Uint8Array(currentKey)) === publicKey
  );
};

const getRegistration = () => navigator.serviceWorker.register("/service-worker.js");

export const shiftReminderService = {
  getConfig: async (): Promise<ShiftReminderConfig> => {
    const data = (await api.get("/api/shift-reminders/config")).data?.data;
    return {
      enabled: data?.enabled === true,
      publicKey:
        typeof data?.publicKey === "string" ? data.publicKey : null,
    };
  },
  isSupported: () =>
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window,
  autoEnable: async (): Promise<boolean> => {
    if (
      !shiftReminderService.isSupported() ||
      Notification.permission !== "granted"
    ) {
      return false;
    }
    const config = await shiftReminderService.getConfig();
    if (!config.enabled || !config.publicKey) return false;
    const registration = await getRegistration();
    let subscription = await registration.pushManager.getSubscription();
    if (
      subscription &&
      !isSameApplicationServerKey(subscription, config.publicKey)
    ) {
      await api.delete("/api/shift-reminders/subscription", {
        data: { endpoint: subscription.endpoint },
      });
      await subscription.unsubscribe();
      subscription = null;
    }
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: decodeVapidPublicKey(config.publicKey),
      });
    }
    await api.post("/api/shift-reminders/subscription", {
      subscription: subscription.toJSON(),
    });
    return true;
  },
};
