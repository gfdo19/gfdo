// License Key Generation & Validation System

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

// Create a new license
export function createLicense(samitiCode: string, samitiName: string, type: LicenseType): License {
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

  return license;
}

// Get all licenses
export function getAllLicenses(): License[] {
  try {
    return JSON.parse(localStorage.getItem(LICENSE_STORAGE_KEY) || "[]");
  } catch {
    return [];
  }
}

// Validate a license key
export function validateLicenseKey(key: string): { valid: boolean; license?: License; reason?: string } {
  const licenses = getAllLicenses();
  const license = licenses.find((l) => l.licenseKey === key && l.status === "active");

  if (!license) return { valid: false, reason: "লাইসেন্স পাওয়া যায়নি বা নিষ্ক্রিয়" };

  if (license.type !== "lifetime") {
    const expiry = new Date(license.expiresAt);
    if (expiry < new Date()) {
      // Auto-expire
      license.status = "expired";
      localStorage.setItem(LICENSE_STORAGE_KEY, JSON.stringify(licenses));
      return { valid: false, reason: "লাইসেন্সের মেয়াদ শেষ হয়ে গেছে" };
    }
  }

  return { valid: true, license };
}

// Revoke a license
export function revokeLicense(licenseId: string): boolean {
  const licenses = getAllLicenses();
  const idx = licenses.findIndex((l) => l.id === licenseId);
  if (idx >= 0) {
    licenses[idx].status = "revoked";
    localStorage.setItem(LICENSE_STORAGE_KEY, JSON.stringify(licenses));
    return true;
  }
  return false;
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
