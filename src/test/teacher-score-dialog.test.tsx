import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { TeacherWorkspace } from "@/components/education/TeacherWorkspace";
import { useAuth } from "@/stores/auth";
import { useDb } from "@/stores/db";
import { useTenant } from "@/stores/tenant";
import { useSyncQueue } from "@/lib/sync-queue";
import { finalScore } from "@/lib/rules/education";
import { t } from "@/i18n";
import * as seed from "@/data/mock";
import type { User } from "@/types/models";

vi.mock("@/hooks/use-scoped-path", () => ({ useScopedPath: () => (path: string) => path }));

const e = t.phase2.education;
const actor: User = { id: "teacher", role: "teacher", username: "teacher", fullName: "መምህር", email: "", phone: "", active: true, failedLogins: 0, createdAt: "2026-01-01", tenantId: "school-baja", schoolSlug: "baja", classIds: ["c1"] };

beforeEach(() => {
  vi.restoreAllMocks(); localStorage.clear(); useAuth.getState().clear(); useSyncQueue.getState().reset();
  const school = useTenant.getState().getSchool("baja");
  const student = seed.students[0];
  if (!school || !student) throw new Error("Missing school/student fixture");
  useDb.getState().activateTenant(school);
  useDb.setState({
    users: [actor],
    teachers: [{ id: "t1", tenant_id: school.id, userId: actor.id, fullName: actor.fullName, code: "T1", phone: "", gender: "M", status: "active", classIds: ["c1"], levelKeys: [], joinDate: "2026-01-01" }],
    classes: [{ id: "c1", name: "ሕፃናት", level: "", academicYearId: "year", teacherIds: [actor.id], room: "", schedule: "", color: "brand" }],
    students: [{ ...student, id: "s1", fullName: "ሳሙኤል ታደሰ", tenantId: school.id, schoolSlug: school.slug, classId: "c1", status: "active", enrollments: [{ classId: "c1", academicYearId: "year", status: "enrolled" }] }],
    academicYears: [{ id: "year", name: "ዘመን", status: "active", startDate: "2026-01-01", endDate: "2027-01-01" }],
    lessonSchedules: [{ id: "l1", tenant_id: school.id, classId: "c1", academicYearId: "year", teacherId: "t1", subject: "ግዕዝ", day: "sun", start: "08:00", end: "09:00", room: "" }],
    assessments: [{ id: "a1", tenant_id: school.id, studentId: "s1", classId: "c1", academicYearId: "year", subject: "ግዕዝ", coursework: 30, exam: 50 }],
  });
  useAuth.getState().setSession(actor.id, "test-session", "baja");
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

function openRankedScore(keyboard = false) {
  render(<TeacherWorkspace />);
  expect(screen.queryByRole("heading", { name: e.enteredScores })).toBeNull();
  const row = screen.getAllByRole("row").find((candidate) => within(candidate).queryByText("ሳሙኤል ታደሰ"));
  if (!row) throw new Error("Missing primary ranked score row");
  if (keyboard) fireEvent.keyDown(row, { key: "Enter" });
  else fireEvent.click(row);
  return within(screen.getByRole("dialog"));
}

describe("teacher row-dialog score corrections", () => {
  it("opens existing values from a row and saves a correction without duplicating the assessment", async () => {
    const dialog = openRankedScore();
    expect(dialog.getByLabelText(e.student)).toHaveValue("s1");
    expect(dialog.getByLabelText(e.subject)).toHaveValue("ግዕዝ");
    expect(dialog.getByLabelText(e.coursework)).toHaveValue(30);
    expect(dialog.getByText(e.score100)).toBeInTheDocument();
    expect(dialog.getByText("80 / 100")).toBeInTheDocument();
    expect(dialog.getByText("30 / 40")).toBeInTheDocument();
    fireEvent.change(dialog.getByLabelText(e.coursework), { target: { value: "40" } });
    fireEvent.change(dialog.getByLabelText(e.exam), { target: { value: "55" } });
    fireEvent.click(dialog.getByRole("button", { name: t.finance.save }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    const saved = useDb.getState().assessments;
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ id: "a1", subject: "ግዕዝ", coursework: 40, exam: 55 });
    if (!saved[0]) throw new Error("Missing saved score");
    expect(finalScore(saved[0])).toBe(95);
  });

  it("opens by keyboard and cancels without changing marks", () => {
    const dialog = openRankedScore(true);
    fireEvent.change(dialog.getByLabelText(e.exam), { target: { value: "60" } });
    fireEvent.click(dialog.getByRole("button", { name: t.finance.cancel }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(useDb.getState().assessments[0]?.exam).toBe(50);
  });

  it("saves custom assessments offline on the same identity and replays once", async () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    const dialog = openRankedScore();
    fireEvent.change(dialog.getByLabelText(e.scoreMode), { target: { value: "custom" } });
    fireEvent.change(dialog.getByLabelText(e.itemMax), { target: { value: "20" } });
    fireEvent.change(dialog.getByLabelText(e.itemScore), { target: { value: "16" } });
    fireEvent.click(dialog.getByRole("button", { name: t.finance.save }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    const saved = useDb.getState().assessments[0];
    if (!saved) throw new Error("Missing offline score");
    expect(saved.id).toBe("a1");
    expect(finalScore(saved)).toBe(80);
    expect(saved.items?.[0]).toMatchObject({ score: 16, max: 20 });
    expect(useSyncQueue.getState().items[0]).toMatchObject({ tenant_id: "school-baja", school_slug: "baja", user_id: actor.id, sync_status: "pending" });
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
    expect(await useSyncQueue.getState().syncNow()).toEqual({ synced: 1, failed: 0 });
    expect(useDb.getState().assessments).toHaveLength(1);
  });

  it("rejects a correction after the session switches to a different school", async () => {
    const dialog = openRankedScore();
    useAuth.setState({ tenantSlug: "other-school" });
    fireEvent.change(dialog.getByLabelText(e.exam), { target: { value: "60" } });
    fireEvent.click(dialog.getByRole("button", { name: t.finance.save }));
    await waitFor(() => expect(dialog.getByRole("button", { name: t.finance.save })).toBeEnabled());
    expect(useDb.getState().assessments[0]?.exam).toBe(50);
    expect(useSyncQueue.getState().items).toHaveLength(0);
  });
});
