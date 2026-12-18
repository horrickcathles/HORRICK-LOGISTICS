import { AlertTriangle, CheckCircle2, CircleDot, Clock, Flag, Lightbulb, MapPin, Smartphone, Truck, UserRound } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { assignTrip, resolveProblem, setDispatchStatus } from "@/app/(app)/dispatch/actions";
import { StatusSelect } from "@/components/status-select";
import { Badge, ButtonLink, Card, CardHeader, EmptyState, Notice, PageHeader, StatusPill, buttonStyles } from "@/components/ui";
import { MIGRATION_NOTE } from "@/lib/db-errors";
import { suggest, type DDriver, type DTrip, type DTruck } from "@/lib/dispatch";
import { number, relativeTime, shortDate } from "@/lib/format";
import { addDays } from "@/lib/period";
import { TRIP_STATUS_LABELS, TRIP_STATUSES } from "@/lib/types";

export type DispatchTrip = DTrip & { reference: string | null; client_name: string | null; cargo: string | null; driver_instructions?: string | null };
export type DispatchEvent = { id: string; trip_id: string | null; driver_id: string | null; kind: string; problem: string | null; severity: string; detail: string | null; location: string | null; created_at: string; resolved_at: string | null };
type Trip = DispatchTrip;
type Ev = DispatchEvent;

const OPEN = ["draft", "planned", "assigned", "ready"];
const MOVING = ["in_transit", "delayed"];
const EVENT_WORD: Record<string, string> = { started: "Started", arrived: "Arrived", delivered: "Delivered", delayed: "Delayed", resumed: "Moving again", location: "At", problem: "Problem", note: "Message" };

type Props = {
  trips: Trip[];
  trucks: DTruck[];
  people: (DDriver & { phone: string | null })[];
  events: Ev[];
  today: string;
  editable: boolean;
  outdated: boolean;
  error?: string;
  message?: string;
};

