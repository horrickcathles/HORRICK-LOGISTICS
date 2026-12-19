import type { Metadata, Viewport } from "next";
import { redirect } from "next/navigation";
import { getSession, homeFor } from "@/lib/session";

export const metadata: Metadata = { title: "Driver" };
export const viewport: Viewport = { themeColor: "#030712", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default async function DriverLayout({ children }: { children: React.ReactNode }) {
  const s = await getSession();
  if (!s.isDriver) redirect(homeFor(s.role));
  return <div className="min-h-dvh bg-bg">{children}</div>;
}
