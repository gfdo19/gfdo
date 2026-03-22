import type { Notification } from "./types";
import { getDriveImageUrl } from "./driveImage";
import { getBackendType, getMysqlApiEndpoint, getMysqlApiToken } from "./backendService";
import { getScriptUrl } from "./googleSheets";

const LAST_NOTIFIED_KEY = "push_last_notified_ids";
const PERMISSION_ASKED_KEY = "push_permission_asked";
const VAPID_PUBLIC_KEY = "BOpeIsLFNyUkjTZ-rXnmz6hAuQMefqhxPSSVl5JEVPU4zxj6ss2fKJjA9HMCIbRo3sLWT0Ma1kaXw5ZMxBpe1Us";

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
 * URL-safe base64 কে Uint8Array-এ রূপান্তর
 */
function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

/**
 * ব্যাকএন্ড API কল হেল্পার (MySQL বা Google Sheets)
 */
async function pushApiCall<T>(action: string, params: Record<string, unknown>): Promise<T> {
  const backend = getBackendType();
  
  if (backend === "mysql") {
    const endpoint = getMysqlApiEndpoint();
    const token = getMysqlApiToken();
    if (!endpoint || !token) throw new Error("MySQL API কনফিগার করা হয়নি");

    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Api-Token": token },
      body: JSON.stringify({ action, ...params }),
    });
    const data = await res.json();
    if (data.error) throw new Error(data.error);
    return data.result as T;
  }

  // Google Sheets fallback
  const scriptUrl = getScriptUrl();
  if (!scriptUrl) throw new Error("Google Apps Script URL সেট করা হয়নি");

  const res = await fetch(scriptUrl, {
    method: "POST",
    headers: { "Content-Type": "text/plain" },
    body: JSON.stringify({ action, ...params }),
  });
  const data = await res.json();
  if (data.error) throw new Error(data.error);
  return data.result as T;
}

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
 * ব্রাউজার সাবস্ক্রিপশন তৈরি এবং নিজের ব্যাকএন্ডে সেভ
 */
export const subscribeToPush = async (
  samitiCode: string,
  memberId: string
): Promise<boolean> => {
  try {
    if (!isPushPermissionGranted()) return false;

    const registration = await navigator.serviceWorker.ready;

    let subscription = await registration.pushManager.getSubscription();

    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY).buffer as ArrayBuffer,
      });
    }

    const subJson = subscription.toJSON();
    if (!subJson.endpoint || !subJson.keys?.p256dh || !subJson.keys?.auth) {
      console.warn("Invalid subscription keys");
      return false;
    }

    await pushApiCall("subscribePush", {
      samiti_code: samitiCode,
      member_id: memberId,
      endpoint: subJson.endpoint,
      p256dh: subJson.keys.p256dh,
      auth: subJson.keys.auth,
    });

    console.log("✅ Push subscription saved to backend");
    return true;
  } catch (err) {
    console.error("subscribeToPush error:", err);
    return false;
  }
};

/**
 * ব্যাকএন্ড API দিয়ে পুশ নোটিফিকেশন পাঠানো (অ্যাডমিন থেকে)
 */
export const sendPushToMembers = async (
  samitiCode: string,
  title: string,
  body: string,
  targetMemberIds?: string[]
): Promise<{ sent: number; failed: number }> => {
  try {
    const result = await pushApiCall<{ sent: number; failed: number }>("sendPush", {
      samiti_code: samitiCode,
      title,
      body,
      url: "/notifications",
      target_member_ids: targetMemberIds,
    });

    return result || { sent: 0, failed: 0 };
  } catch (err) {
    console.error("sendPushToMembers error:", err);
    return { sent: 0, failed: 0 };
  }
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
  const arr = Array.from(ids).slice(-50);
  localStorage.setItem(LAST_NOTIFIED_KEY, JSON.stringify(arr));
};

/**
 * নতুন আনরিড নোটিফিকেশনগুলো নেটিভ পুশ হিসেবে দেখানো (ফলব্যাক)
 */
export const showNativeNotifications = async (
  notifications: Notification[],
  currentUserId: string
): Promise<void> => {
  if (!isPushPermissionGranted()) return;
  if (!notifications?.length) return;

  const notifiedIds = getNotifiedIds();

  const newNotifications = notifications.filter((n) => {
    if (notifiedIds.has(n.id)) return false;
    const readList = (n.readBy || "").split(",").map((s) => s.trim()).filter(Boolean);
    return !readList.includes(currentUserId);
  });

  if (!newNotifications.length) return;

  const registration = await navigator.serviceWorker?.ready;
  const customLogo = localStorage.getItem("samiti_logo");
  const iconUrl = customLogo ? getDriveImageUrl(customLogo) : "/pwa-192x192.png";

  for (const n of newNotifications) {
    const options: NotificationOptions & Record<string, unknown> = {
      body: n.message,
      icon: iconUrl,
      badge: iconUrl,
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
