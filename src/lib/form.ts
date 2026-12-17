import { redirect } from "next/navigation";

export function text(fd: FormData, key: string): string | null {
  const v = String(fd.get(key) ?? "").trim();
  return v === "" ? null : v;
}

export function num(fd: FormData, key: string): number | null {
  const v = text(fd, key);
  if (v === null) return null;
  const n = Number(v.replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
}

export function done(path: string, error?: { message: string } | null, message?: string): never {
  if (error) redirect(`${path}?error=${encodeURIComponent(error.message)}`);
  redirect(message ? `${path}?message=${encodeURIComponent(message)}` : path);
}
