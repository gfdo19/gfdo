import type { Notification } from "./types";

const LAST_NOTIFIED_KEY = "push_last_notified_ids";
const PERMISSION_ASKED_KEY = "push_permission_asked";

/**
 * নোটিফিকেশন পারমিশন চেক
 */
export const isPushSupported = (): boolean =>
  "Notification" in window && "serviceWorker" in navigator;

export const isPushPermissionGranted = (): boolean =>
  isPushSupported() && Notification.permission === "granted";

export const wasPushPermissionAsked = (): boolean =>
  localStorage.getItem(PERMISSION_ASKED_KEY) === "true";

/**
 * প্রথমবার লগইনে পারমিশন চাওয়া
 */
export const requestPushPermission = async (): Promise<boolean> => {
  if (!isPushSupported()) return false;
  localStorage.setItem(PERMISSION_ASKED_KEY, "true");

  if (Notification.permission === "granted") return true;
  if (Notification.permission === "denied") return false;

  const result = await Notification.requestPermission();
  return result === "granted";
};

/**
 * আগে যেসব নোটিফিকেশন দেখানো হয়েছে তার আইডি তালিকা
 */
const getNotifiedIds = (): Set<string> => {
  try {
    const stored = localStorage.getItem(LAST_NOTIFIED_KEY);
    return stored ? new Set(JSON.parse(stored)) : new Set();
  } catch {
    return new Set();
  }
};

const saveNotifiedIds = (ids: Set<string>) => {
  // সর্বোচ্চ ৫০টি আইডি রাখা হবে
  const arr = Array.from(ids).slice(-50);
  localStorage.setItem(LAST_NOTIFIED_KEY, JSON.stringify(arr));
};

/**
 * নতুন আনরিড নোটিফিকেশনগুলো নেটিভ পুশ হিসেবে দেখানো
 */
export const showNativeNotifications = async (
  notifications: Notification[],
  currentUserId: string
): Promise<void> => {
  if (!isPushPermissionGranted()) return;
  if (!notifications?.length) return;

  const notifiedIds = getNotifiedIds();

  // ফিল্টার: আনরিড + আগে দেখানো হয়নি
  const newNotifications = notifications.filter((n) => {
    if (notifiedIds.has(n.id)) return false;
    const readList = (n.readBy || "").split(",").map((s) => s.trim()).filter(Boolean);
    return !readList.includes(currentUserId);
  });

  if (!newNotifications.length) return;

  // Service Worker Registration দিয়ে দেখানো (ব্যাকগ্রাউন্ডেও কাজ করবে)
  const registration = await navigator.serviceWorker?.ready;

  for (const n of newNotifications) {
    const options: NotificationOptions & Record<string, unknown> = {
      body: n.message,
      icon: "/pwa-192x192.png",
      badge: "/pwa-192x192.png",
      tag: `samiti-${n.id}`,
      vibrate: [200, 100, 200],
      data: { url: "/notifications", id: n.id },
    };

    try {
      if (registration) {
        await registration.showNotification(`📢 ${n.title}`, options);
      } else {
        new window.Notification(`📢 ${n.title}`, options);
      }
    } catch (err) {
      console.warn("Push notification failed:", err);
    }

    notifiedIds.add(n.id);
  }

  saveNotifiedIds(notifiedIds);
};

/**
 * সার্ভিস ওয়ার্কারে নোটিফিকেশন ক্লিক হ্যান্ডলার যুক্ত
 */
export const setupNotificationClickHandler = () => {
  if (!("serviceWorker" in navigator)) return;

  navigator.serviceWorker.addEventListener("message", (event) => {
    if (event.data?.type === "NOTIFICATION_CLICK" && event.data?.url) {
      window.location.href = event.data.url;
    }
  });
};
