import { afterEach, describe, expect, it, vi } from "vitest";
import * as XLSX from "xlsx";
import { buildMockHistoricalData } from "@/features/historical-data/data/mockHistoricalData";
import { scopeDataset } from "@/features/historical-data/rules/historicalRules";
import {
  buildHistoryReport,
  buildTimeline,
  filterTimeline,
  historyReportWindow,
  type HistoryReportFilter,
  type TimelineEvent,
} from "@/features/historical-data/rules/timelineRules";
import { daysInEthMonth, ethToIso, isoToEth } from "@/lib/ethiopian-calendar";
import { formatReportCell, reportBlob, reportWorkbook, triggerReportPrint } from "@/lib/report-export";
import { lastSyncKey, readLastSync, recordLastSync, unsyncedCount } from "@/lib/sync-queue";
import type { SyncItem } from "@/types/models";

const raw = buildMockHistoricalData("school-baja", "baja");
const managerScope = { tenantId: "school-baja", schoolSlug: "baja", role: "manager" as const };
const filter = (patch: Partial<HistoryReportFilter> = {}): HistoryReportFilter => ({ period: "annual", year: 2016, segment: 1, ...patch });

afterEach(() => {
  localStorage.removeItem(lastSyncKey("part4-school-a:user-a"));
  localStorage.removeItem(lastSyncKey("part4-school-b:user-b"));
});

describe("Historical Part 4 timeline", () => {
  it("keeps a student's later status change when registration is outside the date filter", () => {
    const student = raw.students.find((row) => row.statusChanges.length > 0);
    const change = student?.statusChanges[0];
    if (!student || !change) throw new Error("Missing status-change fixture");
    const events = buildTimeline({ ...raw, students: [student], leadership: [], departments: [] });
    const visible = filterTimeline(events, { calendar: "gregorian", from: change.date, to: change.date });
    expect(visible.some((event) => event.kind === "status" && event.date === change.date)).toBe(true);
    expect(visible.some((event) => event.kind === "registration" && event.date === student.registrationDate)).toBe(false);
  });

  it("filters event dates, academic year, kind and search without mutating the source order", () => {
    const student = raw.students.find((row) => row.statusChanges.length > 0);
    const change = student?.statusChanges[0];
    if (!student || !change) throw new Error("Missing status-change fixture");
    const events = buildTimeline({ ...raw, students: [student], leadership: [], departments: [] });
    const academicYear = isoToEth(change.date).year;
    const visible = filterTimeline(events, { calendar: "ethiopian", academicYear, query: student.fullName }, "status");
    expect(visible).toHaveLength(1);
    expect(visible[0]).toMatchObject({ kind: "status", subject: student.fullName, date: change.date });
    expect(filterTimeline(events, { calendar: "ethiopian", query: "የለም" })).toEqual([]);
    const first = events[0];
    const last = events.at(-1);
    if (!first || !last) throw new Error("Missing timeline events");
    expect(first.date >= last.date).toBe(true);
  });

  it("builds only the active school and department's authorized timeline", () => {
    const other = buildMockHistoricalData("school-other", "other");
    const mixed = {
      ...raw,
      students: [...raw.students, ...other.students],
      leadership: [...raw.leadership, ...other.leadership],
      departments: [...raw.departments, ...other.departments],
      attendance: [...(raw.attendance ?? []), ...(other.attendance ?? [])],
      documents: [...(raw.documents ?? []), ...(other.documents ?? [])],
    };
    const ownEvents = buildTimeline(scopeDataset(mixed, managerScope));
    expect(ownEvents.length).toBeGreaterThan(0);
    expect(ownEvents.every((event) => event.id.startsWith("school-baja-"))).toBe(true);
    expect(ownEvents.some((event) => event.kind === "attendance")).toBe(true);
    expect(ownEvents.some((event) => event.kind === "document")).toBe(true);

    const mezmurEvents = buildTimeline(scopeDataset(raw, { ...managerScope, role: "mezmur_head" }));
    expect(mezmurEvents.length).toBeGreaterThan(0);
    expect(mezmurEvents.every((event) => ["leadershipStart", "leadershipEnd", "department", "attendance", "document"].includes(event.kind))).toBe(true);
    expect(mezmurEvents.every((event) => !event.detail.includes("ፋይናንስ"))).toBe(true);
  });
});