/** The dispatch board. Data comes from the page; this only lays it out. */
export function DispatchView({ trips, trucks, people, events, today, editable, outdated, error, message }: Props) {
  const plate = new Map(trucks.map((t) => [t.id, t.plate_number]));
  const driverName = new Map(people.map((d) => [d.id, d.full_name]));
  const driverPhone = new Map(people.map((d) => [d.id, d.phone]));
  const lastEvent = new Map<string, Ev>();
  for (const e of events) if (e.trip_id && !lastEvent.has(e.trip_id)) lastEvent.set(e.trip_id, e);

  const needs = trips.filter((t) => OPEN.includes(t.status) && (!t.truck_id || !t.driver_id)).sort((a, b) => a.start_date.localeCompare(b.start_date));
  const ready = trips.filter((t) => OPEN.includes(t.status) && t.truck_id && t.driver_id).sort((a, b) => a.start_date.localeCompare(b.start_date));
  const onRoad = trips.filter((t) => MOVING.includes(t.status)).sort((a, b) => (a.expected_arrival ?? "9999").localeCompare(b.expected_arrival ?? "9999"));
  const deliveredToday = trips.filter((t) => t.status === "delivered" && t.end_date === today);
  const problems = events.filter((e) => e.kind === "problem" && !e.resolved_at);
  const late = (t: Trip) => t.status === "delayed" || (!!t.expected_arrival && t.expected_arrival < today);

  const busyTrucks = new Set(onRoad.map((t) => t.truck_id).filter(Boolean));
  const busyDrivers = new Set(onRoad.map((t) => t.driver_id).filter(Boolean));
  const lastPlace = (key: "truck_id" | "driver_id", id: string) =>
    trips.filter((t) => t[key] === id && t.status === "delivered").sort((a, b) => (b.end_date ?? b.start_date).localeCompare(a.end_date ?? a.start_date))[0];
  const freeTrucks = trucks.filter((t) => t.status === "active" && !busyTrucks.has(t.id));
  const freeDrivers = people.filter((d) => d.status === "active" && !busyDrivers.has(d.id) && !(d.license_expiry && d.license_expiry < today));

  return (
    <>
      <PageHeader eyebrow="Operations" title="Dispatch" description="Give every trip a truck and a driver, see who's on the road, and act on what drivers report." />
      <Notice error={error} message={message} />
      {outdated && <div className="mb-5 rounded-lg border border-warn/25 bg-warn-soft px-4 py-3 text-sm text-warn">{MIGRATION_NOTE}</div>}

      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <Kpi label="Need a truck or driver" value={needs.length} tone={needs.some((t) => t.start_date <= addDays(today, 1)) ? "neg" : needs.length ? "warn" : undefined} />
        <Kpi label="Ready to go" value={ready.length} />
        <Kpi label="On the road" value={onRoad.length} />
        <Kpi label="Late or delayed" value={onRoad.filter(late).length} tone={onRoad.some(late) ? "neg" : undefined} />
        <Kpi label="Delivered today" value={deliveredToday.length} tone={deliveredToday.length ? "pos" : undefined} />
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1fr_320px]">
        <div className="min-w-0 space-y-5">
          {problems.length > 0 && (
            <Card className="border-neg/30">
              <CardHeader title={`Reported by drivers (${problems.length})`} description="Open problems from the driver app. Mark each one dealt with once handled." />
              <ul className="divide-y divide-line">
                {problems.map((p) => {
                  const trip = trips.find((t) => t.id === p.trip_id);
                  const phone = p.driver_id ? driverPhone.get(p.driver_id) : null;
                  return (
                    <li key={p.id} className="flex flex-wrap items-start gap-3 py-3 first:pt-0 last:pb-0">
                      <AlertTriangle size={18} className={p.severity === "critical" ? "mt-0.5 text-neg" : "mt-0.5 text-warn"} />
                      <div className="min-w-0 flex-1 basis-[13rem] text-sm">
                        <p className="font-medium text-fg">
                          {(p.driver_id && driverName.get(p.driver_id)) || "Driver"}: {(p.problem ?? "problem").replace(/_/g, " ")}
                          {p.severity === "critical" && <Badge tone="neg">Urgent</Badge>}
                        </p>
                        <p className="text-muted">{[trip?.reference, p.location, p.detail].filter(Boolean).join(" · ")}</p>
                        <p className="text-xs text-muted">{relativeTime(p.created_at)}</p>
                      </div>
                      <div className="flex gap-2">
                        {phone && (
                          <a href={`tel:${phone.replace(/[^\d+]/g, "")}`} className={buttonStyles.secondary}>
                            Call
                          </a>
                        )}
                        {editable && (
                          <form action={resolveProblem}>
                            <input type="hidden" name="id" value={p.id} />
                            <button className={buttonStyles.secondary}>
                              <CheckCircle2 size={15} /> Dealt with
                            </button>
                          </form>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </Card>
          )}

          <section>
            <SectionTitle title="Needs a truck or driver" count={needs.length} />
            {needs.length === 0 ? (
              <EmptyState title="Every trip has a truck and a driver">
                New trips appear here until they are assigned. <Link href="/trips?add=1" className="text-accent-fg">Add a trip</Link>.
              </EmptyState>
            ) : (
              <div className="space-y-3">
                {needs.map((t) => {
                  const s = suggest(t, trucks, people, trips, today);
                  const truckPick = t.truck_id ?? s.trucks[0]?.id ?? "";
                  const driverPick = t.driver_id ?? s.drivers[0]?.id ?? "";
                  const truckWhy = !t.truck_id ? s.trucks[0] : null;
                  const driverWhy = !t.driver_id ? s.drivers[0] : null;
                  return (
                    <Card key={t.id}>
                      <form action={assignTrip}>
                        <input type="hidden" name="trip_id" value={t.id} />
                        <TripHead t={t} today={today} />
                        <div className="mt-4 grid gap-3 sm:grid-cols-2">
                          <label className="space-y-1.5 text-sm">
                            <span className="flex items-center gap-1.5 text-[13px] font-medium text-fg-2">
                              <Truck size={14} /> Truck
                            </span>
                            <select name="truck_id" defaultValue={truckPick} disabled={!editable} className="w-full rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm text-fg">
                              <option value="">No truck yet</option>
                              {s.trucks.map((x, i) => (
                                <option key={x.id} value={x.id}>
                                  {x.label}
                                  {i === 0 ? " · suggested" : ""}
                                </option>
                              ))}
                              {t.truck_id && !s.trucks.some((x) => x.id === t.truck_id) && <option value={t.truck_id}>{plate.get(t.truck_id) ?? "Current truck"}</option>}
                              {s.blockedTrucks.map((x) => (
                                <option key={x.id} value={x.id} disabled>
                                  {x.label} · {x.why}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label className="space-y-1.5 text-sm">
                            <span className="flex items-center gap-1.5 text-[13px] font-medium text-fg-2">
                              <UserRound size={14} /> Driver
                            </span>
                            <select name="driver_id" defaultValue={driverPick} disabled={!editable} className="w-full rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm text-fg">
                              <option value="">No driver yet</option>
                              {s.drivers.map((x, i) => (
                                <option key={x.id} value={x.id}>
                                  {x.label}
                                  {i === 0 ? " · suggested" : ""}
                                </option>
                              ))}
                              {t.driver_id && !s.drivers.some((x) => x.id === t.driver_id) && <option value={t.driver_id}>{driverName.get(t.driver_id) ?? "Current driver"}</option>}
                              {s.blockedDrivers.map((x) => (
                                <option key={x.id} value={x.id} disabled>
                                  {x.label} · {x.why}
                                </option>
                              ))}
                            </select>
                          </label>
                        </div>
                        {(truckWhy || driverWhy) && (
                          <div className="mt-3 flex gap-2.5 rounded-lg bg-accent-soft/60 px-3 py-2.5 text-xs text-fg-2">
                            <Lightbulb size={15} className="mt-px shrink-0 text-accent-fg" />
                            <div className="space-y-0.5">
                              {truckWhy && (
                                <p>
                                  <span className="font-semibold text-fg">{truckWhy.label}:</span> {truckWhy.reasons.join(" · ")}
                                </p>
                              )}
                              {driverWhy && (
                                <p>
                                  <span className="font-semibold text-fg">{driverWhy.label}:</span> {driverWhy.reasons.join(" · ")}
                                </p>
                              )}
                            </div>
                          </div>
                        )}
                        {!s.trucks.length && !t.truck_id && <p className="mt-3 text-xs text-warn">No truck is free on these dates. Open the list to see why each one is unavailable.</p>}
                        {!outdated && (
                          <label className="mt-3 block space-y-1.5 text-sm">
                            <span className="text-[13px] font-medium text-fg-2">Instructions for the driver (optional)</span>
                            <input
                              name="driver_instructions"
                              defaultValue={t.driver_instructions ?? ""}
                              disabled={!editable}
                              placeholder="e.g. Load at gate 3, call Mr Said on arrival"
                              className="w-full rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm text-fg placeholder:text-muted/70"
                            />
                          </label>
                        )}
                        {editable && (
                          <button type="submit" className={`mt-4 ${buttonStyles.primary}`}>
                            Assign
                          </button>
                        )}
                      </form>
                    </Card>
                  );
                })}
              </div>
            )}
          </section>

          <section>
            <SectionTitle title="On the road" count={onRoad.length} />
            {onRoad.length === 0 ? (
              <EmptyState title="No trucks on the road">Trips appear here when the driver taps Start in the driver app, or when you set them In transit.</EmptyState>
            ) : (
              <div className="space-y-3">
                {onRoad.map((t) => {
                  const ev = lastEvent.get(t.id);
                  return (
                    <Card key={t.id}>
                      <TripHead t={t} today={today} late={late(t)} />
                      <Assigned t={t} plate={plate} driverName={driverName} />
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
                        <p className="flex items-center gap-1.5 text-xs text-muted">
                          <Smartphone size={13} />
                          {ev ? (
                            <>
                              Last driver update: <span className="font-medium text-fg-2">{EVENT_WORD[ev.kind] ?? ev.kind}</span>
                              {ev.location ? ` ${ev.location}` : ""} · {relativeTime(ev.created_at)}
                            </>
                          ) : (
                            "No update from the driver app yet"
                          )}
                        </p>
                        {editable && <StatusSelect action={setDispatchStatus} id={t.id} value={t.status} options={TRIP_STATUSES} labels={TRIP_STATUS_LABELS} />}
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
          </section>

          {ready.length > 0 && (
            <section>
              <SectionTitle title="Assigned, not started" count={ready.length} />
              <div className="overflow-hidden rounded-xl border border-line bg-surface shadow-card">
                <ul className="divide-y divide-line">
                  {ready.map((t) => (
                    <li key={t.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
                      <div className="min-w-0 flex-1">
                        <p className="font-medium text-fg">
                          {t.origin} → {t.destination}
                        </p>
                        <p className="text-xs text-muted">
                          {t.reference} · leaves {shortDate(t.start_date)} · {plate.get(t.truck_id!) ?? "—"} · {driverName.get(t.driver_id!) ?? "—"}
                        </p>
                      </div>
                      {t.start_date < today && <Badge tone="neg">Should have left</Badge>}
                      {editable ? <StatusSelect action={setDispatchStatus} id={t.id} value={t.status} options={TRIP_STATUSES} labels={TRIP_STATUS_LABELS} /> : <StatusPill status={t.status} />}
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          )}
        </div>

        <aside className="space-y-5">
          <Card>
            <CardHeader title={`Trucks free now (${freeTrucks.length})`} description="Active and not on the road. Place = where their last trip ended, from your records (not GPS)." />
            {freeTrucks.length === 0 ? (
              <p className="text-sm text-muted">None right now.</p>
            ) : (
              <ul className="space-y-2.5 text-sm">
                {freeTrucks.map((t) => {
                  const last = lastPlace("truck_id", t.id);
                  return (
                    <li key={t.id} className="flex items-start justify-between gap-3">
                      <Link href={`/trucks/${t.id}`} className="font-medium text-fg hover:text-accent-fg">
                        {t.plate_number}
                      </Link>
                      <span className="text-right text-xs text-muted">
                        {t.capacity_tonnes ? `${number(t.capacity_tonnes)} t · ` : ""}
                        {last ? (
                          <>
                            <MapPin size={11} className="inline" /> {last.destination}
                          </>
                        ) : (
                          "no trips yet"
                        )}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
          <Card>
            <CardHeader title={`Drivers free now (${freeDrivers.length})`} description="Active, valid licence, not on the road." />
            {freeDrivers.length === 0 ? (
              <p className="text-sm text-muted">None right now.</p>
            ) : (
              <ul className="space-y-2.5 text-sm">
                {freeDrivers.map((d) => {
                  const last = lastPlace("driver_id", d.id);
                  return (
                    <li key={d.id} className="flex items-start justify-between gap-3">
                      <span className="font-medium text-fg">
                        {d.full_name} {d.user_id ? <Smartphone size={12} className="inline text-accent-fg" aria-label="Uses the driver app" /> : null}
                      </span>
                      <span className="text-right text-xs text-muted">{last ? last.destination : "no trips yet"}</span>
                    </li>
                  );
                })}
              </ul>
            )}
            <div className="mt-4">
              <ButtonLink href="/drivers" variant="ghost">
                Invite drivers to the app
              </ButtonLink>
            </div>
          </Card>
        </aside>
      </div>
    </>
  );
}

function Kpi({ label, value, tone }: { label: string; value: number; tone?: "neg" | "warn" | "pos" }) {
  return (
    <div className="rounded-xl border border-line bg-surface px-4 py-3 shadow-card">
      <p className="text-xs text-muted">{label}</p>
      <p className={`display num mt-1 text-2xl font-semibold ${tone === "neg" ? "text-neg" : tone === "warn" ? "text-warn" : tone === "pos" ? "text-pos" : "text-fg"}`}>{value}</p>
    </div>
  );
}

function SectionTitle({ title, count }: { title: string; count: number }) {
  return (
    <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-fg">
      {title}
      <span className="rounded-full bg-surface-2 px-2 py-0.5 text-xs font-medium text-fg-2">{count}</span>
    </h2>
  );
}

function TripHead({ t, today, late }: { t: Trip; today: string; late?: boolean }): ReactNode {
  const soon = t.start_date <= addDays(today, 1);
  return (
    <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
      <div className="flex flex-col items-center pt-1" aria-hidden>
        <CircleDot size={14} className="text-accent" />
        <span className="my-0.5 h-3 w-px bg-line-strong" />
        <Flag size={14} className="text-pos" />
      </div>
      <div className="min-w-0 flex-1 basis-[13rem]">
        <p className="font-semibold text-fg">
          {t.origin} → {t.destination}
        </p>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted">
          <span>{t.reference}</span>
          <span className="flex items-center gap-1">
            <Clock size={11} /> {MOVING.includes(t.status) ? `due ${shortDate(t.expected_arrival)}` : `leaves ${shortDate(t.start_date)}`}
          </span>
          {t.client_name && <span>{t.client_name}</span>}
          {t.cargo && (
            <span>
              {t.cargo}
              {t.cargo_weight_tonnes ? ` · ${number(t.cargo_weight_tonnes, 1)} t` : ""}
            </span>
          )}
        </p>
      </div>
      <div className="flex items-center gap-2 max-sm:pl-[26px]">
        {late && <Badge tone="neg">Late</Badge>}
        {!MOVING.includes(t.status) && soon && <Badge tone={t.start_date < today ? "neg" : "warn"}>{t.start_date < today ? "Overdue" : t.start_date === today ? "Today" : "Tomorrow"}</Badge>}
        <StatusPill status={t.status} />
      </div>
    </div>
  );
}

function Assigned({ t, plate, driverName }: { t: Trip; plate: Map<string, string>; driverName: Map<string, string> }) {
  return (
    <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-fg-2">
      <span className="flex items-center gap-1.5">
        <Truck size={14} className="text-muted" /> {(t.truck_id && plate.get(t.truck_id)) || "No truck"}
      </span>
      <span className="flex items-center gap-1.5">
        <UserRound size={14} className="text-muted" /> {(t.driver_id && driverName.get(t.driver_id)) || "No driver"}
      </span>
    </p>
  );
}
