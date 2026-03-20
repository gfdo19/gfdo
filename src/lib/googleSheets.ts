import type { Member, MonthlyDue, AnnualDue, SpecialDue, Expense, Investment, AppSettings, LoginResult, Group, Notification } from "./types";
import { getBackendType, getMysqlApiEndpoint, getMysqlApiToken } from "./backendService";

// ===== Dual-Write (Bidirectional Sync) =====
const DUAL_SYNC_KEY = "samiti_dual_sync";

export function isDualSyncEnabled(): boolean {
  return localStorage.getItem(DUAL_SYNC_KEY) === "true";
}

export function setDualSync(enabled: boolean) {
  localStorage.setItem(DUAL_SYNC_KEY, enabled ? "true" : "false");
}

// ===== Mirror Retry Queue =====
interface MirrorQueueItem {
  target: "sheets" | "mysql";
  action: string;
  params: Record<string, unknown>;
  fallbackAction?: string;
  fallbackParams?: Record<string, unknown>;
  attempts: number;
  addedAt: number;
}

type MirrorWritePayload = Pick<MirrorQueueItem, "target" | "action" | "params" | "fallbackAction" | "fallbackParams">;

const MIRROR_QUEUE_KEY = "samiti_mirror_retry_queue";
const MAX_RETRY_ATTEMPTS = 5;
const MAX_QUEUE_AGE_MS = 24 * 60 * 60 * 1000; // 24 hours
let retryTimerId: ReturnType<typeof setTimeout> | null = null;

const UPDATE_TO_ADD_MAP: Record<string, string> = {
  updateMember: "addMember",
  updateMonthlyDue: "addMonthlyDue",
  updateAnnualDue: "addAnnualDue",
  updateSpecialDue: "addSpecialDue",
  updateInvestment: "addInvestment",
  updateGroup: "addGroup",
  updateBankTransaction: "addBankTransaction",
  updatePaymentRequest: "addPaymentRequest",
};

function isMirrorNotFoundError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const msg = error.message.toLowerCase();
  return msg.includes("ডাটা পাওয়া যায়নি") || msg.includes("not found");
}

function getMirrorQueue(): MirrorQueueItem[] {
  try {
    const raw = localStorage.getItem(MIRROR_QUEUE_KEY);
    if (!raw) return [];
    const items = JSON.parse(raw) as MirrorQueueItem[];
    // Purge stale items (>24h)
    const now = Date.now();
    return items.filter(i => now - i.addedAt < MAX_QUEUE_AGE_MS && i.attempts < MAX_RETRY_ATTEMPTS);
  } catch { return []; }
}

function saveMirrorQueue(queue: MirrorQueueItem[]) {
  if (queue.length === 0) {
    localStorage.removeItem(MIRROR_QUEUE_KEY);
  } else {
    localStorage.setItem(MIRROR_QUEUE_KEY, JSON.stringify(queue));
  }
}

function extractBulkDues(params: Record<string, unknown>): Record<string, unknown>[] {
  const dues = params.dues;
  if (Array.isArray(dues)) {
    return dues.filter((item): item is Record<string, unknown> => !!item && typeof item === "object");
  }
  return [];
}

async function runMirrorWrite(item: MirrorWritePayload): Promise<void> {
  const runPrimary = async () => {
    if (item.target === "sheets") {
      if (item.action === "bulkAddMonthlyDues") {
        const dues = extractBulkDues(item.params);
        for (const due of dues) {
          await sheetsCall("addMonthlyDue", { due });
        }
        return;
      }
      await sheetsCall(item.action, item.params);
      return;
    }

    if (item.action === "bulkAddMonthlyDues") {
      const dues = extractBulkDues(item.params);
      for (const due of dues) {
        await mysqlCall("addMonthlyDue", { due });
      }
      return;
    }

    await mysqlCall(item.action, item.params);
  };

  try {
    await runPrimary();
  } catch (error) {
    if (item.fallbackAction && isMirrorNotFoundError(error)) {
      if (item.target === "sheets") {
        await sheetsCall(item.fallbackAction, item.fallbackParams || item.params);
      } else {
        await mysqlCall(item.fallbackAction, item.fallbackParams || item.params);
      }
      return;
    }
    throw error;
  }
}

