import { LogOut } from "lucide-react";
import { signOut } from "@/app/auth/actions";
import { Nav } from "@/components/nav";
import { RoadMark } from "@/components/road-mark";
import { getSession } from "@/lib/session";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { company, fullName } = await getSession();

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[248px_1fr]">
      <aside className="sticky top-0 z-10 flex flex-col gap-4 bg-ink px-4 py-4 text-white lg:h-screen lg:gap-8 lg:py-6">
        <div className="flex items-center justify-between lg:block">
          <RoadMark />
          <form action={signOut} className="lg:hidden">
            <button className="rounded p-2 text-white/70 hover:text-white" aria-label="Sign out">
              <LogOut size={18} />
            </button>
          </form>
        </div>
        <Nav />
        <div className="mt-auto hidden border-t border-white/10 pt-4 lg:block">
          <p className="truncate text-sm font-semibold">{company.name}</p>
          <p className="truncate text-xs text-white/55">{fullName}</p>
          <form action={signOut}>
            <button className="mt-3 flex items-center gap-2 text-xs text-white/60 hover:text-white">
              <LogOut size={14} /> Sign out
            </button>
          </form>
        </div>
      </aside>
      <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-8 lg:py-10">{children}</main>
    </div>
  );
}
