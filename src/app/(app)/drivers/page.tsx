import { ConfirmButton } from "@/components/confirm-button";
import { ShareLink } from "@/components/share-link";
import { StatusSelect } from "@/components/status-select";
import { AddPanel, Badge, EmptyState, FilterTabs, StatusPill, Field, FormGrid, Input, Notice, PageHeader, Select, SubmitButton, Table, Td } from "@/components/ui";
import { shortDate } from "@/lib/format";
import { hasPhase3 } from "@/lib/phase";
import { getSession } from "@/lib/session";
import { appOrigin } from "@/lib/url";
import { DRIVER_STATUSES, type Driver } from "@/lib/types";
import { addDriver, inviteDriver, setDriverArchived, setDriverEmail, setDriverStatus } from "./actions";

function licenceState(expiry: string | null) {
  if (!expiry) return null;
  const days = Math.ceil((new Date(expiry + "T00:00:00").getTime() - Date.now()) / 86_400_000);
  if (days < 0) return { text: "Expired", className: "text-neg font-semibold" };
  if (days <= 30) return { text: `Expires in ${days} days`, className: "text-warn font-semibold" };
  return null;
}

export default async function DriversPage({ searchParams }: { searchParams: Promise<{ error?: string; message?: string; add?: string; archived?: string; invited?: string }> }) {
  const { error, message, add, archived, invited } = await searchParams;
  const { supabase, can, company } = await getSession();
  const showArchived = archived === "1";
  const editable = can("fleet");
  const canInvite = can("team");
  const [phase3, origin, { data: invites }] = await Promise.all([
    hasPhase3(supabase),
    appOrigin(),
    supabase.from("invitations").select("email").eq("role", "driver").is("accepted_at", null),
  ]);
  const invitedEmails = new Set((invites ?? []).map((i) => (i.email as string).toLowerCase()));

  const [{ data: drivers }, { data: trips }] = await Promise.all([
    showArchived
      ? supabase.from("drivers").select("*").not("archived_at", "is", null).order("full_name")
      : supabase.from("drivers").select("*").is("archived_at", null).order("full_name"),
    supabase.from("trips").select("driver_id, status"),
  ]);

  const tripCount = new Map<string, number>();
  const onTrip = new Set<string>();
  for (const t of trips ?? []) {
    if (!t.driver_id || t.status === "cancelled") continue;
    tripCount.set(t.driver_id, (tripCount.get(t.driver_id) ?? 0) + 1);
    if (t.status === "in_transit" || t.status === "delayed") onTrip.add(t.driver_id);
  }

  const list = (drivers ?? []) as Driver[];
  const justInvited = invited ? list.find((d) => d.id === invited) : undefined;
  const inviteText = (d: Driver) =>
    `Hi ${d.full_name.split(" ")[0]}, ${company.name} uses Horrick Logistics for trips. Open the link, tap "Create an account" and use this email: ${d.email}. You'll see your trips and can send fuel, problems and delivery updates from your phone, even by voice.`;

  return (
    <>
      <PageHeader title="Drivers & Staff" description={<>Who drives for you, how to reach them, and when their licences run out. <a href="/drivers/performance" className="font-medium text-accent-fg hover:underline">See performance</a></>}>
        <FilterTabs
          label="Show"
          items={[
            { href: "/drivers", label: "Active", active: !showArchived },
            { href: "/drivers?archived=1", label: "Archived", active: showArchived },
          ]}
        />
      </PageHeader>
      <Notice error={error} message={message} />
      {justInvited && (
        <div className="rise mb-5 rounded-xl border border-pos/25 bg-pos-soft px-4 py-4 text-sm">
          <p className="font-semibold text-fg">Invitation ready for {justInvited.full_name}</p>
          <p className="mt-1 text-fg-2">Send them this message. When they create an account with {justInvited.email}, their trips appear in the driver app automatically.</p>
          <p className="mt-3 rounded-lg bg-surface px-3 py-2.5 text-fg-2">{inviteText(justInvited)}</p>
          <div className="mt-3">
            <ShareLink url={`${origin}/login?mode=signup`} phone={justInvited.phone} message={inviteText(justInvited)} />
          </div>
        </div>
      )}

      {editable && !showArchived && <AddPanel title="Add a driver" open={list.length === 0 || add === "1"}>
        <form action={addDriver}>
          <FormGrid>
            <Field label="Full name">
              <Input name="full_name" required />
            </Field>
            <Field label="Phone">
              <Input name="phone" type="tel" placeholder="+255 7xx xxx xxx" />
            </Field>
            <Field label="Email">
              <Input name="email" type="email" />
            </Field>
            <Field label="Licence number">
              <Input name="license_number" />
            </Field>
            <Field label="Licence expiry">
              <Input name="license_expiry" type="date" />
            </Field>
            <Field label="Status">
              <Select name="status" options={DRIVER_STATUSES} />
            </Field>
          </FormGrid>
          <SubmitButton>Add driver</SubmitButton>
        </form>
      </AddPanel>}

      {list.length === 0 ? (
        <EmptyState title={showArchived ? "No archived drivers" : "No drivers yet"}>{showArchived ? "Drivers you archive appear here." : "Add a driver above, then assign them to trips."}</EmptyState>
      ) : (
        <Table head={["Name", "Phone", "Licence", "Licence expiry", "Trips", ...(phase3 ? ["Driver app"] : []), "Status", ""]}>
          {list.map((d) => {
            const lic = licenceState(d.license_expiry);
            return (
              <tr key={d.id}>
                <Td className="font-semibold">
                  {d.full_name}
                  {onTrip.has(d.id) && (
                    <span className="ml-2">
                      <Badge tone="accent">On the road</Badge>
                    </span>
                  )}
                </Td>
                <Td>{d.phone ? <a href={`tel:${d.phone}`} className="underline-offset-4 hover:underline">{d.phone}</a> : "—"}</Td>
                <Td>{d.license_number ?? "—"}</Td>
                <Td>
                  {shortDate(d.license_expiry)}
                  {lic && <div className={`text-xs ${lic.className}`}>{lic.text}</div>}
                </Td>
                <Td>{tripCount.get(d.id) ?? 0}</Td>
                {phase3 && (
                  <Td className="whitespace-nowrap">
                    {d.user_id ? (
                      <Badge tone="pos">Uses the app</Badge>
                    ) : !d.email ? (
                      editable ? (
                        <form action={setDriverEmail} className="flex items-center gap-1.5">
                          <input type="hidden" name="id" value={d.id} />
                          <input name="email" type="email" required placeholder="Add email to invite" aria-label={`Email for ${d.full_name}`} className="w-40 rounded-md border border-line-strong bg-surface px-2 py-1 text-xs text-fg" />
                          <button className="rounded-md border border-line px-2 py-1 text-xs text-fg-2 hover:bg-surface-2">Save</button>
                        </form>
                      ) : (
                        <span className="text-xs text-muted">No email</span>
                      )
                    ) : canInvite ? (
                      <form action={inviteDriver}>
                        <input type="hidden" name="id" value={d.id} />
                        <button className="rounded-md border border-line px-2.5 py-1 text-xs font-medium text-accent-fg hover:bg-accent-soft">
                          {invitedEmails.has(d.email.toLowerCase()) ? "Invited · send again" : "Invite to app"}
                        </button>
                      </form>
                    ) : (
                      <span className="text-xs text-muted">{invitedEmails.has(d.email.toLowerCase()) ? "Invited" : "Ask an owner to invite"}</span>
                    )}
                  </Td>
                )}
                <Td>
                  {editable ? <StatusSelect action={setDriverStatus} id={d.id} value={d.status} options={DRIVER_STATUSES} /> : <StatusPill status={d.status} />}
                </Td>
                <Td>
                  {editable && (
                    <ConfirmButton
                      action={setDriverArchived}
                      id={d.id}
                      icon={showArchived ? "restore" : "archive"}
                      label={showArchived ? "Restore driver" : "Archive driver"}
                      fields={{ archive: showArchived ? "0" : "1" }}
                      confirm={showArchived ? undefined : `Archive ${d.full_name}? Their trip history is kept.`}
                    />
                  )}
                </Td>
              </tr>
            );
          })}
        </Table>
      )}
    </>
  );
}
