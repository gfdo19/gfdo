// Subdomain detection utility for multi-tenant samiti system
// Detects samiti code from subdomain (e.g., dhaka.goecomtech.com → DHAKA)

const MAIN_DOMAINS = [
  "goecomtech.com",
  "localhost",
  "lovable.app",
  "vercel.app",
];

/**
 * Extract samiti code from current URL subdomain.
 * Returns null if on main domain or no subdomain detected.
 * 
 * Examples:
 *   dhaka.goecomtech.com → "DHAKA"
 *   grameen.goecomtech.com → "GRAMEEN"
 *   goecomtech.com → null
 *   localhost:5173 → null
 *   id-preview--xxx.lovable.app → null
 */
export function detectSubdomainCode(): string | null {
  try {
    const hostname = window.location.hostname;

    // Skip localhost
    if (hostname === "localhost" || hostname === "127.0.0.1") return null;

    // Find which main domain this belongs to
    for (const mainDomain of MAIN_DOMAINS) {
      if (hostname.endsWith(mainDomain)) {
        const prefix = hostname.slice(0, -(mainDomain.length + 1)); // remove ".domain.com"
        
        if (!prefix || prefix.includes("--") || prefix === "www") return null;
        
        // Could be multi-level like "app.dhaka" - take first part
        const code = prefix.split(".")[0].toUpperCase();
        
        // Validate: only alphanumeric and hyphens, at least 2 chars
        if (code.length >= 2 && /^[A-Z0-9-]+$/.test(code)) {
          return code;
        }
        return null;
      }
    }

    // Unknown domain - check if there's a subdomain
    const parts = hostname.split(".");
    if (parts.length >= 3) {
      const code = parts[0].toUpperCase();
      if (code !== "WWW" && code.length >= 2 && /^[A-Z0-9-]+$/.test(code)) {
        return code;
      }
    }

    return null;
  } catch {
    return null;
  }
}

/**
 * Check if current URL is on a samiti subdomain
 */
export function isSubdomainAccess(): boolean {
  return detectSubdomainCode() !== null;
}
