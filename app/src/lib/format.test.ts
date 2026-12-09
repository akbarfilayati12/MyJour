import { afterEach, describe, expect, it, vi } from "vitest";
import {
  addDays,
  addMonths,
  daysBetween,
  daysInMonth,
  fmtCompact,
  fmtDate,
  fmtMoney,
  fmtNum,
  fmtPct,
  fmtWeekday,
  monthKey,
  monthLabel,
  parseISO,
  shortMonth,
  toISO,
  today,
} from "./format";

afterEach(() => vi.useRealTimers());

describe("ISO date round trips", () => {
  it.each(["2026-01-01", "2026-12-31", "2028-02-29", "2000-02-29", "2026-03-08"])("%s survives parse → format", (d) => {
    expect(toISO(parseISO(d))).toBe(d);
  });
  it("today() uses the local calendar date, not UTC", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 9, 23, 59, 30)); // 23:59 local on Dec 9
    expect(today()).toBe("2026-12-09");
    vi.setSystemTime(new Date(2026, 11, 10, 0, 0, 1)); // just after midnight
    expect(today()).toBe("2026-12-10");
  });
});

describe("date arithmetic", () => {
  it("adds and subtracts days across month, year and leap boundaries", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-01-01", -1)).toBe("2026-12-31");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2026-02-28", 1)).toBe("2026-03-01");
    expect(addDays("2026-03-01", 0)).toBe("2026-03-01");
    expect(addDays("2026-01-31", 30)).toBe("2026-03-02");
  });
  it("counts whole days even across a daylight-saving change", () => {
    expect(daysBetween("2026-03-01", "2026-04-01")).toBe(31);
    expect(daysBetween("2026-10-01", "2026-11-15")).toBe(45);
    expect(daysBetween("2026-03-10", "2026-03-01")).toBe(-9);
    expect(daysBetween("2026-03-01", "2026-03-01")).toBe(0);
  });
  it("knows month lengths including century leap rules", () => {
    expect(daysInMonth("2026-01")).toBe(31);
    expect(daysInMonth("2026-04")).toBe(30);
    expect(daysInMonth("2000-02")).toBe(29);
    expect(daysInMonth("2100-02")).toBe(28);
  });
  it("moves months forwards and backwards over year ends", () => {
    expect(addMonths("2026-12", 1)).toBe("2027-01");
    expect(addMonths("2026-01", -1)).toBe("2025-12");
    expect(addMonths("2026-06", 12)).toBe("2027-06");
    expect(addMonths("2026-06", -18)).toBe("2024-12");
    expect(addMonths("2026-06", 0)).toBe("2026-06");
  });
  it("extracts the month key", () => expect(monthKey("2026-07-15")).toBe("2026-07"));
});

describe("display formats", () => {
  it("formats dates as dd Mon yyyy", () => {
    expect(fmtDate("2026-03-05")).toBe("05 Mar 2026");
    expect(fmtDate("2026-12-31")).toBe("31 Dec 2026");
  });
  it("shows a dash for an empty date", () => expect(fmtDate("")).toBe("–"));
  it.each(["Pinjam", "1/3/26", "03/01/2026", "2026-3-1", "not a date", "2026-02-30", "2026-13-01"])(
    "shows non-ISO text %j as-is instead of 'Invalid Date'",
    (raw) => expect(fmtDate(raw)).toBe(raw),
  );
  it("names weekdays and months", () => {
    expect(fmtWeekday("2026-12-09")).toBe("Wednesday");
    expect(fmtWeekday("2026-01-01")).toBe("Thursday");
    expect(monthLabel("2026-12")).toBe("December 2026");
    expect(shortMonth("2026-01")).toBe("Jan");
  });
  it("formats rupiah with dot thousands separators", () => {
    expect(fmtMoney(25000)).toMatch(/^Rp\s?25\.000$/);
    expect(fmtMoney(29_412_000)).toMatch(/29\.412\.000/);
    expect(fmtMoney(0)).toMatch(/^Rp\s?0$/);
    expect(fmtMoney(-5000)).toMatch(/-/);
    expect(fmtMoney(-5000)).toMatch(/5\.000/);
  });
  it("formats compact numbers, percentages and plain numbers", () => {
    expect(fmtCompact(1_500_000)).toBe("1.5M");
    expect(fmtCompact(950)).toBe("950");
    expect(fmtPct(0)).toBe("0%");
    expect(fmtPct(0.916)).toBe("92%");
    expect(fmtPct(1)).toBe("100%");
    expect(fmtNum(1_234_567)).toBe("1.234.567");
  });
});
