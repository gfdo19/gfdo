// License Key Generation & Validation System
// No Supabase dependency — uses MySQL/Sheets API for registry

import { getMysqlApiEndpoint, getMysqlApiToken } from "./backendService";
import { getRegistryUrl } from "./googleSheets";

export type LicenseType = "30days" | "1year" | "lifetime";

export interface License {
  id: string;
  licenseKey: string;
  samitiCode: string;
  samitiName: string;
  type: LicenseType;
  status: "active" | "expired" | "revoked";
  activatedAt: string;
  expiresAt: string;
  createdAt: string;
}

const LICENSE_STORAGE_KEY = "samiti_licenses";
const ACTIVE_LICENSE_KEY = "samiti_active_license";

// Generate a unique license key
export function generateLicenseKey(samitiCode: string): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let random = "";
  for (let i = 0; i < 8; i++) {
    random += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  const timestamp = Date.now().toString(36).toUpperCase().slice(-4);
  return `LIC-${samitiCode.toUpperCase()}-${timestamp}-${random}`;
}

// Calculate expiry date
function getExpiryDate(type: LicenseType): string {
  if (type === "lifetime") return "9999-12-31";
  const now = new Date();
  if (type === "30days") now.setDate(now.getDate() + 30);
  if (type === "1year") now.setFullYear(now.getFullYear() + 1);
  return now.toISOString().split("T")[0];
}

// Helper: call registry API (MySQL)
async function registryApiCall(action: string, params: Record<string, unknown>): Promise<unknown> {
  const mysqlEndpoint = getMysqlApiEndpoint();
  const mysqlToken = getMysqlApiToken();

  if (mysqlEndpoint && mysqlToken) {
    try {
      const res = await fetch(mysqlEndpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Api-Token": mysqlToken },
        body: JSON.stringify({ action, ...params }),
      });
      if (res.ok) {
        const json = await res.json();
        return json.data ?? json.result ?? null;
      }
    } catch { /* fallback below */ }
  }

  // Fallback: mother MySQL API
  const motherUrl = localStorage.getItem("mother_mysql_api_url");
  const motherToken = localStorage.getItem("mother_mysql_api_token");
  if (motherUrl && motherToken) {
    try {
      const endpoint = /\/api\.php$/i.test(motherUrl) ? motherUrl : `${motherUrl}/api.php`;
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Api-Token": motherToken },
        body: JSON.stringify({ action, ...params }),
      });
      if (res.ok) {
        const json = await res.json();
        return json.data ?? json.result ?? null;
      }
    } catch { /* ignore */ }
  }

  return null;
}

// Helper: Mother Sheet-এ লাইসেন্স সিঙ্ক করে (update_config অ্যাকশন ব্যবহার করে)
async function syncLicenseToMotherSheet(code: string, licenseKey: string, licenseType: string, expiresAt: string): Promise<void> {
  try {
    const registryUrl = getRegistryUrl();
    if (!registryUrl) return;
    await fetch(registryUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body: JSON.stringify({
        action: "update_config",
        code: code.toUpperCase(),
        config: {
          license_key: licenseKey,
          license_type: licenseType,
          license_expires_at: expiresAt,
        },
      }),
    });
  } catch {
    console.warn("[License] Mother Sheet sync failed");
  }
}

// Create a new license (saves to localStorage + registry)
export async function createLicense(samitiCode: string, samitiName: string, type: LicenseType): Promise<{ license: License; savedToServer: boolean }> {
  const license: License = {
    id: crypto.randomUUID?.() || Math.random().toString(36).slice(2),
    licenseKey: generateLicenseKey(samitiCode),
    samitiCode: samitiCode.toUpperCase(),
    samitiName,
    type,
    status: "active",
    activatedAt: new Date().toISOString(),
    expiresAt: getExpiryDate(type),
    createdAt: new Date().toISOString(),
  };

  // Save to local storage (mother registry)
  const licenses = getAllLicenses();
  licenses.push(license);
  localStorage.setItem(LICENSE_STORAGE_KEY, JSON.stringify(licenses));

  // Save to central registry via MySQL API
  let savedToServer = false;
  try {
    const result = await registryApiCall("saveLicenseToRegistry", {
      code: license.samitiCode,
      license_key: license.licenseKey,
      license_type: license.type,
      license_expires_at: license.expiresAt,
      samiti_name: license.samitiName,
      activated_at: license.activatedAt,
      status: license.status,
    });
    if (result) savedToServer = true;
  } catch { /* will auto-sync later */ }

  // Mother Sheet-এও সিঙ্ক
  await syncLicenseToMotherSheet(license.samitiCode, license.licenseKey, license.type, license.expiresAt);

  return { license, savedToServer };
}