function enqueueMirror(item: Omit<MirrorQueueItem, "attempts" | "addedAt">) {
  const queue = getMirrorQueue();
  // Dedup: same target+action+params already in queue? skip
  const key = `${item.target}:${item.action}:${JSON.stringify(item.params)}`;
  const exists = queue.some(q => `${q.target}:${q.action}:${JSON.stringify(q.params)}` === key);
  if (exists) {
    console.info("[MirrorQueue] ডুপ্লিকেট, স্কিপ:", item.action);
    return;
  }
  queue.push({ ...item, attempts: 0, addedAt: Date.now() });
  saveMirrorQueue(queue);
  console.info(`[MirrorQueue] কিউতে যোগ হয়েছে: ${item.action} → ${item.target} (কিউ সাইজ: ${queue.length})`);
  scheduleRetry();
}

function scheduleRetry(delayMs = 30_000) {
  if (retryTimerId) return; // already scheduled
  const queue = getMirrorQueue();
  if (queue.length === 0) return;
  retryTimerId = setTimeout(() => {
    retryTimerId = null;
    processRetryQueue();
  }, delayMs);
}

async function processRetryQueue() {
  const queue = getMirrorQueue();
  if (queue.length === 0) return;

  console.info(`[MirrorQueue] রিট্রাই শুরু (${queue.length} আইটেম)...`);
  const remaining: MirrorQueueItem[] = [];

  for (const item of queue) {
    try {
      await runMirrorWrite(item);
      console.info(`[MirrorQueue] ✅ রিট্রাই সফল: ${item.action} → ${item.target}`);
    } catch (err) {
      item.attempts++;
      if (item.attempts < MAX_RETRY_ATTEMPTS) {
        remaining.push(item);
        console.warn(`[MirrorQueue] ❌ রিট্রাই ব্যর্থ (${item.attempts}/${MAX_RETRY_ATTEMPTS}): ${item.action}`, err);
      } else {
        console.error(`[MirrorQueue] 🚫 সর্বোচ্চ রিট্রাই শেষ, বাদ দেওয়া হচ্ছে: ${item.action}`);
      }
    }
  }

  saveMirrorQueue(remaining);
  if (remaining.length > 0) {
    // Exponential backoff: 30s → 60s → 120s...
    const nextDelay = Math.min(30_000 * Math.pow(2, remaining[0].attempts - 1), 5 * 60_000);
    scheduleRetry(nextDelay);
  }
}

// Export for status check in Settings
export function getMirrorQueueStatus(): { pending: number; items: MirrorQueueItem[] } {
  const items = getMirrorQueue();
  return { pending: items.length, items };
}

export function clearMirrorQueue() {
  localStorage.removeItem(MIRROR_QUEUE_KEY);
  console.info("[MirrorQueue] কিউ ক্লিয়ার করা হয়েছে");
}

// Boot: process any pending items from previous session
setTimeout(() => processRetryQueue(), 5000);

// Write actions that should be mirrored to the other backend
const WRITE_ACTIONS = [
  "addMember", "updateMember",
  "addMonthlyDue", "updateMonthlyDue", "bulkAddMonthlyDues",
  "addAnnualDue", "updateAnnualDue", "addAnnualDuePayment",
  "addSpecialDue", "updateSpecialDue", "addSpecialDuePayment",
  "addSpecialDueDefinition", "deleteSpecialDueDefinition",
  "addExpense",
  "addInvestment", "updateInvestment", "addInvestmentPayment",
  "addGroup", "updateGroup",
  "sendNotification",
  "addPaymentRecord", "deletePaymentRecord",
  "reverseMonthlyDues", "reverseAnnualDuePayment", "reverseSpecialDuePayment",
  "addBankTransaction", "updateBankTransaction",
  "addWithdrawal",
  "addPaymentRequest", "updatePaymentRequest", "approvePaymentRequest", "rejectPaymentRequest",
  "addBanner", "updateBanner", "deleteBanner",
];

// "add" → "update" ম্যাপিং: মিরর রাইটে ডিডুপ্লিকেশনের জন্য
const ADD_TO_UPDATE_MAP: Record<string, string> = {
  addMember: "updateMember",
  addMonthlyDue: "updateMonthlyDue",
  addAnnualDue: "updateAnnualDue",
  addSpecialDue: "updateSpecialDue",
  addInvestment: "updateInvestment",
  addGroup: "updateGroup",
  addBankTransaction: "updateBankTransaction",
  addPaymentRequest: "updatePaymentRequest",
};

