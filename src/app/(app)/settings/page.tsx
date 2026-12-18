import type { Metadata } from "next";
import { ConfirmButton } from "@/components/confirm-button";
import { StatusSelect } from "@/components/status-select";
import { Badge, Card, CardHeader, Field, FormGrid, Input, Notice, PageHeader, Select, SubmitButton, Table, Td } from "@/components/ui";
import { label, relativeTime, shortDate } from "@/lib/format";
import { getSession } from "@/lib/session";
import { ROLE_INFO, ROLES } from "@/lib/types";
import { inviteMember, removeMember, revokeInvite, setMemberRole, updateCompany, updateMyName } from "./actions";

export const metadata: Metadata = { title: "Administration & Settings" };

const TABLE_NAMES: Record<string, string> = {
  trucks: "Truck",
  drivers: "Driver",
  trips: "Trip",
  expenses: "Expense",
  customers: "Customer",
  maintenance_records: "Maintenance",
  invoices: "Invoice",
  invoice_items: "Invoice line",
  payments: "Payment",
  profiles: "Team member",
  invitations: "Invitation",
};

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ error?: string; message?: string }> }) {
  const { error, message } = await searchParams;
  const { supabase, user, role, can, company, fullName } = await getSession();
  const admin = can("team");

  const [{ data: co }, { data: members }, { data: invites }, { data: audit }] = await Promise.all([
    supabase.from("companies").select("name, phone, email, address, tin, currency, country, time_zone").eq("id", company.id).single(),
    supabase.from("profiles").select("id, full_name, email, role, created_at").order("created_at"),
    admin ? supabase.from("invitations").select("id, email, role, expires_at, accepted_at").is("accepted_at", null).order("created_at", { ascending: false }) : Promise.resolve({ data: [] }),
    admin ? supabase.from("audit_log").select("id, actor_id, action, table_name, summary, at").order("at", { ascending: false }).limit(40) : Promise.resolve({ data: [] }),
  ]);

  const nameOf = new Map((members ?? []).map((m) => [m.id, m.full_name || m.email || "Member"]));
  const assignable = ROLES.filter((r) => r !== "owner" || role === "owner");

  return (
    <>
      <PageHeader title="Administration & Settings" description="Your company, your team and who changed what." />
      <Notice error={error} message={message} />

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-[1.3fr_1fr]">
        <Card>
          <CardHeader title="Company" description={admin ? "Shown on your invoices." : "Only owners and admins can change these."} />
          <form action={updateCompany}>
            <fieldset disabled={!admin}>
              <FormGrid>
                <Field label="Company name">
                  <Input name="name" defaultValue={co?.name ?? ""} required />
                </Field>
                <Field label="Phone">
                  <Input name="phone" defaultValue={co?.phone ?? ""} />
                </Field>
                <Field label="Email">
                  <Input name="email" type="email" defaultValue={co?.email ?? ""} />
                </Field>
                <Field label="TIN">
                  <Input name="tin" defaultValue={co?.tin ?? ""} />
                </Field>
                <Field label="Address" wide>
                  <Input name="address" defaultValue={co?.address ?? ""} />
                </Field>
              </FormGrid>
              <p className="mt-4 text-xs text-muted">
                Reporting currency: <span className="font-medium text-fg-2">{co?.currency}</span> · Country: {co?.country} · Time zone: {co?.time_zone}
              </p>
              {admin && <SubmitButton>Save company</SubmitButton>}
            </fieldset>
          </form>
        </Card>

        <Card>
          <CardHeader title="Your profile" description={`Signed in as ${user.email}`} />
          <form action={updateMyName}>
            <Field label="Your name">
              <Input name="full_name" defaultValue={fullName} />
            </Field>
            <p className="mt-3 text-xs text-muted">
              Your role: <Badge tone="accent">{label(role ?? "viewer")}</Badge>
            </p>
            <SubmitButton>Save</SubmitButton>
          </form>
        </Card>
      </div>

      <Card padded={false} className="mt-3">
        <div className="p-5 pb-3">
          <CardHeader title="Team" description="Everyone here sees your company's data. What they can change depends on their role." />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead className="border-y border-line bg-surface-2/60 text-left text-[11px] tracking-wide text-muted uppercase">
              <tr>
                <th className="px-5 py-2 font-medium">Name</th>
                <th className="px-3 py-2 font-medium">Role</th>
                <th className="px-3 py-2 font-medium">Joined</th>
                <th className="px-5 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {(members ?? []).map((m) => (
                <tr key={m.id}>
                  <td className="px-5 py-3">
                    <div className="font-medium">
                      {m.full_name || "—"} {m.id === user.id && <span className="text-xs font-normal text-muted">(you)</span>}
                    </div>
                    <div className="text-xs text-muted">{m.email}</div>
                  </td>
                  <td className="px-3 py-3">
                    {admin && m.id !== user.id && (m.role !== "owner" || role === "owner") ? (
                      <StatusSelect action={setMemberRole} id={m.id} value={m.role} options={assignable} />
                    ) : (
                      <Badge tone={m.role === "owner" ? "accent" : "neutral"}>{label(m.role)}</Badge>
                    )}
                  </td>
                  <td className="px-3 py-3 text-fg-2">{shortDate(m.created_at.slice(0, 10))}</td>
                  <td className="px-5 py-3 text-right">
                    {admin && m.id !== user.id && m.role !== "owner" && (
                      <ConfirmButton action={removeMember} id={m.id} icon="remove" label="Remove from company" confirm={`Remove ${m.full_name || m.email}? They will lose access to your company's data.`} />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {admin && (
          <div className="border-t border-line p-5">
            <p className="text-sm font-semibold">Invite someone</p>
            <p className="mt-0.5 text-xs text-muted">They create an account on the sign-in page with this email and land straight in your company.</p>
            <form action={inviteMember} className="mt-3 flex flex-col gap-2 sm:flex-row">
              <Input name="email" type="email" required placeholder="name@company.co.tz" className="sm:max-w-xs" />
              <Select name="role" defaultValue="operations" options={ROLES.filter((r) => r !== "owner")} className="sm:max-w-[180px]" aria-label="Role" />
              <button className="brand-gradient shrink-0 rounded-lg px-4 py-2 text-sm font-medium text-white shadow-glow hover:brightness-110">Save invitation</button>
            </form>
            <ul className="mt-3 grid gap-x-6 gap-y-1 text-xs text-muted sm:grid-cols-2">
              {ROLES.map((r) => (
                <li key={r}>
                  <span className="font-medium text-fg-2">{label(r)}</span> · {ROLE_INFO[r]}
                </li>
              ))}
            </ul>
            {(invites ?? []).length > 0 && (
              <div className="mt-4">
                <p className="mb-1 text-xs font-medium text-muted">Waiting to sign up</p>
                <ul className="divide-y divide-line rounded-lg border border-line text-sm">
                  {(invites ?? []).map((i) => (
                    <li key={i.id} className="flex items-center justify-between gap-3 px-3 py-2">
                      <span className="truncate">
                        {i.email} <span className="text-muted">· {label(i.role)} · expires {shortDate(i.expires_at.slice(0, 10))}</span>
                      </span>
                      <ConfirmButton action={revokeInvite} id={i.id} label="Cancel invitation" />
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </Card>

      {admin && (
        <div className="mt-3">
          <div className="mb-2 flex items-baseline justify-between">
            <h2 className="text-sm font-semibold">Activity log</h2>
            <p className="text-xs text-muted">Every create, change and delete, recorded by the database</p>
          </div>
          {(audit ?? []).length === 0 ? (
            <Card>
              <p className="text-sm text-muted">Changes made from now on will appear here.</p>
            </Card>
          ) : (
            <Table head={["When", "Who", "What", "Record"]}>
              {(audit ?? []).map((a) => (
                <tr key={a.id}>
                  <Td className="whitespace-nowrap text-fg-2">{relativeTime(a.at)}</Td>
                  <Td>{(a.actor_id && nameOf.get(a.actor_id)) || "System"}</Td>
                  <Td>
                    <Badge tone={a.action === "delete" ? "neg" : a.action === "insert" ? "pos" : "accent"}>
                      {a.action === "insert" ? "Created" : a.action === "update" ? "Changed" : "Deleted"}
                    </Badge>{" "}
                    {TABLE_NAMES[a.table_name] ?? a.table_name}
                  </Td>
                  <Td className="text-fg-2">{a.summary ?? "—"}</Td>
                </tr>
              ))}
            </Table>
          )}
        </div>
      )}
    </>
  );
}
