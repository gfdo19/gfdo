/**
 * Backend Service Abstraction Layer
 * ===================================
 * Google Sheets ↔ MySQL (Hostinger) দুই ব্যাকএন্ডের মধ্যে সুইচ করার জন্য
 */

import { getRegistryUrl } from "@/lib/googleSheets";

export type BackendType = "google_sheets" | "mysql";
export type FileStorageType = "google_drive" | "server";

const BACKEND_TYPE_KEY = "samiti_backend_type";
const MYSQL_API_URL_KEY = "samiti_mysql_api_url";
const MYSQL_API_TOKEN_KEY = "samiti_mysql_api_token";
const FILE_STORAGE_KEY = "samiti_file_storage";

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

// File Storage preference
export function getFileStorage(): FileStorageType {
  return (localStorage.getItem(FILE_STORAGE_KEY) as FileStorageType) || "google_drive";
}

export function setFileStorage(type: FileStorageType) {
  localStorage.setItem(FILE_STORAGE_KEY, type);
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

// ===== রেজিস্ট্রি সিঙ্ক: MySQL/Sheets API থেকে কনফিগ লোড/সেভ =====

/** সমিতি কোড দিয়ে রেজিস্ট্রি থেকে MySQL কনফিগ লোড করে localStorage-এ সেট করে */
export async function loadMysqlConfigFromRegistry(samitiCode: string): Promise<boolean> {
  try {
    const code = normalizeSamitiCode(samitiCode);
    
    // Try MySQL API first if configured, otherwise try Sheets registry
    let row: Record<string, unknown> | null = null;
    
    const mysqlEndpoint = getMysqlApiEndpoint();
    const mysqlToken = getMysqlApiToken();
    
    if (mysqlEndpoint && mysqlToken) {
      try {
        const res = await fetch(mysqlEndpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Api-Token": mysqlToken },
          body: JSON.stringify({ action: "getRegistryConfig", code }),
        });
        if (res.ok) {
          const json = await res.json();
          row = json.data ?? json.result ?? null;
        }
      } catch { /* fallback below */ }
    }
    
    // Fallback: try mother MySQL API (from registry URL localStorage)
    if (!row) {
      const motherMysqlUrl = localStorage.getItem("mother_mysql_api_url");
      const motherMysqlToken = localStorage.getItem("mother_mysql_api_token");
      if (motherMysqlUrl && motherMysqlToken) {
        try {
          const endpoint = /\/api\.php$/i.test(motherMysqlUrl) ? motherMysqlUrl : `${motherMysqlUrl}/api.php`;
          const res = await fetch(endpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json", "X-Api-Token": motherMysqlToken },
            body: JSON.stringify({ action: "getRegistryConfig", code }),
          });
          if (res.ok) {
            const json = await res.json();
            row = json.data ?? json.result ?? null;
          }
        } catch { /* ignore */ }
      }
    }

    // Fallback: try Mother Sheet (Registry Apps Script)
    if (!row) {
      try {
        const registryUrl = getRegistryUrl();
        if (registryUrl) {
          const res = await fetch(registryUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "lookup", code }),
          });
          if (res.ok) {
            const json = await res.json();
            const result = json.result;
            if (result && !json.error) {
              row = result as Record<string, unknown>;
            }
          }
        }
      } catch { /* ignore */ }
    }

    if (!row) return false;

    const bt = String(row.backend_type || "");
    const url = String(row.mysql_api_url || "");
    const token = String(row.mysql_api_token || "");
    const dualSync = row.dual_sync === true || row.dual_sync === 1;
    const fileStorage = String(row.file_storage || "google_drive");

    if (url) setMysqlApiUrl(url);
    if (token) setMysqlApiToken(token);

    // Dual sync ও file storage লোড
    localStorage.setItem("samiti_dual_sync", dualSync ? "true" : "false");
    localStorage.setItem("samiti_file_storage", fileStorage);

    const hasMysqlConfig = !!(url && token);

    if (bt === "mysql" || bt === "google_sheets") {
      setBackendType(bt as BackendType);
    } else if (hasMysqlConfig) {
      setBackendType("mysql");
    }

    return hasMysqlConfig;
  } catch {
    return false;
  }
}