function getMirrorFallback(
  originalAction: string,
  originalParams: Record<string, unknown>,
  mirrorAction: string
): Pick<MirrorWritePayload, "fallbackAction" | "fallbackParams"> {
  const addAction = UPDATE_TO_ADD_MAP[mirrorAction];
  if (addAction && addAction === originalAction) {
    return { fallbackAction: originalAction, fallbackParams: originalParams };
  }
  return {};
}

/**
 * প্রাইমারি রেজাল্ট থেকে ID বের করে মিরর রাইটের জন্য ডিডুপ্লিকেটেড প্যারামস তৈরি করে।
 * - "add" অ্যাকশনকে "update"-এ রূপান্তর করে (যদি ম্যাপিং থাকে)
 * - প্রাইমারি থেকে প্রাপ্ত ID মিরর প্যারামসে যোগ করে
 */
function buildMirrorCall(
  action: string,
  params: Record<string, unknown>,
  primaryResult: unknown
): { mirrorAction: string; mirrorParams: Record<string, unknown> } {
  const res = primaryResult as Record<string, unknown> | null;

  // bulk মাসিক চাঁদা: Sheets-এ per-row add হিসেবে মিরর হবে
  if (action === "bulkAddMonthlyDues") {
    const primaryRows = Array.isArray(res?.records)
      ? (res.records as unknown[]).filter((row): row is Record<string, unknown> => !!row && typeof row === "object")
      : [];
    const requestRows = extractBulkDues(params);

    return {
      mirrorAction: action,
      mirrorParams: { dues: primaryRows.length > 0 ? primaryRows : requestRows },
    };
  }

  // প্রাইমারি রেজাল্ট থেকে ID এক্সট্র্যাক্ট
  const id = res?.id || res?.memberId || res?.dueId || res?.groupId || res?.expenseId || res?.investmentId || res?.requestId || "";

  const mirrorParams = { ...params };

  if (id) {
    mirrorParams.id = id;
  }

  // "add" → "update" কনভার্ট করো যদি ID পাওয়া যায়
  const updateAction = ADD_TO_UPDATE_MAP[action];
  if (id && updateAction) {
    return { mirrorAction: updateAction, mirrorParams };
  }

  // ম্যাপিং নেই (payment, expense ইত্যাদি) → আইডি সহ একই অ্যাকশন পাঠাও
  return { mirrorAction: action, mirrorParams };
}

// ⚠️ এই URL টি আপনার Google Apps Script Web App URL দিয়ে বদলান
// Environment variable fallback for production (Vercel)
const ENV_SCRIPT_URL = import.meta.env.VITE_SCRIPT_URL || "";
const SCRIPT_URL = localStorage.getItem("APPS_SCRIPT_URL") || ENV_SCRIPT_URL;

export const setScriptUrl = (url: string) => {
  localStorage.setItem("APPS_SCRIPT_URL", url);
};

export const getScriptUrl = () => {
  return localStorage.getItem("APPS_SCRIPT_URL") || import.meta.env.VITE_SCRIPT_URL || "";
};

export const setRegistryUrl = (url: string) => {
  localStorage.setItem("REGISTRY_SCRIPT_URL", url);
};

export const getRegistryUrl = () => {
  return localStorage.getItem("REGISTRY_SCRIPT_URL") || import.meta.env.VITE_REGISTRY_URL || "https://script.google.com/macros/s/AKfycbxWzeRTi_-R-42ou0Hf4h3C_yl-VGQ2IdavFIOf4kI-M1EZ9CkvdgvcnK6Qvhae98HG/exec";
};

export const isConfigured = () => {
  const backend = getBackendType();
  if (backend === "mysql") {
    return !!getMysqlApiEndpoint() && !!getMysqlApiToken();
  }
  return !!getScriptUrl();
};

// MySQL API call helper
async function mysqlCall<T>(action: string, params: Record<string, unknown> = {}): Promise<T> {
  const endpoint = getMysqlApiEndpoint();
  const token = getMysqlApiToken();

  if (!endpoint || !token) {
    throw new Error("MySQL API কনফিগার করা হয়নি। সেটিংস থেকে সেটআপ করুন।");
  }

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Api-Token": token,
    },
    body: JSON.stringify({ action, ...params }),
  });

  const raw = await response.text();
  let data: { result?: unknown; error?: string };
  try {
    data = JSON.parse(raw) as { result?: unknown; error?: string };
  } catch {
    throw new Error("MySQL API URL ভুল অথবা সার্ভার JSON রেসপন্স দিচ্ছে না।");
  }

  if (!response.ok) {
    throw new Error(data.error || `HTTP ${response.status}`);
  }

  if (data.error) throw new Error(data.error);
  return data.result as T;
}

