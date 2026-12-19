import { redirect } from "next/navigation";
import { Landing } from "@/components/landing";
import { getSession, homeFor } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";

export default async function Home() {
  // Visitors who aren't signed in see the public landing page.
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return <Landing />;

  const { role } = await getSession();
  redirect(homeFor(role));
}
