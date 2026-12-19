import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState, PageHeader, buttonStyles } from "@/components/ui";
import { MIGRATION_NOTE } from "@/lib/db-errors";
import { relativeTime, shortDate } from "@/lib/format";
import { loadNotifications } from "@/lib/queries/notifications";
import { getSession } from "@/lib/session";
import { markAlertsRead } from "./actions";

export const metadata: Metadata = { title: "Alerts" };

const DOT = { info: "bg-accent", warning: "bg-warn", critical: "bg-neg" } as const;

export default async function NotificationsPage() {
  const { supabase, user } = await getSession();
  const alerts = await loadNotifications(supabase, user.id, 150);
  const unread = alerts.items.filter((a) => !a.read).map((a) => a.id);

  const byDay = new Map<string, typeof alerts.items>();
  for (const a of alerts.items) {
    const day = a.created_at.slice(0, 10);
    byDay.set(day, [...(byDay.get(day) ?? []), a]);
  }

  return (
    <>
      <PageHeader title="Alerts" description="What drivers report from the road, costs waiting for approval, and trip updates. You see the alerts meant for your role.">
        {unread.length > 0 && (
          <form
            action={async () => {
              "use server";
              await markAlertsRead(unread);
            }}
          >
            <button className={buttonStyles.secondary}>Mark all as read</button>
          </form>
        )}
      </PageHeader>

      {!alerts.ready ? (
        <div className="rounded-lg border border-warn/25 bg-warn-soft px-4 py-3 text-sm text-warn">{MIGRATION_NOTE}</div>
      ) : alerts.items.length === 0 ? (
        <EmptyState title="No alerts yet">When drivers start, deliver, report a problem or send a cost from the driver app, it shows up here and on the bell.</EmptyState>
      ) : (
        <div className="space-y-6">
          {[...byDay].map(([day, items]) => (
            <section key={day}>
              <h2 className="mb-2 text-xs font-semibold tracking-wide text-muted uppercase">{shortDate(day)}</h2>
              <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface shadow-card">
                {items.map((a) => (
                  <li key={a.id} className={`flex items-start gap-3 px-4 py-3 ${a.read ? "" : "bg-accent-soft/30"}`}>
                    <span className={`mt-1.5 size-2 shrink-0 rounded-full ${DOT[a.severity]}`} aria-hidden />
                    <div className="min-w-0 flex-1 text-sm">
                      <p className="font-medium text-fg">{a.title}</p>
                      {a.body && <p className="text-muted">{a.body}</p>}
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <span className="text-xs text-muted">{relativeTime(a.created_at)}</span>
                      {a.link && (
                        <Link href={a.link} className="text-xs font-medium text-accent-fg">
                          Open
                        </Link>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
