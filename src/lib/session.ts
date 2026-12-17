import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

export const getSession = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, role, company:companies(id, name, currency, country)")
    .eq("id", user.id)
    .single();

  const company = (Array.isArray(profile?.company) ? profile?.company[0] : profile?.company) as
    | { id: string; name: string; currency: string; country: string }
    | undefined;

  return {
    supabase,
    user,
    fullName: profile?.full_name ?? user.email ?? "",
    company: company ?? { id: "", name: "My Company", currency: "TZS", country: "Tanzania" },
  };
});