// Google Sheets API call helper (exported for migration use)
export async function sheetsCall<T>(action: string, params: Record<string, unknown> = {}, customUrl?: string): Promise<T> {
  const url = customUrl || getScriptUrl();
  if (!url) {
    throw new Error("Google Apps Script URL সেট করা হয়নি।");
  }

  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "text/plain" },
    body: JSON.stringify({ action, ...params }),
  });

  const data = await response.json();
  if (data.error) throw new Error(data.error);
  return data.result as T;
}

// Registry actions that should go to MySQL when mysql backend is active
const REGISTRY_ACTIONS = ["register", "check_code", "generate_code", "lookup", "getAllRegistry"];

// Generic fetch helper — auto-routes based on backend type with auto-fallback + dual-write
async function apiCall<T>(action: string, params: Record<string, unknown> = {}, customUrl?: string): Promise<T> {
  // customUrl means it's a registry call
  if (customUrl && REGISTRY_ACTIONS.includes(action)) {
    const backend = getBackendType();
    if (backend === "mysql") {
      try {
        return await mysqlCall<T>(action, params);
      } catch (e) {
        console.warn("[Registry] MySQL ব্যর্থ, Sheets ফলব্যাক:", e);
        return sheetsCall<T>(action, params, customUrl);
      }
    }
  }
  
  if (customUrl) {
    return sheetsCall<T>(action, params, customUrl);
  }

  const backend = getBackendType();
  const dualSync = isDualSyncEnabled();
  const isWriteAction = WRITE_ACTIONS.includes(action);
  
  // Debug logging for dual-sync diagnosis
  if (isWriteAction) {
    console.info(`[API] action=${action} backend=${backend} dualSync=${dualSync} sheetsUrl=${!!getScriptUrl()} mysqlConfigured=${!!getMysqlApiEndpoint()}`);
  }
  
  // MySQL primary → Google Sheets fallback
  if (backend === "mysql") {
    try {
      const result = await mysqlCall<T>(action, params);
      
      // Dual-write: mirror write to Google Sheets in background (dedup via ID)
      if (dualSync && isWriteAction) {
        const sheetsUrl = getScriptUrl();
        if (sheetsUrl) {
          const { mirrorAction, mirrorParams } = buildMirrorCall(action, params, result);
          const fallback = getMirrorFallback(action, params, mirrorAction);
          const mirrorPayload: MirrorWritePayload = {
            target: "sheets",
            action: mirrorAction,
            params: mirrorParams,
            ...fallback,
          };
          console.info(`[DualSync] ▶ Sheets মিরর: ${mirrorAction}`, mirrorParams);
          runMirrorWrite(mirrorPayload).then(() => {
            console.info(`[DualSync] ✅ Sheets মিরর সফল: ${mirrorAction}`);
          }).catch((err) => {
            console.warn(`[DualSync] ❌ Sheets মিরর ব্যর্থ, কিউতে যোগ হচ্ছে (${mirrorAction}):`, err);
            enqueueMirror(mirrorPayload);
          });
        } else {
          console.warn(`[DualSync] ⚠ Sheets URL নেই, মিরর স্কিপ`);
        }
      }
      
      return result;
    } catch (mysqlError) {
      console.warn(`[AutoFallback] MySQL ব্যর্থ (${action}):`, mysqlError);
      
      const sheetsUrl = getScriptUrl();
      if (sheetsUrl) {
        console.info(`[AutoFallback] Google Sheets এ ফলব্যাক হচ্ছে...`);
        try {
          const result = await sheetsCall<T>(action, params);
          if (!sessionStorage.getItem("fallback_notified")) {
            sessionStorage.setItem("fallback_notified", "true");
            console.info("[AutoFallback] ✅ Google Sheets ফলব্যাক সফল");
          }
          return result;
        } catch (sheetsError) {
          throw sheetsError;
        }
      }
      throw mysqlError;
    }
  }
  
  // Google Sheets primary
  try {
    const result = await sheetsCall<T>(action, params);
    
    // Dual-write: mirror write to MySQL in background (dedup via ID)
    if (dualSync && isWriteAction) {
      const mysqlEndpoint = getMysqlApiEndpoint();
      const mysqlToken = getMysqlApiToken();
      if (mysqlEndpoint && mysqlToken) {
        const { mirrorAction, mirrorParams } = buildMirrorCall(action, params, result);
        const fallback = getMirrorFallback(action, params, mirrorAction);
        const mirrorPayload: MirrorWritePayload = {
          target: "mysql",
          action: mirrorAction,
          params: mirrorParams,
          ...fallback,
        };
        console.info(`[DualSync] ▶ MySQL মিরর: ${mirrorAction}`, mirrorParams);
        runMirrorWrite(mirrorPayload).then(() => {
          console.info(`[DualSync] ✅ MySQL মিরর সফল: ${mirrorAction}`);
        }).catch((err) => {
          console.warn(`[DualSync] ❌ MySQL মিরর ব্যর্থ, কিউতে যোগ হচ্ছে (${mirrorAction}):`, err);
          enqueueMirror(mirrorPayload);
        });
      } else {
        console.warn(`[DualSync] ⚠ MySQL কনফিগ নেই, মিরর স্কিপ`);
      }
    }
    
    return result;
  } catch (error) {
    if (error instanceof Error) throw error;
    throw new Error("সার্ভারে সমস্যা হয়েছে। আবার চেষ্টা করুন।");
  }
}

