import { signOut } from "@/app/auth/actions";
import { AppShell } from "@/components/shell";
import { getDict } from "@/lib/i18n-server";
import { getSession } from "@/lib/session";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const [{ company, fullName }, { lang, t }] = await Promise.all([getSession(), getDict()]);
  return (
    <AppShell company={company.name} person={fullName} signOut={signOut} lang={lang} t={t}>
      {children}
    </AppShell>
  );
}
