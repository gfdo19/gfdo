/**
 * Backend Service Abstraction Layer
 * ===================================
 * Google Sheets ↔ MySQL (Hostinger) দুই ব্যাকএন্ডের মধ্যে সুইচ করার জন্য
 */

export type BackendType = "google_sheets" | "mysql";

const BACKEND_TYPE_KEY = "samiti_backend_type";
const MYSQL_API_URL_KEY = "samiti_mysql_api_url";
const MYSQL_API_TOKEN_KEY = "samiti_mysql_api_token";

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
  localStorage.setItem(MYSQL_API_URL_KEY, url.replace(/\/+$/, ""));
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
  const url = getMysqlApiUrl();
  const token = getMysqlApiToken();

  if (!url || !token) {
    throw new Error("MySQL API কনফিগার করা হয়নি। সেটিংস থেকে সেটআপ করুন।");
  }

  try {
    const response = await fetch(`${url}/api.php`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Api-Token": token,
      },
      body: JSON.stringify({ action, ...params }),
    });

    const data = await response.json();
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
