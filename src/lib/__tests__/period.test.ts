import { describe, expect, it } from "vitest";
import { resolvePeriod, todayIn } from "../period";

describe("resolvePeriod", () => {
  const today = "2026-12-18"; // a Friday

  it("defaults to this calendar month, compared with last month", () => {
    const p = resolvePeriod({}, today);
    expect([p.key, p.from, p.to, p.prevFrom, p.prevTo]).toEqual(["month", "2026-12-01", "2026-12-31", "2026-11-01", "2026-11-30"]);
    expect(p.label).toBe("December 2026");
  });

  it("week runs Monday to Sunday", () => {
    const p = resolvePeriod({ period: "week" }, today);
    expect([p.from, p.to, p.prevFrom, p.prevTo]).toEqual(["2026-12-14", "2026-12-20", "2026-12-07", "2026-12-13"]);
  });

  it("last month handles the year boundary", () => {
    const p = resolvePeriod({ period: "last_month" }, "2027-01-05");
    expect([p.from, p.to, p.prevFrom, p.prevTo]).toEqual(["2026-12-01", "2026-12-31", "2026-11-01", "2026-11-30"]);
  });

  it("quarter compares with the previous quarter", () => {
    const p = resolvePeriod({ period: "quarter" }, today);
    expect([p.from, p.to, p.prevFrom, p.prevTo]).toEqual(["2026-10-01", "2026-12-31", "2026-07-01", "2026-09-30"]);
  });

  it("year compares with last year", () => {
    const p = resolvePeriod({ period: "year" }, today);
    expect([p.from, p.to, p.prevFrom, p.prevTo]).toEqual(["2026-01-01", "2026-12-31", "2025-01-01", "2025-12-31"]);
  });

  it("custom range is ordered and compared with the same number of days before", () => {
    const p = resolvePeriod({ period: "custom", from: "2026-03-10", to: "2026-03-01" }, today);
    expect([p.from, p.to, p.days, p.prevFrom, p.prevTo]).toEqual(["2026-03-01", "2026-03-10", 10, "2026-02-19", "2026-02-28"]);
  });

  it("invalid custom range falls back to this month", () => {
    expect(resolvePeriod({ period: "custom", from: "nope" }, today).key).toBe("month");
  });

  it("today is computed in East Africa Time, not UTC", () => {
    // 22:30 UTC on 31 Dec is already 1 Jan in Dar es Salaam (UTC+3)
    expect(todayIn("Africa/Dar_es_Salaam", new Date("2026-12-31T22:30:00Z"))).toBe("2027-01-01");
  });
});
