import { redirect } from "next/navigation";
import { cache } from "react";
import { canWrite, type Area } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import type { Role } from "@/lib/types";

export const getSession = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, role, company:companies(id, name, currency, country, time_zone)")
    .eq("id", user.id)
    .single();

  const company = (Array.isArray(profile?.company) ? profile?.company[0] : profile?.company) as
    | { id: string; name: string; currency: string; country: string; time_zone: string | null }
    | undefined;

  const role = (profile?.role ?? null) as Role | null;

  return {
    supabase,
    user,
    role,
    can: (area: Area) => canWrite(role, area),
    isDriver: role === "driver",
    fullName: profile?.full_name ?? user.email ?? "",
    company: company ?? { id: "", name: "My Company", currency: "TZS", country: "Tanzania", time_zone: "Africa/Dar_es_Salaam" },
  };
});

/** Server-side guard for actions: stops early with a clear message if the role can't do this. */
export async function requireWrite(area: Area, back: string) {
  const s = await getSession();
  if (!s.can(area)) redirect(`${back}?error=${encodeURIComponent("Your role doesn't allow this change. Ask an owner or admin.")}`);
  return s;
}

/** Where each role lands after signing in: drivers get their app, dispatchers the dispatch board. */
export function homeFor(role: Role | null): string {
  if (role === "driver") return "/driver";
  if (role === "operations") return "/dispatch";
  return "/dashboard";
}
