/**
 * Backend Service Abstraction Layer
 * ===================================
 * Google Sheets ↔ MySQL (Hostinger) দুই ব্যাকএন্ডের মধ্যে সুইচ করার জন্য
 */

import { supabase } from "@/integrations/supabase/client";

export type BackendType = "google_sheets" | "mysql";

const BACKEND_TYPE_KEY = "samiti_backend_type";
const MYSQL_API_URL_KEY = "samiti_mysql_api_url";
const MYSQL_API_TOKEN_KEY = "samiti_mysql_api_token";

function normalizeMysqlUrl(url: string): string {
  return url.trim().replace(/\/+$/, "");
}

function normalizeSamitiCode(code: string): string {
  return code.trim().toUpperCase();
}

export function resolveMysqlApiEndpoint(baseUrl: string): string {
  const normalized = normalizeMysqlUrl(baseUrl);
  if (!normalized) return "";
  return /\/api\.php$/i.test(normalized) ? normalized : `${normalized}/api.php`;
}

// Get current backend type
export function getBackendType(): BackendType {
  return (localStorage.getItem(BACKEND_TYPE_KEY) as BackendType) || "google_sheets";
}

// Set backend type
export function setBackendType(type: BackendType) {
  localStorage.setItem(BACKEND_TYPE_KEY, type);
}

// MySQL API URL
export function getMysqlApiUrl(): string {
  return localStorage.getItem(MYSQL_API_URL_KEY) || "";
}

export function setMysqlApiUrl(url: string) {
  localStorage.setItem(MYSQL_API_URL_KEY, normalizeMysqlUrl(url));
}

export function getMysqlApiEndpoint(): string {
  return resolveMysqlApiEndpoint(getMysqlApiUrl());
}

// MySQL API Token
export function getMysqlApiToken(): string {
  return localStorage.getItem(MYSQL_API_TOKEN_KEY) || "";
}

export function setMysqlApiToken(token: string) {
  localStorage.setItem(MYSQL_API_TOKEN_KEY, token);
}

// Check if MySQL is configured
export function isMysqlConfigured(): boolean {
  return !!getMysqlApiUrl() && !!getMysqlApiToken();
}

// MySQL API call helper
export async function mysqlApiCall<T>(action: string, params: Record<string, unknown> = {}): Promise<T> {
  const endpoint = getMysqlApiEndpoint();
  const token = getMysqlApiToken();

  if (!endpoint || !token) {
    throw new Error("MySQL API কনফিগার করা হয়নি। সেটিংস থেকে সেটআপ করুন।");
  }

  try {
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

    if (data.error) {
      throw new Error(data.error);
    }

    return data.result as T;
  } catch (error) {
    if (error instanceof Error) throw error;
    throw new Error("MySQL সার্ভারে সমস্যা হয়েছে। আবার চেষ্টা করুন।");
  }
}

// Test MySQL connection
export async function testMysqlConnection(): Promise<{ success: boolean; server?: string; error?: string }> {
  try {
    const result = await mysqlApiCall<{ server: string }>("ping");
    return { success: true, server: result.server };
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : "সংযোগ ব্যর্থ" };
  }
}

// Data migration: Export all data from MySQL
export async function exportFromMysql(): Promise<Record<string, unknown[]>> {
  return mysqlApiCall<Record<string, unknown[]>>("exportAllData");
}

// Data migration: Import data to MySQL
export async function importToMysql(table: string, rows: unknown[]): Promise<{ success: boolean; imported: number }> {
  return mysqlApiCall<{ success: boolean; imported: number }>("importData", { table, rows });
}

// Sync MySQL → Google Sheets
export async function syncToSheets(sheetsUrl: string): Promise<{ success: boolean; synced: string[]; errors: string[] }> {
  return mysqlApiCall<{ success: boolean; synced: string[]; errors: string[] }>("syncToSheets", { sheetsUrl });
}

// Auto-sync config
export async function setAutoSync(enabled: boolean, sheetsUrl: string): Promise<{ success: boolean }> {
  return mysqlApiCall<{ success: boolean }>("setAutoSync", { enabled, sheetsUrl });
}

export async function getAutoSync(): Promise<{ enabled: boolean; sheetsUrl: string }> {
  return mysqlApiCall<{ enabled: boolean; sheetsUrl: string }>("getAutoSync");
}

// ===== রেজিস্ট্রি সিঙ্ক: MySQL কনফিগ সেন্ট্রাল রেজিস্ট্রিতে সেভ/লোড =====

/** সমিতি কোড দিয়ে রেজিস্ট্রি থেকে MySQL কনফিগ লোড করে localStorage-এ সেট করে */
export async function loadMysqlConfigFromRegistry(samitiCode: string): Promise<boolean> {
  try {
    const { data, error } = await supabase
      .from("samiti_registry")
      .select("backend_type, mysql_api_url, mysql_api_token")
      .eq("code", samitiCode.toUpperCase())
      .maybeSingle();

    if (error || !data) return false;

    // Type assertion for new columns not yet in generated types
    const row = data as Record<string, unknown>;
    const bt = row.backend_type as string;
    const url = row.mysql_api_url as string;
    const token = row.mysql_api_token as string;

    if (bt && bt !== "google_sheets") {
      setBackendType(bt as BackendType);
    }
    if (url) {
      setMysqlApiUrl(url);
    }
    if (token) {
      setMysqlApiToken(token);
    }
    return !!(url && token);
  } catch {
    return false;
  }
}

/** বর্তমান MySQL কনফিগ সেন্ট্রাল রেজিস্ট্রিতে সেভ করে */
export async function saveMysqlConfigToRegistry(samitiCode: string): Promise<boolean> {
  try {
    const bt = getBackendType();
    const url = getMysqlApiUrl();
    const token = getMysqlApiToken();

    const { error } = await supabase
      .from("samiti_registry")
      .update({
        backend_type: bt,
        mysql_api_url: url,
        mysql_api_token: token,
      } as Record<string, unknown>)
      .eq("code", samitiCode.toUpperCase());

    return !error;
  } catch {
    return false;
  }
}