/** বর্তমান MySQL কনফিগ সেন্ট্রাল রেজিস্ট্রিতে সেভ করে */
export async function saveMysqlConfigToRegistry(samitiCode: string): Promise<{ mysql: boolean; sheet: boolean }> {
  try {
    const code = normalizeSamitiCode(samitiCode);
    const config = {
      backend_type: getBackendType(),
      mysql_api_url: getMysqlApiUrl(),
      mysql_api_token: getMysqlApiToken(),
      dual_sync: localStorage.getItem("samiti_dual_sync") === "true",
      file_storage: localStorage.getItem("samiti_file_storage") || "google_drive",
    };

    console.log("[SaveRegistry] Saving config for", code, "dual_sync=", config.dual_sync, "config=", JSON.stringify(config));

    let savedToMysql = false;

    // Try MySQL API
    const mysqlEndpoint = getMysqlApiEndpoint();
    const mysqlToken = getMysqlApiToken();

    if (mysqlEndpoint && mysqlToken) {
      try {
        const res = await fetch(mysqlEndpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Api-Token": mysqlToken },
          body: JSON.stringify({ action: "saveRegistryConfig", code, config }),
        });
        if (res.ok) {
          const json = await res.json();
          console.log("[SaveRegistry] MySQL response:", JSON.stringify(json));
          const result = json.data ?? json.result;
          if (result?.success) savedToMysql = true;
        } else {
          console.warn("[SaveRegistry] MySQL HTTP error:", res.status);
        }
      } catch (e) {
        console.warn("[SaveRegistry] MySQL fetch error:", e);
      }
    }

    // Fallback: mother MySQL API
    if (!savedToMysql) {
      const motherMysqlUrl = localStorage.getItem("mother_mysql_api_url");
      const motherMysqlToken = localStorage.getItem("mother_mysql_api_token");
      if (motherMysqlUrl && motherMysqlToken) {
        try {
          const endpoint = /\/api\.php$/i.test(motherMysqlUrl) ? motherMysqlUrl : `${motherMysqlUrl}/api.php`;
          const res = await fetch(endpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json", "X-Api-Token": motherMysqlToken },
            body: JSON.stringify({ action: "saveRegistryConfig", code, config }),
          });
          if (res.ok) {
            const json = await res.json();
            console.log("[SaveRegistry] Mother MySQL response:", JSON.stringify(json));
            const result = json.data ?? json.result;
            if (result?.success) savedToMysql = true;
          } else {
            console.warn("[SaveRegistry] Mother MySQL HTTP error:", res.status);
          }
        } catch (e) {
          console.warn("[SaveRegistry] Mother MySQL error:", e);
        }
      }
    }

    // ===== মাদার শীট (Registry Apps Script)-এও সিঙ্ক =====
    let savedToSheet = false;
    try {
      const registryUrl = getRegistryUrl();
      console.log("[SaveRegistry] Registry URL:", registryUrl);
      if (registryUrl) {
        const payload = JSON.stringify({ action: "update_config", code, config });
        console.log("[SaveRegistry] Sending to Mother Sheet:", payload);
        const sheetRes = await fetch(registryUrl, {
          method: "POST",
          headers: { "Content-Type": "text/plain" },
          body: payload,
        });
        console.log("[SaveRegistry] Mother Sheet HTTP status:", sheetRes.status, "ok:", sheetRes.ok);
        if (sheetRes.ok) {
          try {
            const sheetJson = await sheetRes.json();
            console.log("[SaveRegistry] Mother Sheet response:", JSON.stringify(sheetJson));
            if (sheetJson.result?.success || !sheetJson.error) savedToSheet = true;
          } catch {
            // Response might not be JSON (redirect page)
            console.warn("[SaveRegistry] Mother Sheet response not JSON");
            savedToSheet = true; // assume ok if HTTP 200
          }
        }
      } else {
        console.warn("[SaveRegistry] No registry URL configured!");
      }
    } catch (e) {
      console.warn("[SaveRegistry] Mother Sheet sync error:", e);
    }

    console.log("[SaveRegistry] Result: mysql=", savedToMysql, "sheet=", savedToSheet);
    return { mysql: savedToMysql, sheet: savedToSheet };
  } catch (e) {
    console.error("[SaveRegistry] Fatal error:", e);
    return { mysql: false, sheet: false };
  }
}
