import type { Role } from "./types";

/**
 * What each role may change. Mirrors the database's Row Level Security rules
 * (migration 002), which are the real enforcement: these checks give clear
 * messages and hide buttons people can't use.
 */
export type Area = "fleet" | "trips" | "maintenance" | "expenses" | "customers" | "invoices" | "team" | "company";

const WRITE: Record<Area, Role[]> = {
  fleet: ["operations"],
  trips: ["operations"],
  maintenance: ["operations"],
  expenses: ["operations", "finance"],
  customers: ["operations", "finance"],
  invoices: ["finance"],
  team: [],
  company: [],
};

export function canWrite(role: Role | null | undefined, area: Area): boolean {
  if (!role) return false;
  if (role === "owner" || role === "admin" || role === "manager") return true;
  return WRITE[area].includes(role);
}