// ===== Authentication =====
export const login = (username: string, password: string): Promise<LoginResult> =>
  apiCall<LoginResult>("login", { username, password });

// ===== Members =====
export const getMembers = (): Promise<Member[]> =>
  apiCall<Member[]>("getMembers");

export const getMember = (id: string): Promise<Member> =>
  apiCall<Member>("getMember", { id });

export const addMember = (member: Omit<Member, "id">): Promise<Member> =>
  apiCall<Member>("addMember", { member });

export const updateMember = (id: string, member: Partial<Member>): Promise<Member> =>
  apiCall<Member>("updateMember", { id, member });

// ===== Monthly Dues =====
export const getMonthlyDues = (memberId?: string): Promise<MonthlyDue[]> =>
  apiCall<MonthlyDue[]>("getMonthlyDues", { memberId });

export const addMonthlyDue = (due: Omit<MonthlyDue, "id">): Promise<MonthlyDue> =>
  apiCall<MonthlyDue>("addMonthlyDue", { due });

// Bulk add monthly dues (MySQL only - single request for all months)
export const bulkAddMonthlyDues = (dues: Omit<MonthlyDue, "id">[]): Promise<{ inserted: number; records: MonthlyDue[] }> =>
  apiCall<{ inserted: number; records: MonthlyDue[] }>("bulkAddMonthlyDues", { dues });

export const updateMonthlyDue = (id: string, due: Partial<MonthlyDue>): Promise<MonthlyDue> =>
  apiCall<MonthlyDue>("updateMonthlyDue", { id, due });

// ===== Annual Dues =====
export const getAnnualDues = (memberId?: string): Promise<AnnualDue[]> =>
  apiCall<AnnualDue[]>("getAnnualDues", { memberId });

export const addAnnualDue = (due: Omit<AnnualDue, "id">): Promise<AnnualDue> =>
  apiCall<AnnualDue>("addAnnualDue", { due });

export const updateAnnualDue = (id: string, due: Partial<AnnualDue>): Promise<AnnualDue> =>
  apiCall<AnnualDue>("updateAnnualDue", { id, due });

export const addAnnualDuePayment = (dueId: string, payment: {
  amount: number;
  paidDate: string;
  receiver: string;
  receiptNumber: string;
  receiptUrl: string;
}): Promise<AnnualDue> =>
  apiCall<AnnualDue>("addAnnualDuePayment", { dueId, payment });

// ===== Special Dues =====
export const getSpecialDues = (memberId?: string): Promise<SpecialDue[]> =>
  apiCall<SpecialDue[]>("getSpecialDues", { memberId });

export const addSpecialDue = (due: Omit<SpecialDue, "id">): Promise<SpecialDue> =>
  apiCall<SpecialDue>("addSpecialDue", { due });

export const updateSpecialDue = (id: string, due: Partial<SpecialDue>): Promise<SpecialDue> =>
  apiCall<SpecialDue>("updateSpecialDue", { id, due });

