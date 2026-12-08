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
  isSubscribed: async (): Promise<boolean> => {
    if (!shiftReminderService.isSupported()) return false;
    const registration = await navigator.serviceWorker.getRegistration("/");
    const subscription = await registration?.pushManager.getSubscription();
    return Boolean(subscription);
  },
  enable: async (publicKey: string): Promise<void> => {
    if (!shiftReminderService.isSupported()) {
      throw new Error("Push reminders are not supported by this browser.");
    }
    const permission =
      Notification.permission === "default"
        ? await Notification.requestPermission()
        : Notification.permission;
    if (permission !== "granted") {
      throw new Error(
        "Allow notifications in your browser settings to receive shift reminders.",
      );
    }
    const registration = await getRegistration();
    let subscription = await registration.pushManager.getSubscription();
    if (subscription && !isSameApplicationServerKey(subscription, publicKey)) {
      await api.delete("/api/shift-reminders/subscription", {
        data: { endpoint: subscription.endpoint },
      });
      await subscription.unsubscribe();
      subscription = null;
    }
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: decodeVapidPublicKey(publicKey),
      });
    }
    await api.post("/api/shift-reminders/subscription", {
      subscription: subscription.toJSON(),
    });
  },
  disable: async (): Promise<void> => {
    if (!shiftReminderService.isSupported()) return;
    const registration = await navigator.serviceWorker.getRegistration("/");
    const subscription = await registration?.pushManager.getSubscription();
    if (!subscription) return;
    await api.delete("/api/shift-reminders/subscription", {
      data: { endpoint: subscription.endpoint },
    });
    await subscription.unsubscribe();
  },
};