describe("Historical Part 4 report periods", () => {
  const events: TimelineEvent[] = [
    { id: "new-year", date: "2023-09-12", kind: "status", subject: "ተማሪ ሀ", detail: "አዲስ ዓመት" },
    { id: "pagume", date: "2023-09-11", kind: "registration", subject: "ተማሪ ለ", detail: "ጳጉሜ" },
    { id: "outside", date: "2022-01-01", kind: "status", subject: "ተማሪ ሐ", detail: "ውጪ" },
  ];

  it("uses the real thirteen-month Ethiopian calendar, including leap Pagume", () => {
    expect(historyReportWindow(filter({ period: "monthly", year: 2015, segment: 13 }))).toEqual({ from: "2023-09-06", to: "2023-09-11", label: "የወር" });
    expect(historyReportWindow(filter())).toEqual({ from: "2023-09-12", to: "2024-09-10", label: "የአመት" });
  });

  it("uses Gregorian monthly and annual boundaries instead of Ethiopian year offsets", () => {
    expect(historyReportWindow(filter({ period: "monthly", year: 2024, segment: 2 }), "gregorian")).toEqual({ from: "2024-02-01", to: "2024-02-29", label: "የወር" });
    expect(historyReportWindow(filter({ year: 2024 }), "gregorian")).toEqual({ from: "2024-01-01", to: "2024-12-31", label: "የአመት" });
    expect(historyReportWindow(filter({ period: "monthly", year: 2024, segment: 13 }), "gregorian")).toBeNull();
  });

  it.each([
    ["quarterly", 2, 4, 6],
    ["semiannual", 2, 7, 13],
  ] as const)("maps %s segment %i to Ethiopian months %i–%i", (period, segment, firstMonth, lastMonth) => {
    expect(historyReportWindow(filter({ period, segment }))).toEqual({
      from: ethToIso({ year: 2016, month: firstMonth, day: 1 }),
      to: ethToIso({ year: 2016, month: lastMonth, day: daysInEthMonth(2016, lastMonth) }),
      label: period === "quarterly" ? "የሶስት ወር" : "የስድስት ወር",
    });
  });

  it("keeps custom reports inclusive and rejects reversed or impossible dates", () => {
    const custom = filter({ period: "custom", from: "2023-09-11", to: "2023-09-12" });
    expect(buildHistoryReport(events, custom, "ቤት", "2026-12-07")?.summary[0]?.value).toBe(2);
    expect(buildHistoryReport(events, filter({ period: "custom", from: "2023-09-12", to: "2023-09-11" }), "ቤት", "2026-12-07")).toBeNull();
    expect(buildHistoryReport(events, filter({ period: "custom", from: "2026-02-30", to: "2026-03-01" }), "ቤት", "2026-12-07")).toBeNull();
  });

  it("applies the selected event kind to rows and summary counts", () => {
    const report = buildHistoryReport(events, filter({ period: "custom", from: "2023-09-11", to: "2023-09-12", kind: "status" }), "ቤት", "2026-12-07");
    expect(report?.rows.map((row) => row[2])).toEqual(["ተማሪ ሀ"]);
    expect(report?.summary).toEqual([{ label: "ጠቅላላ ለውጦች", value: 1 }, { label: "የሁኔታ ለውጥ", value: 1 }]);
  });
});

describe("Historical Part 4 exports and synchronization scope", () => {
  const report = buildHistoryReport([
    { id: "new-year", date: "2023-09-12", kind: "status", subject: "ተማሪ ሀ", detail: "አዲስ ዓመት" },
  ], filter({ period: "custom", from: "2023-09-12", to: "2023-09-12" }), "ቅዱስ ሚካኤል", "2026-12-07", "gregorian");
  if (!report) throw new Error("Missing report fixture");

  it("uses Gregorian dates in the preview, print metadata and XLSX when selected", () => {
    expect(formatReportCell("2023-09-12", "gregorian")).toBe("ሴፕቴምበር 12፣ 2023 እ.ኤ.አ");
    const book = reportWorkbook(report);
    const sheetName = book.SheetNames[0];
    if (!sheetName) throw new Error("Missing worksheet");
    const sheet = book.Sheets[sheetName];
    if (!sheet) throw new Error("Missing worksheet");
    const values = XLSX.utils.sheet_to_json<(string | number)[]>(sheet, { header: 1 }).flat();
    expect(values).toContain("ሴፕቴምበር 12፣ 2023 እ.ኤ.አ");
    expect(values).toContain("ቅዱስ ሚካኤል");
    expect(values.some((value) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value))).toBe(false);
  });

  it("creates a genuine XLSX package and blocks empty exports", async () => {
    const bytes = await new Promise<Uint8Array>((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(reader.error);
      reader.onload = () => {
        if (!(reader.result instanceof ArrayBuffer)) return reject(new Error("Missing XLSX bytes"));
        resolve(new Uint8Array(reader.result));
      };
      reader.readAsArrayBuffer(reportBlob(report));
    });
    expect(Array.from(bytes.slice(0, 2))).toEqual([0x50, 0x4b]);
    expect(() => reportWorkbook({ ...report, rows: [] })).toThrow();
  });

  it("opens the print-to-PDF flow only for a report with rows", () => {
    const print = vi.fn();
    expect(triggerReportPrint(report, print)).toBe(true);
    expect(print).toHaveBeenCalledTimes(1);
    expect(triggerReportPrint({ ...report, rows: [] }, print)).toBe(false);
    expect(print).toHaveBeenCalledTimes(1);
  });

  it("stores last-sync timestamps separately for each tenant/user scope", () => {
    const a = "part4-school-a:user-a";
    const b = "part4-school-b:user-b";
    recordLastSync(a, "2026-12-07T14:00:00.000Z");
    expect(readLastSync(a)).toBe("2026-12-07T14:00:00.000Z");
    expect(readLastSync(b)).toBeNull();
    recordLastSync(b, "2026-12-07T15:00:00.000Z");
    expect(readLastSync(a)).toBe("2026-12-07T14:00:00.000Z");
    expect(readLastSync(null)).toBeNull();
  });

  it("counts only changes that still require synchronization", () => {
    const items = ["synced", "pending", "error", "conflict"].map((status, index) => ({ clientUuid: String(index), status } as SyncItem));
    expect(unsyncedCount(items)).toBe(3);
  });
});
