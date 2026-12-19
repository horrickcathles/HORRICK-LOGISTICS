import { redirect } from "next/navigation";
import { signOut } from "@/app/auth/actions";
import { AppShell } from "@/components/shell";
import { getDict } from "@/lib/i18n-server";
import { loadNotifications } from "@/lib/queries/notifications";
import { getSession } from "@/lib/session";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  // Drivers have their own simple app and never see the company's books.
  if (session.isDriver) redirect("/driver");
  const [{ lang, t }, alerts] = await Promise.all([getDict(), loadNotifications(session.supabase, session.user.id)]);
  return (
    <AppShell company={session.company.name} person={session.fullName} role={session.role} signOut={signOut} lang={lang} t={t} alerts={alerts}>
      {children}
    </AppShell>
  );
}