// Get all licenses
export function getAllLicenses(): License[] {
  try {
    return JSON.parse(localStorage.getItem(LICENSE_STORAGE_KEY) || "[]");
  } catch {
    return [];
  }
}

// Validate a license key — checks localStorage first, then registry API
// samitiCode parameter ensures license belongs to the correct samiti
export async function validateLicenseKey(key: string, samitiCode?: string): Promise<{ valid: boolean; license?: License; reason?: string }> {
  // 1. Check localStorage
  const localResult = validateLicenseKeyLocal(key, samitiCode);
  if (localResult.valid) return localResult;

  // 2. Check via MySQL API (validateLicense action)
  try {
    const result = await registryApiCall("validateLicense", { license_key: key }) as Record<string, unknown> | null;

    if (!result) return { valid: false, reason: "লাইসেন্স পাওয়া যায়নি বা নিষ্ক্রিয়" };

    if (result.valid === false) {
      return { valid: false, reason: String(result.reason || "লাইসেন্স অবৈধ") };
    }

    if (result.valid === true && result.license) {
      const lic = result.license as Record<string, unknown>;
      const license: License = {
        id: String(lic.id || lic.samiti_code || ""),
        licenseKey: key,
        samitiCode: String(lic.samiti_code || ""),
        samitiName: String(lic.samiti_name || ""),
        type: (String(lic.type || "1year")) as LicenseType,
        status: "active",
        activatedAt: String(lic.activated_at || ""),
        expiresAt: String(lic.expires_at || ""),
        createdAt: String(lic.created_at || ""),
      };

      // সমিতি কোড ম্যাচিং চেক
      if (samitiCode && license.samitiCode && license.samitiCode.toUpperCase() !== samitiCode.toUpperCase()) {
        return { valid: false, reason: `এই লাইসেন্সটি "${license.samitiCode}" সমিতির জন্য তৈরি হয়েছে, আপনার সমিতি "${samitiCode}" এর জন্য নয়।` };
      }

      // Cache locally
      const licenses = getAllLicenses();
      if (!licenses.find(l => l.licenseKey === key)) {
        licenses.push(license);
        localStorage.setItem(LICENSE_STORAGE_KEY, JSON.stringify(licenses));
      }

      return { valid: true, license };
    }

    return { valid: false, reason: "লাইসেন্স যাচাই করতে সমস্যা হয়েছে" };
  } catch {
    return { valid: false, reason: "লাইসেন্স যাচাই করতে সমস্যা হয়েছে" };
  }
}

// Local-only validation (sync, for backward compat)
function validateLicenseKeyLocal(key: string, samitiCode?: string): { valid: boolean; license?: License; reason?: string } {
  const licenses = getAllLicenses();
  const license = licenses.find((l) => l.licenseKey === key && l.status === "active");

  if (!license) return { valid: false, reason: "লাইসেন্স পাওয়া যায়নি বা নিষ্ক্রিয়" };

  // সমিতি কোড ম্যাচিং চেক
  if (samitiCode && license.samitiCode && license.samitiCode.toUpperCase() !== samitiCode.toUpperCase()) {
    return { valid: false, reason: `এই লাইসেন্সটি "${license.samitiCode}" সমিতির জন্য তৈরি হয়েছে, আপনার সমিতি "${samitiCode}" এর জন্য নয়।` };
  }

  if (license.type !== "lifetime") {
    const expiry = new Date(license.expiresAt);
    if (expiry < new Date()) {
      license.status = "expired";
      localStorage.setItem(LICENSE_STORAGE_KEY, JSON.stringify(licenses));
      return { valid: false, reason: "লাইসেন্সের মেয়াদ শেষ হয়ে গেছে" };
    }
  }

  return { valid: true, license };
}

