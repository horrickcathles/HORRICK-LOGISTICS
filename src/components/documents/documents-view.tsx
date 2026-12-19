import Link from "next/link";
import { AlertTriangle, CheckCircle2, Clock, FileText, FileX2, Paperclip, ShieldCheck } from "lucide-react";
import type { ReactNode } from "react";
import { ConfirmButton } from "@/components/confirm-button";
import { AddPanel, Badge, Card, CardHeader, EmptyState, Notice, PageHeader, Table, Td } from "@/components/ui";
import { DOC_LABELS, DUE_SOON_DAYS, REQUIRED, type Compliance, type Item, type State } from "@/lib/compliance";
import { shortDate } from "@/lib/format";
import { DocumentForm } from "./document-form";

const STATE: Record<State, { label: string; cell: string; badge: "neg" | "warn" | "pos" | "neutral" }> = {
  expired: { label: "Expired", cell: "border-neg/40 bg-neg-soft text-neg", badge: "neg" },
  soon: { label: "Due soon", cell: "border-warn/40 bg-warn-soft text-warn", badge: "warn" },
  valid: { label: "Valid", cell: "border-pos/30 bg-pos-soft text-pos", badge: "pos" },
  missing: { label: "Missing", cell: "border-dashed border-line-strong bg-surface-2/40 text-muted", badge: "neutral" },
  no_expiry: { label: "No expiry", cell: "border-line bg-surface text-fg-2", badge: "neutral" },
};

function when(i: Item) {
  if (i.days == null) return "";
  if (i.days < 0) return `${-i.days} day${i.days === -1 ? "" : "s"} ago`;
  if (i.days === 0) return "today";
  return `in ${i.days} day${i.days === 1 ? "" : "s"}`;
}