export const addSpecialDuePayment = (dueId: string, payment: {
  amount: number;
  paidDate: string;
  receiver: string;
  receiptNumber: string;
  receiptUrl: string;
}): Promise<SpecialDue> =>
  apiCall<SpecialDue>("addSpecialDuePayment", { dueId, payment });

// ===== Special Due Definitions =====
export const getSpecialDueDefinitions = (): Promise<import("./types").SpecialDueDefinition[]> =>
  apiCall<import("./types").SpecialDueDefinition[]>("getSpecialDueDefinitions");

export const addSpecialDueDefinition = (def: { title: string; amount: number; description: string }): Promise<import("./types").SpecialDueDefinition> =>
  apiCall<import("./types").SpecialDueDefinition>("addSpecialDueDefinition", { definition: def });

export const deleteSpecialDueDefinition = (id: string): Promise<{ success: boolean }> =>
  apiCall<{ success: boolean }>("deleteSpecialDueDefinition", { id });

// ===== Expenses =====
export const getExpenses = (): Promise<Expense[]> =>
  apiCall<Expense[]>("getExpenses");

export const addExpense = (expense: Omit<Expense, "id">): Promise<Expense> =>
  apiCall<Expense>("addExpense", { expense });

// ===== Investments =====
export const getInvestments = (): Promise<Investment[]> =>
  apiCall<Investment[]>("getInvestments");

export const addInvestment = (investment: Omit<Investment, "id">): Promise<Investment> =>
  apiCall<Investment>("addInvestment", { investment });

export const updateInvestment = (id: string, investment: Partial<Investment>): Promise<Investment> =>
  apiCall<Investment>("updateInvestment", { id, investment });

export const addInvestmentPayment = (investmentId: string, payment: {
  amount: number;
  paidDate: string;
  receiptUrl: string;
  note: string;
  type: "installment" | "return";
}): Promise<Investment> =>
  apiCall<Investment>("addInvestmentPayment", { investmentId, payment });

// ===== File Upload =====
export const uploadFile = (
  base64Data: string,
  fileName: string,
  mimeType: string,
  memberId: string,
  fileType: string
): Promise<{ url: string }> =>
  apiCall<{ url: string }>("uploadFile", {
    base64Data,
    fileName,
    mimeType,
    memberId,
    fileType,
  });

// ===== Settings =====
export const getSettings = (): Promise<AppSettings> =>
  apiCall<AppSettings>("getSettings");

// ===== Groups =====
const normalizeGroupStartDate = (value: unknown): string => {
  const raw = String(value || "").trim();
  if (!raw) return new Date().toISOString();

  const normalized = raw.replace(/T(\d{2}:\d{2}:\d{2})\.$/, "T$1.000Z");
  const parsed = new Date(normalized);
  if (!Number.isNaN(parsed.getTime())) return parsed.toISOString();

  // MySQL datetime fallback: "YYYY-MM-DD HH:mm:ss"
  const mysqlLike = raw.replace(" ", "T") + "Z";
  const parsedMysql = new Date(mysqlLike);
  if (!Number.isNaN(parsedMysql.getTime())) return parsedMysql.toISOString();

  return new Date().toISOString();
};

export const getGroups = async (): Promise<Group[]> => {
  const groups = await apiCall<Group[]>("getGroups");
  return (groups || []).map((g: any) => ({
    ...g,
    startDate: normalizeGroupStartDate(g.startDate || g.createdAt || g.created_at),
    monthlyRates: typeof g.monthlyRates === 'string' ? (() => { try { return JSON.parse(g.monthlyRates as any); } catch { return []; } })() : (g.monthlyRates || []),
    annualDueAmount: Number(g.annualDueAmount) || 0,
  }));
};

export const addGroup = (group: Omit<Group, "id" | "createdAt">): Promise<Group> =>
  apiCall<Group>("addGroup", { group });

export const updateGroup = (id: string, group: Partial<Group>): Promise<Group> =>
  apiCall<Group>("updateGroup", { id, group });

export const deleteGroup = (id: string): Promise<{ success: boolean }> =>
  apiCall<{ success: boolean }>("deleteGroup", { id });

// ===== Summary =====
export const getMemberSummary = (memberId: string): Promise<{
  totalMonthly: number;
  paidMonthly: number;
  totalAnnual: number;
  totalSpecial: number;
  grandTotal: number;
}> => apiCall("getMemberSummary", { memberId });

