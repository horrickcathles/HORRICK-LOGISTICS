"use server";

import { revalidatePath } from "next/cache";
import { done, text } from "@/lib/form";
import { getSession, requireWrite } from "@/lib/session";
import { ROLES } from "@/lib/types";

const BACK = "/settings";

export async function updateCompany(fd: FormData) {
  const { supabase, company } = await requireWrite("company", BACK);
  const name = text(fd, "name");
  if (!name) done(BACK, { message: "The company needs a name." });
  const { error } = await supabase
    .from("companies")
    .update({ name, phone: text(fd, "phone"), email: text(fd, "email"), address: text(fd, "address"), tin: text(fd, "tin") })
    .eq("id", company.id);
  revalidatePath("/", "layout");
  done(BACK, error, "Company details saved.");
}

export async function updateMyName(fd: FormData) {
  const { supabase, user } = await getSession();
  const { error } = await supabase.from("profiles").update({ full_name: text(fd, "full_name") }).eq("id", user.id);
  revalidatePath("/", "layout");
  done(BACK, error, "Your name was updated.");
}

export async function inviteMember(fd: FormData) {
  const { supabase, user } = await requireWrite("team", BACK);
  const email = text(fd, "email")?.toLowerCase();
  const role = text(fd, "role");
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) done(BACK, { message: "Enter a valid email address." });
  if (!role || role === "owner" || !(ROLES as readonly string[]).includes(role)) done(BACK, { message: "Choose a role." });
  const { error } = await supabase.from("invitations").insert({ email, role, invited_by: user.id });
  revalidatePath(BACK);
  done(
    BACK,
    error?.code === "23505" ? { message: "That email already has an open invitation." } : error,
    `Invitation saved. Ask ${email} to create an account on the sign-in page with this exact email; they'll join your company as ${role}.`,
  );
}

export async function revokeInvite(fd: FormData) {
  const { supabase } = await requireWrite("team", BACK);
  const { error } = await supabase.from("invitations").delete().eq("id", text(fd, "id"));
  revalidatePath(BACK);
  done(BACK, error, "Invitation cancelled.");
}

export async function setMemberRole(fd: FormData) {
  const { supabase } = await requireWrite("team", BACK);
  const { error } = await supabase.from("profiles").update({ role: text(fd, "status") }).eq("id", text(fd, "id"));
  revalidatePath(BACK);
  done(BACK, error, "Role updated.");
}

export async function removeMember(fd: FormData) {
  const { supabase, user } = await requireWrite("team", BACK);
  if (text(fd, "id") === user.id) done(BACK, { message: "You can't remove yourself." });
  const { error } = await supabase.from("profiles").delete().eq("id", text(fd, "id"));
  revalidatePath(BACK);
  done(BACK, error, "Member removed. They can no longer see your company's data.");
}
