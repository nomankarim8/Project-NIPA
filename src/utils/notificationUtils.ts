export type NotificationPermissionState = NotificationPermission | "unsupported";

export function getNotificationPermission(): NotificationPermissionState {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return "unsupported";
  }
  return Notification.permission;
}

export async function requestNotificationPermission(): Promise<NotificationPermissionState> {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return "unsupported";
  }
  if (Notification.permission === "granted") return "granted";
  if (Notification.permission === "denied") return "denied";
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export async function sendTimerFinishedNotification(
  label: string,
  kind: "timer" | "reminder"
): Promise<void> {
  if (typeof window === "undefined" || !("Notification" in window)) return;
  if (Notification.permission !== "granted") return;

  const title =
    kind === "reminder"
      ? `Nipa Reminder: ${label}`
      : `Nipa Timer Complete: ${label}`;
  const body =
    kind === "reminder"
      ? `সময় হয়ে গেছে! মনে আছে তো: ${label}`
      : `আপনার "${label}" টাইমার শেষ হয়েছে!`;

  try {
    if ("serviceWorker" in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === "function") {
        await reg.showNotification(title, {
          body,
          icon: "/pwa-192x192.png",
          badge: "/pwa-192x192.png",
          tag: `nipa-timer-${label}`,
          requireInteraction: true,
        });
        return;
      }
    }
  } catch {
    // Fallback to standard Notification API
  }

  try {
    new Notification(title, {
      body,
      icon: "/pwa-192x192.png",
      tag: `nipa-timer-${label}`,
    });
  } catch {
    // Notification blocked or unsupported in background context
  }
}

export async function sendHabitCheckInNotification(
  habitTitle: string
): Promise<void> {
  if (typeof window === "undefined" || !("Notification" in window)) return;
  if (Notification.permission !== "granted") return;

  const title = `Nipa Check-In: ${habitTitle}`;
  const body = `নিপার রিমাইন্ডার — "${habitTitle}" সম্পন্ন করতে ভুলবেন না!`;

  try {
    if ("serviceWorker" in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === "function") {
        await reg.showNotification(title, {
          body,
          icon: "/pwa-192x192.png",
          badge: "/pwa-192x192.png",
          tag: `nipa-habit-${habitTitle}`,
        });
        return;
      }
    }
  } catch {
    // Fallback
  }

  try {
    new Notification(title, {
      body,
      icon: "/pwa-192x192.png",
      tag: `nipa-habit-${habitTitle}`,
    });
  } catch {
    // Ignore
  }
}

