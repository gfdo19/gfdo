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
  // Subdomain detection disabled — samiti code entry is used instead.
  // Re-enable this function when subdomain-based access is needed.
  return null;
}

/**
 * Check if current URL is on a samiti subdomain
 */
export function isSubdomainAccess(): boolean {
  return detectSubdomainCode() !== null;
}