export function DocumentsView({
  c,
  files,
  editable,
  companyId,
  trucks,
  drivers,
  action,
  archive,
  error,
  message,
  add,
}: {
  c: Compliance;
  files: Map<string, string>;
  editable: boolean;
  companyId: string;
  trucks: { id: string; plate_number: string }[];
  drivers: { id: string; full_name: string }[];
  action: (fd: FormData) => Promise<void>;
  archive: (fd: FormData) => Promise<void>;
  error?: string;
  message?: string;
  add?: string;
}) {
  const plate = new Map(trucks.map((t) => [t.id, t.plate_number]));
  const name = new Map(drivers.map((d) => [d.id, d.full_name]));
  const allGood = c.counts.expired === 0 && c.counts.soon === 0 && c.counts.missing === 0;

  return (
    <>
      <PageHeader
        eyebrow="Documents & compliance"
        title="Papers and expiry dates"
        description="Insurance, road licences, inspections, permits and driving licences in one place, with their files, and a warning before anything runs out."
      />
      <Notice error={error} message={message} />

      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Tile icon={FileX2} title="Expired" value={c.counts.expired} tone={c.counts.expired ? "neg" : undefined} foot="Renew before the truck or driver goes out" />
          <Tile icon={Clock} title={`Due in ${DUE_SOON_DAYS} days`} value={c.counts.soon} tone={c.counts.soon ? "warn" : undefined} foot="Start the renewal now" />
          <Tile icon={AlertTriangle} title="Missing" value={c.counts.missing} tone={c.counts.missing ? "warn" : undefined} foot="Required papers with no date or file" />
          <Tile icon={ShieldCheck} title="Valid" value={c.counts.valid} foot="Papers with more than 30 days left" />
        </div>

        {editable && (
          <AddPanel title="Add a document" open={add === "1" || c.library.length === 0}>
            <DocumentForm action={action} companyId={companyId} trucks={trucks} drivers={drivers} />
          </AddPanel>
        )}

        {allGood ? (
          <Card className="flex items-center gap-3">
            <CheckCircle2 size={18} className="text-pos" />
            <p className="text-sm text-fg-2">Every required paper is in date for the next {DUE_SOON_DAYS} days.</p>
          </Card>
        ) : (
          <Card>
            <CardHeader title="Act now" description="Expired first, then what runs out soonest." />
            {c.urgent.length === 0 ? (
              <p className="text-sm text-muted">Nothing expired or due soon. Fill in the missing papers below.</p>
            ) : (
              <ul className="divide-y divide-line">
                {c.urgent.map((i) => (
                  <li key={i.key} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-fg">
                        {i.owner} · {i.label}
                      </p>
                      <p className="text-xs text-muted">
                        {i.state === "expired" ? "Expired" : "Expires"} {when(i)}, {shortDate(i.expires)}
                        {i.doc?.number ? ` · No. ${i.doc.number}` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <FileLink item={i} files={files} />
                      <Badge tone={STATE[i.state].badge}>{STATE[i.state].label}</Badge>
                      {editable && (
                        <Link href={`/documents?add=1`} className="text-xs font-medium text-accent-fg hover:underline">
                          Add renewal
                        </Link>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}

        {/* Fleet matrix */}
        <section>
          <div className="mb-3">
            <h2 className="text-sm font-semibold text-fg">Trucks</h2>
            <p className="text-xs text-muted">The three papers every truck needs on the road.</p>
          </div>
          {c.trucks.length === 0 ? (
            <EmptyState title="No active trucks" />
          ) : (
            <Table head={["Truck", ...REQUIRED.truck.map((k) => DOC_LABELS[k])]}>
              {c.trucks.map((t) => (
                <tr key={t.id}>
                  <Td>
                    <Link href={`/trucks`} className="font-medium text-fg hover:text-accent-fg">
                      {t.plate}
                    </Link>
                  </Td>
                  {REQUIRED.truck.map((k) => (
                    <Td key={k}>
                      <Cell item={t.cells[k]} files={files} />
                    </Td>
                  ))}
                </tr>
              ))}
            </Table>
          )}
        </section>

        {/* Drivers */}
        <section>
          <div className="mb-3">
            <h2 className="text-sm font-semibold text-fg">Drivers</h2>
            <p className="text-xs text-muted">Driving licences, from the driver record or an uploaded licence, whichever is newer.</p>
          </div>
          {c.drivers.length === 0 ? (
            <EmptyState title="No active drivers" />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {c.drivers.map((d) => (
                <div key={d.id} className="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-fg">{d.name}</p>
                    <p className="text-xs text-muted">{d.licence.expires ? `Licence to ${shortDate(d.licence.expires)}` : "No licence date"}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <FileLink item={d.licence} files={files} />
                    <Badge tone={STATE[d.licence.state].badge}>{STATE[d.licence.state].label}</Badge>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Library */}
        <section>
          <div className="mb-3">
            <h2 className="text-sm font-semibold text-fg">All documents</h2>
            <p className="text-xs text-muted">Newest first. Archived documents are kept for the record but no longer counted.</p>
          </div>
          {c.library.length === 0 ? (
            <EmptyState title="No documents yet">Add insurance policies, road licences, inspection certificates, permits and driving licences, with a photo or PDF of each.</EmptyState>
          ) : (
            <Table head={["Document", "For", "Number", "Issued", "Expires", "File", ""]}>
              {c.library.map((d) => (
                <tr key={d.id}>
                  <Td>
                    <span className="font-medium">{d.title?.trim() || DOC_LABELS[d.kind]}</span>
                    {d.title?.trim() && <div className="text-xs text-muted">{DOC_LABELS[d.kind]}</div>}
                  </Td>
                  <Td className="text-fg-2">{d.subject === "truck" ? plate.get(d.truck_id!) : d.subject === "driver" ? name.get(d.driver_id!) : "Company"}</Td>
                  <Td className="num text-fg-2">{d.number ?? "—"}</Td>
                  <Td className="text-fg-2">{shortDate(d.issued_on)}</Td>
                  <Td>{d.expires_on ? shortDate(d.expires_on) : <span className="text-muted">No expiry</span>}</Td>
                  <Td>
                    {d.file_path && files.get(d.file_path) ? (
                      <a href={files.get(d.file_path)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm font-medium text-accent-fg hover:underline">
                        <Paperclip size={13} /> Open
                      </a>
                    ) : (
                      <span className="text-muted">—</span>
                    )}
                  </Td>
                  <Td>
                    {editable && <ConfirmButton action={archive} id={d.id} icon="archive" label="Archive" confirm="Archive this document? It stays on record but stops counting." />}
                  </Td>
                </tr>
              ))}
            </Table>
          )}
        </section>
      </div>
    </>
  );
}

function Cell({ item, files }: { item: Item; files: Map<string, string> }) {
  const s = STATE[item.state];
  return (
    <div className={`flex min-w-36 items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 ${s.cell}`}>
      <div>
        <p className="text-xs font-semibold">{s.label}</p>
        <p className="text-[11px] opacity-80">{item.expires ? `${shortDate(item.expires)}${item.state !== "valid" ? ` · ${when(item)}` : ""}` : "No date"}</p>
      </div>
      <FileLink item={item} files={files} />
    </div>
  );
}

function FileLink({ item, files }: { item: Item; files: Map<string, string> }) {
  const url = item.doc?.file_path ? files.get(item.doc.file_path) : null;
  if (!url) return null;
  return (
    <a href={url} target="_blank" rel="noreferrer" title={item.doc?.file_name ?? "Open file"} className="text-current opacity-80 hover:opacity-100">
      <FileText size={15} />
    </a>
  );
}

function Tile({ icon: Icon, title, value, foot, tone }: { icon: typeof Clock; title: string; value: ReactNode; foot: string; tone?: "neg" | "warn" }) {
  const t = tone === "neg" ? "bg-neg-soft text-neg" : tone === "warn" ? "bg-warn-soft text-warn" : "bg-accent-soft text-accent-fg";
  return (
    <Card className="flex flex-col gap-3">
      <p className="flex items-center gap-1.5 text-[13px] font-medium text-fg-2">
        <span className={`grid size-6 place-items-center rounded-md ${t}`}>
          <Icon size={13} />
        </span>
        {title}
      </p>
      <p className={`display num text-[26px] leading-none font-semibold ${tone === "neg" ? "text-neg" : tone === "warn" ? "text-warn" : "text-fg"}`}>{value}</p>
      <p className="text-xs text-muted">{foot}</p>
    </Card>
  );
}
