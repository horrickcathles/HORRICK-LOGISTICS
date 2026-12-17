"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

function back(mode: string, error: string): never {
  redirect(`/login?mode=${mode}&error=${encodeURIComponent(error)}`);
}

export async function signIn(formData: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: String(formData.get("email") ?? "").trim(),
    password: String(formData.get("password") ?? ""),
  });
  if (error) back("signin", error.message);
  redirect("/dashboard");
}

export async function signUp(formData: FormData) {
  const supabase = await createClient();
  const password = String(formData.get("password") ?? "");
  if (password.length < 8) back("signup", "Use a password of at least 8 characters.");

  const { data, error } = await supabase.auth.signUp({
    email: String(formData.get("email") ?? "").trim(),
    password,
    options: {
      data: {
        full_name: String(formData.get("full_name") ?? "").trim(),
        company_name: String(formData.get("company_name") ?? "").trim(),
      },
    },
  });
  if (error) back("signup", error.message);

  if (!data.session) {
    redirect(`/login?mode=signin&message=${encodeURIComponent("Check your email and click the link to confirm your account, then sign in.")}`);
  }
  redirect("/dashboard");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
