/**
 * Unified Registry Lookup
 * =======================
 * নতুন ডিভাইসে লগইনের সময় সমিতি কোড দিয়ে সব কনফিগ অটো-লোড করে:
 * 1. Supabase samiti_registry (সবচেয়ে নির্ভরযোগ্য)
 * 2. Mother Sheet (Google Apps Script) ফলব্যাক
 * 
 * একবার পাওয়া গেলে সব কিছু localStorage-এ সেভ করে দেয়।
 */

import { supabase } from "@/integrations/supabase/client";
import { getRegistryUrl } from "@/lib/googleSheets";
import {
  setBackendType,
  setMysqlApiUrl,
  setMysqlApiToken,
  type BackendType,
} from "@/lib/backendService";

export interface RegistryConfig {
  script_url: string;
  name: string;
  backend_type: string;
  mysql_api_url: string;
  mysql_api_token: string;
  dual_sync: boolean;
  file_storage: string;
  license_key: string;
  license_type: string;
  license_expires_at: string;
}

/**
 * সমিতি কোড দিয়ে সব কনফিগ একসাথে লোড করে।
 * Supabase → Mother Sheet → null
 */
export async function lookupFullConfig(samitiCode: string): Promise<RegistryConfig | null> {
  const code = samitiCode.trim().toUpperCase();

  // ===== 1. Supabase =====
  try {
    const { data, error } = await supabase
      .from("samiti_registry")
      .select("*")
      .eq("code", code)
      .maybeSingle();

    if (!error && data) {
      return {
        script_url: data.script_url || "",
        name: data.name || "",
        backend_type: data.backend_type || "",
        mysql_api_url: data.mysql_api_url || "",
        mysql_api_token: data.mysql_api_token || "",
        dual_sync: data.dual_sync === true,
        file_storage: data.file_storage || "google_drive",
        license_key: data.license_key || "",
        license_type: data.license_type || "",
        license_expires_at: data.license_expires_at || "",
      };
    }
  } catch {
    console.warn("[RegistryLookup] Supabase lookup failed, trying Mother Sheet...");
  }

  // ===== 2. Mother Sheet (Google Apps Script) =====
  try {
    const registryUrl = getRegistryUrl();
    if (registryUrl) {
      const res = await fetch(registryUrl, {
        method: "POST",
        headers: { "Content-Type": "text/plain" },
        body: JSON.stringify({ action: "lookup", code }),
      });
      if (res.ok) {
        const json = await res.json();
        const r = json.result;
        if (r && !json.error) {
          return {
            script_url: String(r.script_url || ""),
            name: String(r.name || ""),
            backend_type: String(r.backend_type || ""),
            mysql_api_url: String(r.mysql_api_url || ""),
            mysql_api_token: String(r.mysql_api_token || ""),
            dual_sync: r.dual_sync === true || r.dual_sync === "true",
            file_storage: String(r.file_storage || "google_drive"),
            license_key: String(r.license_key || ""),
            license_type: String(r.license_type || ""),
            license_expires_at: String(r.license_expires_at || ""),
          };
        }
      }
    }
  } catch {
    console.warn("[RegistryLookup] Mother Sheet lookup failed");
  }

  return null;
}

/**
 * লুকআপ থেকে প্রাপ্ত কনফিগ localStorage-এ সেভ করে।
 */
export function applyRegistryConfig(config: RegistryConfig, samitiCode: string) {
  // Script URL
  if (config.script_url) {
    localStorage.setItem("SCRIPT_URL", config.script_url);
  }

  // Samiti name/logo
  if (config.name) {
    localStorage.setItem("samiti_name", config.name);
  }

  // MySQL config
  if (config.mysql_api_url) setMysqlApiUrl(config.mysql_api_url);
  if (config.mysql_api_token) setMysqlApiToken(config.mysql_api_token);

  // Backend type
  const bt = config.backend_type;
  if (bt === "mysql" || bt === "google_sheets") {
    setBackendType(bt as BackendType);
  } else if (config.mysql_api_url && config.mysql_api_token) {
    setBackendType("mysql");
  }

  // Dual sync & file storage
  localStorage.setItem("samiti_dual_sync", config.dual_sync ? "true" : "false");
  localStorage.setItem("samiti_file_storage", config.file_storage || "google_drive");

  // License
  if (config.license_key) {
    localStorage.setItem("samiti_active_license", config.license_key);

    // Also store in samiti_licenses array for local validation
    try {
      const licenses = JSON.parse(localStorage.getItem("samiti_licenses") || "[]");
      if (!licenses.find((l: { licenseKey: string }) => l.licenseKey === config.license_key)) {
        licenses.push({
          id: samitiCode,
          licenseKey: config.license_key,
          samitiCode: samitiCode.toUpperCase(),
          samitiName: config.name || "",
          type: config.license_type || "1year",
          status: "active",
          activatedAt: "",
          expiresAt: config.license_expires_at || "",
          createdAt: "",
        });
        localStorage.setItem("samiti_licenses", JSON.stringify(licenses));
      }
    } catch { /* ignore */ }
  }
}