// ===== Finance Summary =====
export const getFinanceSummary = (): Promise<{
  totalBalance: number;
  cashInHand: number;
  bankBalance: number;
  totalIncome: number;
  totalExpense: number;
  totalInvestment: number;
  totalReturn: number;
  totalWithdrawals: number;
  recentTransactions: Array<{
    id: string;
    desc: string;
    amount: string;
    date: string;
    type: "income" | "expense" | "transfer" | "investment";
  }>;
}> => apiCall("getFinanceSummary");

// ===== Notifications =====
export const getNotifications = (): Promise<Notification[]> =>
  apiCall<Notification[]>("getNotifications");

export const sendNotification = (notification: {
  title: string;
  message: string;
  target: string;
  createdBy: string;
  createdByName: string;
}): Promise<Notification> =>
  apiCall<Notification>("sendNotification", { notification });

export const markNotificationRead = (notificationId: string, memberId: string): Promise<{ success: boolean }> =>
  apiCall<{ success: boolean }>("markNotificationRead", { notificationId, memberId });

export const dismissNotification = (notificationId: string, memberId: string): Promise<{ success: boolean }> =>
  apiCall<{ success: boolean }>("dismissNotification", { notificationId, memberId });

export const deleteNotification = (notificationId: string): Promise<{ success: boolean }> =>
  apiCall<{ success: boolean }>("deleteNotification", { notificationId });

// ===== Payment Records =====
export const getPaymentRecords = (memberId?: string): Promise<import("./types").PaymentRecord[]> =>
  apiCall<import("./types").PaymentRecord[]>("getPaymentRecords", { memberId });

export const addPaymentRecord = (record: Omit<import("./types").PaymentRecord, "id" | "createdAt">): Promise<import("./types").PaymentRecord> =>
  apiCall<import("./types").PaymentRecord>("addPaymentRecord", { record });

export const deletePaymentRecord = (id: string): Promise<{ success: boolean }> =>
  apiCall<{ success: boolean }>("deletePaymentRecord", { id });

// রিসিভ ডিলিটের সময় সংশ্লিষ্ট চাঁদা রিভার্স করা
export const reverseMonthlyDues = (memberId: string, months: string[]): Promise<{ success: boolean; reversed: number }> =>
  apiCall<{ success: boolean; reversed: number }>("reverseMonthlyDues", { memberId, months });

export const reverseAnnualDuePayment = (memberId: string, amount: number, receiptNumber: string): Promise<{ success: boolean }> =>
  apiCall<{ success: boolean }>("reverseAnnualDuePayment", { memberId, amount, receiptNumber });

export const reverseSpecialDuePayment = (memberId: string, title: string, amount: number, receiptNumber: string): Promise<{ success: boolean }> =>
  apiCall<{ success: boolean }>("reverseSpecialDuePayment", { memberId, title, amount, receiptNumber });

// ===== Bank Transactions =====
export const getBankTransactions = (): Promise<Array<{
  id: string; type: string; amount: number; date: string;
  description: string; receiptUrl: string; bankName: string;
  accountInfo: string; recordedBy: string; adminId: string; status?: string; createdAt: string;
}>> => apiCall("getBankTransactions");

export const addBankTransaction = (transaction: {
  type: string; amount: number; date: string;
  description: string; receiptUrl: string; bankName: string;
  accountInfo: string; recordedBy: string; adminId?: string;
}): Promise<any> => apiCall("addBankTransaction", { transaction });

export const deleteBankTransaction = (id: string): Promise<{ success: boolean }> =>
  apiCall<{ success: boolean }>("deleteBankTransaction", { id });

export const approveBankTransaction = (id: string): Promise<any> =>
  apiCall("approveBankTransaction", { id });

// ===== Payment Requests =====
export const getPaymentRequests = (memberId?: string): Promise<import("./types").PaymentRequest[]> =>
  apiCall<import("./types").PaymentRequest[]>("getPaymentRequests", { memberId });

export const addPaymentRequest = (request: Omit<import("./types").PaymentRequest, "id" | "createdAt" | "status" | "reviewedAt" | "reviewedBy" | "adminNote">): Promise<import("./types").PaymentRequest> =>
  apiCall<import("./types").PaymentRequest>("addPaymentRequest", { request });