// Update a license (change type / renew)
export async function updateLicense(licenseId: string, newType: LicenseType): Promise<{ license: License | null; savedToServer: boolean }> {
  const licenses = getAllLicenses();
  const idx = licenses.findIndex((l) => l.id === licenseId);
  if (idx < 0) return { license: null, savedToServer: false };

  const license = licenses[idx];
  license.type = newType;
  license.expiresAt = getExpiryDate(newType);
  license.status = "active";
  license.activatedAt = new Date().toISOString();
  localStorage.setItem(LICENSE_STORAGE_KEY, JSON.stringify(licenses));

  // Sync to registry (MySQL)
  let savedToServer = false;
  try {
    const result = await registryApiCall("saveLicenseToRegistry", {
      code: license.samitiCode,
      license_key: license.licenseKey,
      license_type: license.type,
      license_expires_at: license.expiresAt,
      samiti_name: license.samitiName,
      activated_at: license.activatedAt,
      status: license.status,
    });
    if (result) savedToServer = true;
  } catch { /* will auto-sync later */ }

  // Mother Sheet sync
  await syncLicenseToMotherSheet(license.samitiCode, license.licenseKey, license.type, license.expiresAt);

  return { license, savedToServer };
}

// Revoke a license
export async function revokeLicense(licenseId: string): Promise<boolean> {
  const licenses = getAllLicenses();
  const idx = licenses.findIndex((l) => l.id === licenseId);
  if (idx >= 0) {
    const license = licenses[idx];
    license.status = "revoked";
    localStorage.setItem(LICENSE_STORAGE_KEY, JSON.stringify(licenses));

    // Clear from registry (MySQL) — also revokes in licenses table
    await registryApiCall("saveLicenseToRegistry", {
      code: license.samitiCode,
      license_key: "",
      license_type: "",
      license_expires_at: "",
      status: "revoked",
    }).catch(() => {});

    // Mother Sheet থেকেও ক্লিয়ার
    await syncLicenseToMotherSheet(license.samitiCode, "", "", "");

    return true;
  }
  return false;
}

// Load license from registry on login
export async function loadLicenseFromRegistry(samitiCode: string): Promise<string | null> {
  try {
    const code = samitiCode.trim().toUpperCase();
    const row = await registryApiCall("loadLicenseFromRegistry", { code }) as Record<string, unknown> | null;

    if (!row) return null;
    return processRegistryLicense(row);
  } catch {
    return null;
  }
}

function processRegistryLicense(row: Record<string, unknown>): string | null {
  const key = String(row.license_key || "");
  const type = String(row.license_type || "") as LicenseType;
  const expiresAt = String(row.license_expires_at || "");
  const samitiCode = String(row.code || "");
  const samitiName = String(row.name || "");

  if (!key) return null;

  // Check expiry
  if (type !== "lifetime" && expiresAt && expiresAt !== "9999-12-31") {
    if (new Date(expiresAt) < new Date()) return null;
  }

  // Save to localStorage — both active key AND full license object
  setActiveLicense(key);

  // Ensure license is in the samiti_licenses array so validation works on this device
  const licenses = getAllLicenses();
  if (!licenses.find(l => l.licenseKey === key)) {
    licenses.push({
      id: samitiCode || crypto.randomUUID?.() || Math.random().toString(36).slice(2),
      licenseKey: key,
      samitiCode: samitiCode,
      samitiName: samitiName,
      type: type || "1year",
      status: "active",
      activatedAt: "",
      expiresAt,
      createdAt: "",
    });
    localStorage.setItem(LICENSE_STORAGE_KEY, JSON.stringify(licenses));
  }

  return key;
}

// Save active license for current samiti
export function setActiveLicense(licenseKey: string) {
  localStorage.setItem(ACTIVE_LICENSE_KEY, licenseKey);
}

// Get active license
export function getActiveLicense(): string | null {
  return localStorage.getItem(ACTIVE_LICENSE_KEY);
}

// Get license type label in Bengali
export function getLicenseTypeLabel(type: LicenseType): string {
  switch (type) {
    case "30days": return "৩০ দিন";
    case "1year": return "১ বছর";
    case "lifetime": return "আজীবন";
  }
}

/**
 * সার্ভারে সেভ না হওয়া লাইসেন্সগুলো অটো-সিঙ্ক করে।
 * Mother Panel লোড হলে কল হবে।
 */
export async function syncAllLicensesToServer(): Promise<{ synced: number; failed: number }> {
  const licenses = getAllLicenses();
  let synced = 0;
  let failed = 0;

  for (const license of licenses) {
    if (!license.samitiCode || !license.licenseKey) continue;
    try {
      const result = await registryApiCall("saveLicenseToRegistry", {
        code: license.samitiCode,
        license_key: license.licenseKey,
        license_type: license.type,
        license_expires_at: license.expiresAt,
        samiti_name: license.samitiName,
        activated_at: license.activatedAt || "",
        status: license.status,
      });
      if (result) synced++;
      else failed++;
    } catch {
      failed++;
    }
  }

  return { synced, failed };
}
