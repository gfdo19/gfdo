import type { Member } from "./types";

const AUTH_KEY = "samiti_auth";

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

export const isAdmin = (): boolean => {
  const auth = getAuth();
  return auth?.role === "admin";
};

export const isLoggedIn = (): boolean => {
  return !!getAuth();
};
