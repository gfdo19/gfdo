import type { Member, UserRole } from "./types";

const AUTH_KEY = "samiti_auth";

const DEFAULT_MEMBER_FIELDS: Omit<Member, "id" | "name" | "phone" | "username" | "password" | "role" | "group" | "active"> = {
  memberId: "",
  email: "",
  photo: "",
  nidCard: "",
  dateOfBirth: "",
  assignedAdmin: "",
  nominee: { name: "", phone: "", nidCard: "", relationship: "" },
  avatar: "",
  joinDate: "",
  agreementPaper: "",
  shares: 1,
};

export const createDefaultMember = (overrides: Partial<Member> & { id: string; name: string; username: string; role: UserRole }): Member => ({
  ...DEFAULT_MEMBER_FIELDS,
  phone: "",
  password: "",
  group: "",
  active: true,
  ...overrides,
});

export const saveAuth = (member: Member) => {
  localStorage.setItem(AUTH_KEY, JSON.stringify(member));
};

export const getAuth = (): Member | null => {
  const data = localStorage.getItem(AUTH_KEY);
  if (!data) return null;
  try {
    return JSON.parse(data) as Member;
  } catch {
    return null;
  }
};

export const clearAuth = () => {
  localStorage.removeItem(AUTH_KEY);
};

export const isAdministrator = (): boolean => {
  const auth = getAuth();
  return auth?.role === "administrator";
};

export const isAdmin = (): boolean => {
  const auth = getAuth();
  return auth?.role === "admin" || auth?.role === "administrator";
};

export const isLoggedIn = (): boolean => {
  return !!getAuth();
};