export const approvePaymentRequest = (id: string, data: {
  monthlyAmount?: number;
  perMonthAmount?: number;
  annualAmount?: number;
  grandTotal?: number;
  adminNote?: string;
  reviewedBy: string;
}): Promise<import("./types").PaymentRequest> =>
  apiCall<import("./types").PaymentRequest>("approvePaymentRequest", { id, data });

export const rejectPaymentRequest = (id: string, data: {
  adminNote: string;
  reviewedBy: string;
}): Promise<import("./types").PaymentRequest> =>
  apiCall<import("./types").PaymentRequest>("rejectPaymentRequest", { id, data });

// ===== Dashboard Summary =====
export const getDashboardSummary = (): Promise<{
  totalMembers: number;
  totalCollected: number;
  monthlyCollected: number;
  annualCollected: number;
  specialCollected: number;
  totalExpense: number;
  bankBalance: number;
  totalDue: number;
  adminCash: number;
  totalInvestment: number;
  totalReturn: number;
  totalWithdrawals: number;
  investmentProfit: number;
  investmentLoss: number;
  currentInvestmentLocked: number;
  totalAddFee: number;
  membersFullyPaid: number;
  membersPartialPaid: number;
  membersUnpaid: number;
}> => apiCall("getDashboardSummary");

// ===== Registry Functions =====
export const registerSamiti = (data: { code: string; name: string; script_url: string }): Promise<{ success: boolean; auto_id?: string }> => {
  const registryUrl = getRegistryUrl();
  if (!registryUrl) return Promise.resolve({ success: false });
  return apiCall("register", data, registryUrl);
};

export const lookupSamiti = (code: string): Promise<{ script_url: string; name: string }> => {
  const registryUrl = getRegistryUrl();
  if (!registryUrl) throw new Error("Registry URL সেট করা নেই");
  return apiCall<{ script_url: string; name: string }>("lookup", { code }, registryUrl);
};

export const checkSamitiCode = (code: string): Promise<{ exists: boolean; name?: string }> => {
  const registryUrl = getRegistryUrl();
  if (!registryUrl) return Promise.resolve({ exists: false });
  return apiCall<{ exists: boolean; name?: string }>("check_code", { code }, registryUrl);
};

export const generateSamitiCode = (): Promise<{ code: string }> => {
  const registryUrl = getRegistryUrl();
  if (!registryUrl) throw new Error("Registry URL সেট করা নেই");
  return apiCall<{ code: string }>("generate_code", {}, registryUrl);
};

// ===== Receipt Lookup =====
export const lookupReceipt = (receiptNumber: string): Promise<{ found: boolean; receiptUrl?: string }> =>
  apiCall<{ found: boolean; receiptUrl?: string }>("lookupReceipt", { receiptNumber });

// ===== SMS Settings =====
export const getSmsSettings = (): Promise<any> =>
  apiCall<any>("getSmsSettings");

export const saveSmsSettings = (config: any): Promise<{ success: boolean }> =>
  apiCall<{ success: boolean }>("saveSmsSettings", { config });

export const sendTestSms = (phone: string): Promise<{ success: boolean }> =>
  apiCall<{ success: boolean }>("sendTestSms", { phone });

// ===== Withdrawals =====
export const getWithdrawals = (memberId?: string): Promise<import("./types").WithdrawalRecord[]> =>
  apiCall<import("./types").WithdrawalRecord[]>("getWithdrawals", { memberId });

export const addWithdrawal = (withdrawal: Omit<import("./types").WithdrawalRecord, "id" | "createdAt">): Promise<import("./types").WithdrawalRecord> =>
  apiCall<import("./types").WithdrawalRecord>("addWithdrawal", { withdrawal });

// ===== Promotion Banners =====
export interface BannerData {
  id: string;
  imageUrl: string;
  title: string;
  link: string;
  order: number;
  active: boolean;
  createdAt: string;
}

export const getBanners = (): Promise<BannerData[]> =>
  apiCall<BannerData[]>("getBanners").then(res => res || []);

export const addBanner = (banner: Omit<BannerData, "id" | "createdAt">): Promise<BannerData> =>
  apiCall<BannerData>("addBanner", { banner });

export const updateBanner = (id: string, updates: Partial<BannerData>): Promise<BannerData> =>
  apiCall<BannerData>("updateBanner", { id, updates });

export const deleteBanner = (id: string): Promise<{ success: boolean }> =>
  apiCall<{ success: boolean }>("deleteBanner", { id });
