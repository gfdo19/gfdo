import type { Member } from "./types";

/**
 * Standard member sorting: Admins first → Active → Inactive → Leave,
 * within each group sorted by memberId (numeric ascending).
 */
const STATUS_ORDER: Record<string, number> = { active: 1, inactive: 2, leave: 3 };
const ROLE_ORDER: Record<string, number> = { administrator: 0, admin: 0, member: 1 };

export function sortMembers<T extends Pick<Member, "role" | "memberId"> & { memberStatus?: string }>(list: T[]): T[] {
  return [...list].sort((a, b) => {
    const roleA = ROLE_ORDER[a.role] ?? 1;
    const roleB = ROLE_ORDER[b.role] ?? 1;
    if (roleA !== roleB) return roleA - roleB;

    const statusA = STATUS_ORDER[(a as any).memberStatus || "active"] ?? 1;
    const statusB = STATUS_ORDER[(b as any).memberStatus || "active"] ?? 1;
    if (statusA !== statusB) return statusA - statusB;

    const idA = parseInt(a.memberId || "9999", 10);
    const idB = parseInt(b.memberId || "9999", 10);
    return idA - idB;
  });
}
