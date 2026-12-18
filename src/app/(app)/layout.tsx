import { signOut } from "@/app/auth/actions";
import { AppShell } from "@/components/shell";
import { getSession } from "@/lib/session";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { company, fullName } = await getSession();
  return (
    <AppShell company={company.name} person={fullName} signOut={signOut}>
      {children}
    </AppShell>
  );
}
