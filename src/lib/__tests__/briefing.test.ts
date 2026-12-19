import { describe, expect, it } from "vitest";
import { buildBriefing, type BriefingFacts } from "../briefing";

const empty: BriefingFacts = {
  today: "2026-12-19",
  currency: "TZS",
  month: { revenue: 0, expenses: 0, profit: 0, margin: null, fuel: 0, tripsStarted: 0 },
  lastMonth: { revenue: 0, expenses: 0, profit: 0, margin: null, fuel: 0, tripsStarted: 0 },
  fleet: { total: 3, onTrip: 1, available: 2, maintenance: 0 },
  trips: { inTransit: 1, delayed: 0, departuresToday: 0, arrivalsDueToday: 0 },
  delayed: [],
  problems: [],
  unassigned: [],
  overdueInvoices: [],
  receivables: { outstanding: 0, overdue: 0, overdueCount: 0, openCount: 0 },
  reminders: [],
  licences: [],
  pendingApprovals: { count: 0, total: 0 },
};

describe("buildBriefing", () => {
  it("has nothing to say when nothing needs attention", () => {
    const b = buildBriefing(empty);
    expect(b.actions).toEqual([]);
    expect(b.alerts).toEqual([]);
  });

  it("puts an accident first, then a trip leaving today with no driver, then an expired document", () => {
    const b = buildBriefing({
      ...empty,
      pendingApprovals: { count: 2, total: 455000 },
      reminders: [{ label: "T 123 ABC · Insurance", detail: "expired", date: "2026-12-10", overdue: true }],
      unassigned: [{ reference: "HL-2026-0014", route: "Dar es Salaam → Mwanza", start_date: "2026-12-19", missing: ["driver"] }],
      problems: [{ id: "p1", driver: "Juma", problem: "accident", severity: "critical", location: "Mikumi", detail: null, at: "2026-12-19T08:00:00Z", reference: "HL-2026-0011" }],
    });
    expect(b.actions.map((a) => a.text)).toEqual([
      "Call Juma: an accident at Mikumi",
      "Assign a driver to HL-2026-0014 (Dar es Salaam → Mwanza)",
      "Renew or book: T 123 ABC · Insurance",
    ]);
    expect(b.actions[1].why).toBe("Leaves today");
    expect(b.alerts[0].text).toBe("Approve 2 driver costs");
    expect(b.alerts[0].why).toContain("TZS 455,000");
  });

  it("says how many days an invoice is overdue, with the amount", () => {
    const b = buildBriefing({
      ...empty,
      overdueInvoices: [{ number: "INV-2026-0003", customer: "Dangote", balance: 3250000, due_date: "2026-12-09" }],
      receivables: { outstanding: 3250000, overdue: 3250000, overdueCount: 1, openCount: 1 },
    });
    expect(b.actions[0]).toMatchObject({ text: "Chase INV-2026-0003 from Dangote", why: "TZS 3,250,000 overdue 10 days" });
  });

  it("flags a month where costs are above revenue, from the real figures", () => {
    const b = buildBriefing({ ...empty, month: { revenue: 1000, expenses: 1500, profit: -500, margin: -0.5, fuel: 0, tripsStarted: 1 } });
    expect(b.actions[0].text).toBe("Costs are above revenue this month");
    expect(b.actions[0].why).toBe("Revenue TZS 1,000 · expenses TZS 1,500 so far");
  });

  it("counts late days on delayed trips from the expected arrival", () => {
    const b = buildBriefing({ ...empty, delayed: [{ reference: "HL-2026-0009", route: "Dar → Lusaka", plate: "T 900 BBB", expected: "2026-12-16", markedDelayed: false }] });
    expect(b.actions[0].why).toBe("3 days past expected arrival · T 900 BBB");
  });

  it("adds fuel warnings from the week, linking to the fuel page", () => {
    const b = buildBriefing({ ...empty, fuel: { count: 2, high: 1, extraCost: 450000, top: "T 100 AAA: used 33% more fuel than usual" } });
    expect(b.actions[0]).toMatchObject({
      tone: "neg",
      text: "Check 2 fuel warnings from this week",
      why: "T 100 AAA: used 33% more fuel than usual · about TZS 450,000 of possible extra fuel",
      href: "/fuel?period=week",
    });
    expect(buildBriefing({ ...empty, fuel: { count: 0, high: 0, extraCost: 0, top: null } }).actions).toEqual([]);
  });

  it("adds expiring permits and other documents, linking to the documents page", () => {
    const b = buildBriefing({ ...empty, documents: [{ label: "Zambia transit permit", owner: "T 100 AAA", date: "2026-12-25" }] });
    expect(b.actions[0]).toMatchObject({ text: "T 100 AAA: Zambia transit permit expires in 6 days", href: "/documents" });
  });
});
