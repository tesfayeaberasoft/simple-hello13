import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("@/hooks/use-scoped-path", () => ({ useScopedPath: () => (to: string) => to }));
import { AnnouncementsPage } from "@/components/announcements/AnnouncementsPage";
import { TasksPage } from "@/components/tasks/TasksPage";
import { RecordEditor } from "@/components/phase3/RecordEditor";
import { announcementVisibleToUser } from "@/lib/rules/announcements";
import { announcementRecords, emptyRecord } from "@/lib/rules/phase3";
import { submitOrQueue, useSyncQueue } from "@/lib/sync-queue";
import { useAuth } from "@/stores/auth";
import { migrateDbData, useDb } from "@/stores/db";
import { migrateTenantState, useTenant } from "@/stores/tenant";
import { useUi } from "@/stores/ui";
import type { Announcement, SchoolClass, Student, Task, User } from "@/types/models";

const classRow = (id: string, name: string): SchoolClass => ({
  id,
  name,
  level: "",
  academicYearId: "year-1",
  teacherIds: [],
  room: "",
  schedule: "",
  color: "brand",
});

const scheduledRecord = (record: ReturnType<typeof emptyRecord>) => ({ ...record, date: "2026-12-06" });

const makeUser = (
  school: { id: string; slug: string },
  id: string,
  role: User["role"],
  extra: Partial<User> = {},
): User => ({
  id,
  username: id,
  fullName: id === "mez-head" ? "የመዝሙር ኃላፊ" : id === "comm-head" ? "የግንኙነት ኃላፊ" : id,
  email: "",
  phone: "",
  role,
  active: true,
  tenantId: school.id,
  schoolSlug: school.slug,
  failedLogins: 0,
  createdAt: "2026-12-01",
  ...extra,
});

function setupTenant(role: User["role"] = "mezmur_head") {
  const school = useTenant.getState().registerSchool({
    schoolName: "የሙከራ ሰንበት ትምህርት ቤት",
    slug: "target-test",
    location: "አዲስ አበባ",
    phone: "+251911000001",
    email: "",
    status: "active",
  });
  useDb.getState().activateTenant(school);
  const actor = makeUser(school, role === "communication_head" ? "comm-head" : "mez-head", role, {
    departmentId: role === "communication_head" ? "communication" : "mezmur",
  });
  const pupil = makeUser(school, "pupil-user", "student", { studentId: "pupil" });
  const outsidePupil = makeUser(school, "outside-user", "student", { studentId: "outside" });
  const students = [
    {
      id: "pupil",
      fullName: "ተማሪ አንድ",
      classId: "class-a",
      tenantId: school.id,
      schoolSlug: school.slug,
      status: "active",
    },
    {
      id: "outside",
      fullName: "ተማሪ ሁለት",
      classId: "class-b",
      tenantId: school.id,
      schoolSlug: school.slug,
      status: "active",
    },
  ] as unknown as Student[];
  useDb.setState({
    users: [actor, pupil, outsidePupil],
    students,
    classes: [classRow("class-a", "ሕፃናት ክፍል"), classRow("class-b", "ወጣቶች ክፍል")],
    departments: [
      {
        id: "mezmur",
        tenant_id: school.id,
        name: "መዝሙር",
        description: "",
        leaderName: actor.fullName,
        color: "brand",
        icon: "music",
      },
      {
        id: "communication",
        tenant_id: school.id,
        name: "ግንኙነት",
        description: "",
        leaderName: actor.fullName,
        color: "brand",
        icon: "megaphone",
      },
    ],
    phase3Records: [],
    announcements: [],
  });
  useAuth.getState().setSession(actor.id, "test-session", school.slug);
  return { school, actor, pupil, outsidePupil, students };
}

beforeEach(() => {
  useUi.getState().setCalendar("gc");
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  localStorage.clear();
  useAuth.getState().clear();
  useSyncQueue.getState().reset();
  useTenant.setState({ schools: migrateTenantState({}, 0).schools, activeSlug: null });
  useDb.getState().activateTenant(null);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("Mezmur practice class targeting", () => {
  it("removes coach/participant fields and saves a dynamic all-classes target", async () => {
    const { school, actor } = setupTenant();
    render(
      <RecordEditor
        initial={scheduledRecord(emptyRecord("practice", school.id, "practice-1", actor))}
        onClose={() => undefined}
      />,
    );
    expect(screen.queryByText("ኃላፊ / አሰልጣኝ")).toBeNull();
    expect(screen.queryByText("ተሳታፊዎች")).toBeNull();
    expect(screen.getByText("ለየትኞቹ ክፍል ነው?")).toBeTruthy();
    expect(screen.getByText("ሕፃናት ክፍል")).toBeTruthy();
    expect(screen.getByText("ወጣቶች ክፍል")).toBeTruthy();

    fireEvent.click(screen.getByRole("checkbox", { name: "ለሁሉም" }));
    fireEvent.change(screen.getByLabelText("ርዕስ"), { target: { value: "የክፍል መዝሙር ልምምድ" } });
    fireEvent.change(screen.getByLabelText("ቦታ"), { target: { value: "ዋና አዳራሽ" } });
    fireEvent.click(screen.getByRole("button", { name: "አስቀምጥ" }));

    await waitFor(() => expect(useDb.getState().phase3Records).toHaveLength(1));
    expect(useDb.getState().phase3Records[0]).toMatchObject({
      kind: "practice",
      tenant_id: school.id,
      targetType: "class",
      targetIds: ["class-a", "class-b"],
      ownerId: "",
      participantIds: [],
    });
  });

  it("shows a saved schedule only to its target class in the same school", () => {
    const { school, pupil, outsidePupil, students } = setupTenant();
    const schedule = {
      ...emptyRecord("practice", school.id, "practice-visible"),
      title: "የሕፃናት ክፍል ልምምድ",
      date: "2026-12-06",
      startTime: "09:00",
      endTime: "10:00",
      location: "ዋና አዳራሽ",
      targetType: "class" as const,
      targetIds: ["class-a"],
    };
    const foreignSchedule = {
      ...schedule,
      id: "foreign-schedule",
      tenant_id: "another-school",
      title: "የሌላ ትምህርት ቤት",
    };
    expect(
      announcementRecords(
        [schedule, foreignSchedule],
        pupil,
        students,
        [],
        school.id,
        "2026-12-01T12:00:00Z",
      ).map((row) => row.id),
    ).toEqual([schedule.id]);
    expect(
      announcementRecords(
        [schedule],
        outsidePupil,
        students,
        [],
        school.id,
        "2026-12-01T12:00:00Z",
      ),
    ).toEqual([]);

    useDb.setState({ phase3Records: [schedule, foreignSchedule] });
    useAuth.getState().setSession(pupil.id, "pupil-session", school.slug);
    const { unmount } = render(<AnnouncementsPage />);
    expect(screen.getByText(schedule.title)).toBeTruthy();
    expect(screen.queryByText(foreignSchedule.title)).toBeNull();
    unmount();

    useAuth.getState().setSession(outsidePupil.id, "outside-session", school.slug);
    render(<AnnouncementsPage />);
    expect(screen.queryByText(schedule.title)).toBeNull();
  });
});

describe("targeted communication and department announcements", () => {
  it("delivers a published communication message selected in its form and rejects another tenant", async () => {
    const { school, actor, pupil, outsidePupil, students } = setupTenant("communication_head");
    const draft = emptyRecord("message", school.id, "message-direct-user", actor);
    const editor = render(<RecordEditor initial={draft} onClose={() => undefined} />);
    fireEvent.change(screen.getByLabelText("ርዕስ"), { target: { value: "ለተመረጠው ተጠቃሚ ብቻ" } });
    fireEvent.change(screen.getByLabelText("ዝርዝር"), { target: { value: "ስብሰባው እሑድ ይካሄዳል።" } });
    fireEvent.change(screen.getByLabelText("ተቀባዮች"), { target: { value: "user" } });
    fireEvent.click(screen.getByRole("checkbox", { name: pupil.fullName }));
    fireEvent.change(screen.getByLabelText("ሁኔታ"), { target: { value: "published" } });
    fireEvent.click(screen.getByRole("button", { name: "አስቀምጥ" }));

    await waitFor(() => expect(useDb.getState().phase3Records).toHaveLength(1));
    const saved = useDb.getState().phase3Records[0]!;
    expect(saved).toMatchObject({
      tenant_id: school.id,
      targetType: "user",
      targetIds: [pupil.id],
      status: "published",
    });
    expect(
      announcementRecords([saved], pupil, students, [], school.id, new Date().toISOString()),
    ).toHaveLength(1);
    expect(
      announcementRecords([saved], outsidePupil, students, [], school.id, new Date().toISOString()),
    ).toEqual([]);
    expect(
      announcementRecords(
        [saved],
        { ...pupil, tenantId: "another-school", schoolSlug: "other" },
        students,
        [],
        school.id,
        new Date().toISOString(),
      ),
    ).toEqual([]);

    editor.unmount();
    act(() => useAuth.getState().setSession(pupil.id, "pupil-session", school.slug));
    const inbox = render(<AnnouncementsPage />);
    expect(screen.getByText(saved.title)).toBeTruthy();
    inbox.unmount();

    act(() => useAuth.getState().setSession(actor.id, "actor-session", school.slug));
    expect(
      useDb.getState().savePhase3({ ...saved, id: "foreign-message", tenant_id: "another-school" })
        .ok,
    ).toBe(false);
  });

  it("searches and keeps the selected student as an announcement recipient while offline", async () => {
    const { school, actor, pupil } = setupTenant("communication_head");
    const pupilName = useDb.getState().students.find((student) => student.id === pupil.studentId)!.fullName;
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    render(<AnnouncementsPage />);

    fireEvent.click(screen.getAllByRole("button", { name: "አትም" }).at(-1)!);
    fireEvent.change(screen.getByLabelText("ተቀባዮች"), { target: { value: "user" } });
    expect(screen.queryByRole("option", { name: "ተጠቃሚ" })).toBeNull();
    fireEvent.change(screen.getByLabelText("ተማሪ በስም፣ በኮድ ወይም በመለያ ስም ይፈልጉ"), { target: { value: pupilName } });
    fireEvent.click(screen.getByRole("checkbox", { name: pupilName }));
    fireEvent.change(screen.getByLabelText("ርዕስ"), { target: { value: "ለተመረጠው ተማሪ" } });
    fireEvent.change(screen.getByLabelText("ዝርዝር መግለጫ"), { target: { value: "የተመረጠው ተማሪ ተቀባይ ነው።" } });
    fireEvent.click(screen.getAllByRole("button", { name: "አትም" }).at(-1)!);

    await waitFor(() => expect(useDb.getState().announcements).toHaveLength(1));
    const announcement = useDb.getState().announcements[0]!;
    expect(announcement).toMatchObject({
      tenant_id: school.id,
      schoolSlug: school.slug,
      targetType: "user",
      targetIds: [pupil.studentId],
      authorId: actor.id,
    });
    expect(useSyncQueue.getState().items[0]).toMatchObject({
      tenant_id: school.id,
      school_slug: school.slug,
      payload: { kind: "announcement_save", data: { announcement } },
    });
    expect(announcementVisibleToUser(announcement, pupil, useDb.getState().students, useDb.getState().classes, school.id, school.slug)).toBe(true);

    vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
    await act(async () => {
      expect(await useSyncQueue.getState().syncNow()).toEqual({ synced: 1, failed: 0 });
    });
    expect(useDb.getState().announcements).toContainEqual(announcement);
    fireEvent.click(screen.getByRole("button", { name: /የላክኋቸው/ }));
    expect(screen.getByText(announcement.title)).toBeTruthy();
  });

  it("lets department heads choose individual recipients from their school only", async () => {
    const { actor, pupil, school } = setupTenant("mezmur_head");
    const pupilName = useDb.getState().students.find((student) => student.id === pupil.studentId)!.fullName;
    render(<AnnouncementsPage />);
    fireEvent.click(screen.getAllByRole("button", { name: "አትም" }).at(-1)!);
    fireEvent.change(screen.getByLabelText("ተቀባዮች"), { target: { value: "user" } });
    fireEvent.click(screen.getByRole("checkbox", { name: pupilName }));
    fireEvent.change(screen.getByLabelText("ርዕስ"), { target: { value: "ለተመረጠው ተቀባይ" } });
    fireEvent.change(screen.getByLabelText("ዝርዝር መግለጫ"), { target: { value: "የመምሪያ መልዕክት" } });
    fireEvent.click(screen.getAllByRole("button", { name: "አትም" }).at(-1)!);

    await waitFor(() => expect(useDb.getState().announcements).toHaveLength(1));
    const announcement = useDb.getState().announcements[0]!;
    expect(announcement).toMatchObject({
      tenant_id: school.id,
      schoolSlug: school.slug,
      targetType: "user",
      targetIds: [pupil.studentId],
      authorId: actor.id,
    });
    expect(announcementVisibleToUser(announcement, pupil, [], [], school.id, school.slug)).toBe(
      true,
    );
    expect(
      announcementVisibleToUser(
        announcement,
        { ...pupil, tenantId: "another-school", schoolSlug: "other" },
        [],
        [],
        school.id,
        school.slug,
      ),
    ).toBe(false);
  });

  it("separates sent and received tabs without exposing another tenant and summarizes sent recipients", async () => {
    const { school, actor, pupil } = setupTenant("mezmur_head");
    const received: Announcement = {
      id: "received-message",
      tenant_id: school.id,
      schoolSlug: school.slug,
      title: "ከሰብሳቢው የደረሰ",
      body: "ለመምሪያው የተላከ",
      priority: "normal",
      targetType: "department",
      targetIds: ["mezmur"],
      authorId: "chairperson",
      authorName: "ሰብሳቢ",
      createdAt: "2026-12-01T10:00:00.000Z",
      readBy: [],
    };
    const sent: Announcement = {
      ...received,
      id: "sent-message",
      title: "የላክኩት ማስታወቂያ",
      targetType: "user",
      targetIds: [pupil.id],
      authorId: actor.id,
      authorName: actor.fullName,
      createdAt: "2026-12-01T11:00:00.000Z",
      readBy: [actor.id],
    };
    const broadcast: Announcement = { ...sent, id: "sent-broadcast", title: "የራሴ ማስታወቂያ", targetType: "all", targetIds: [], createdAt: "2026-12-01T10:30:00.000Z" };
    const foreign = { ...received, id: "foreign-message", tenant_id: "another-school", schoolSlug: "other", title: "የሌላ ትምህርት ቤት" };
    useDb.setState({ announcements: [received, sent, broadcast, foreign] });

    render(<AnnouncementsPage />);
    expect(screen.getByRole("button", { name: /የደረሱኝ/ }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByText(received.title)).toBeTruthy();
    const primaryTabs = screen.getByTestId("announcement-primary-tabs");
    const filters = screen.getByTestId("announcement-filters");
    expect(primaryTabs.compareDocumentPosition(filters) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole("button", { name: "ሁሉም" })).toHaveClass("h-8", "bg-slate-950");
    expect(screen.getByRole("button", { name: "ያልተነበበ" })).toHaveClass("h-8", "bg-slate-200");
    expect(screen.getByTestId("announcement-publish")).toHaveClass("bg-emerald-600");
    expect(screen.queryByText("የተላከ")).toBeNull();
    expect(screen.queryByText("የደረሰ")).toBeNull();
    expect(screen.queryByText(sent.title)).toBeNull();
    expect(screen.queryByText(broadcast.title)).toBeNull();
    expect(screen.queryByText(foreign.title)).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /የላክኋቸው/ }));
    expect(screen.getByText(sent.title)).toBeTruthy();
    expect(screen.getByText(broadcast.title)).toBeTruthy();
    expect(screen.queryByText(received.title)).toBeNull();
    const searchBox = screen.getByLabelText("ማስታወቂያ በርዕስ ወይም በይዘት ይፈልጉ");
    fireEvent.change(searchBox, { target: { value: "የራሴ" } });
    expect(screen.getByText(broadcast.title)).toBeTruthy();
    expect(screen.queryByText(sent.title)).toBeNull();
    fireEvent.change(searchBox, { target: { value: "የማይገኝ-ቃል" } });
    expect(screen.getByText("እዚህ ምንም ማስታወቂያ የለም")).toBeTruthy();
    fireEvent.change(searchBox, { target: { value: "" } });
    fireEvent.click(screen.getByText(sent.title));
    expect(screen.getByText(pupil.fullName)).toBeTruthy();
  });

  it("lets the development head publish to selected recipients within the active school", async () => {
    const { school, pupil } = setupTenant("mezmur_head");
    const pupilName = useDb.getState().students.find((student) => student.id === pupil.studentId)!.fullName;
    const developmentHead = makeUser(school, "development-head", "development_head", {
      fullName: "የልማት ክፍል ኃላፊ",
      departmentId: "development",
    });
    const foreignUser = makeUser(
      { id: "another-school", slug: "another-school" },
      "foreign-user",
      "student",
      { fullName: "የሌላ ትምህርት ቤት ተማሪ" },
    );
    useDb.setState({
      users: [...useDb.getState().users, developmentHead, foreignUser],
      departments: [
        ...useDb.getState().departments,
        {
          id: "development",
          tenant_id: school.id,
          name: "ልማት",
          description: "",
          leaderName: developmentHead.fullName,
          color: "brand",
          icon: "trending-up",
        },
      ],
    });
    act(() => useAuth.getState().setSession(developmentHead.id, "development-session", school.slug));

    render(<AnnouncementsPage />);
    fireEvent.click(screen.getByTestId("announcement-publish"));
    expect(screen.getByLabelText("ተቀባዮች")).toBeTruthy();
    expect(screen.queryByText(foreignUser.fullName)).toBeNull();
    fireEvent.change(screen.getByLabelText("ተቀባዮች"), { target: { value: "user" } });
    fireEvent.click(screen.getByRole("checkbox", { name: pupilName }));
    fireEvent.change(screen.getByLabelText("ርዕስ"), { target: { value: "የልማት ማስታወቂያ" } });
    fireEvent.change(screen.getByLabelText("ዝርዝር መግለጫ"), { target: { value: "ለተመረጠው ተቀባይ ብቻ" } });
    fireEvent.click(screen.getAllByRole("button", { name: "አትም" }).at(-1)!);

    await waitFor(() => expect(useDb.getState().announcements).toHaveLength(1));
    expect(useDb.getState().announcements[0]).toMatchObject({
      tenant_id: school.id,
      schoolSlug: school.slug,
      authorId: developmentHead.id,
      targetType: "user",
      targetIds: [pupil.studentId],
    });
  });

  it("keeps targeted announcement data in the scoped offline queue and replays it once", async () => {
    const { school, actor, pupil } = setupTenant("mezmur_head");
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    const announcement: Announcement = {
      id: "offline-targeted-announcement",
      tenant_id: school.id,
      schoolSlug: school.slug,
      title: "ከመስመር ውጭ ማስታወቂያ",
      body: "ለተመረጡት ተቀባዮች ይደርሳል።",
      priority: "normal",
      targetType: "user",
      targetIds: [pupil.id],
      authorId: actor.id,
      authorName: actor.fullName,
      createdAt: new Date().toISOString(),
      readBy: [actor.id],
    };
    const result = await submitOrQueue(
      { kind: "announcement_save", data: { announcement } },
      announcement.title,
    );
    expect(result).toEqual({ ok: true, queued: true });
    expect(useDb.getState().announcements).toContainEqual(announcement);
    expect(useSyncQueue.getState().items[0]).toMatchObject({
      tenant_id: school.id,
      school_slug: school.slug,
      user_id: actor.id,
      payload: { kind: "announcement_save", data: { announcement } },
    });

    vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
    expect(await useSyncQueue.getState().syncNow()).toEqual({ synced: 1, failed: 0 });
    expect(useDb.getState().announcements.filter((row) => row.id === announcement.id)).toHaveLength(
      1,
    );
  });
});

describe("arts event participant announcements", () => {
  it("migrates legacy school students into the picker and delivers the saved announcement", async () => {
    const { school, actor, pupil } = setupTenant("arts_head");
    const pupilRecord = useDb.getState().students.find((student) => student.id === pupil.studentId)!;
    const legacyStudent = { ...pupilRecord };
    delete legacyStudent.tenantId;
    delete legacyStudent.schoolSlug;
    const migrated = migrateDbData(
      { ...useDb.getState(), students: [legacyStudent] },
      12,
      school.slug,
    );
    useDb.setState({ students: migrated.students });

    render(
      <RecordEditor
        initial={scheduledRecord(emptyRecord("program", school.id, "legacy-student-event", actor))}
        onClose={() => undefined}
      />,
    );
    const studentCheckbox = screen.getByRole("checkbox", { name: new RegExp(pupilRecord.fullName) });
    expect(studentCheckbox).toBeTruthy();
    fireEvent.click(studentCheckbox);
    fireEvent.change(screen.getByLabelText("ርዕስ"), { target: { value: "የተማሪ ዝግጅት" } });
    fireEvent.change(screen.getByLabelText("ቦታ"), { target: { value: "ዋና አዳራሽ" } });
    fireEvent.click(screen.getByRole("button", { name: "አስቀምጥ" }));

    await waitFor(() => expect(useDb.getState().announcements).toHaveLength(1));
    const announcement = useDb.getState().announcements[0]!;
    expect(migrated.students[0]).toMatchObject({ tenantId: school.id, schoolSlug: school.slug });
    expect(announcement.targetIds).toEqual([pupil.studentId]);
    expect(
      announcementVisibleToUser(
        announcement,
        pupil,
        useDb.getState().students,
        useDb.getState().classes,
        school.id,
        school.slug,
      ),
    ).toBe(true);

    act(() => useAuth.getState().setSession(pupil.id, "legacy-pupil-session", school.slug));
    render(<AnnouncementsPage />);
    expect(screen.getByText(announcement.title)).toBeTruthy();
  });

  it("searches students, teachers, and office leaders and announces only to selected people in the active school", async () => {
    const { school, actor, pupil, outsidePupil } = setupTenant("arts_head");
    const teacher = makeUser(school, "teacher-user", "teacher", { fullName: "መምህር አንድ" });
    const officeLeader = makeUser(school, "office-leader", "secretary", { fullName: "የጽሕፈት ኃላፊ" });
    const unselectedUser = makeUser(school, "unselected-user", "student", { fullName: "ያልተመረጠ ተማሪ" });
    const pupilRecord = useDb.getState().students.find((student) => student.id === pupil.studentId)!;
    const leaderRecord = useDb.getState().students.find((student) => student.id === outsidePupil.studentId)!;
    const foreignStudent = { ...leaderRecord, id: "foreign-student", tenantId: "another-school", schoolSlug: "other-school", fullName: "የሌላ ትምህርት ቤት" };
    const unscopedStudent = { ...pupilRecord, id: "unscoped-student", fullName: "ያልተመዘገበ ተማሪ" };
    delete unscopedStudent.schoolSlug;
    const foreignUser = makeUser({ id: "another-school", slug: "other-school" }, "foreign-user", "teacher", { fullName: "የሌላ ትምህርት ቤት መምህር" });
    useDb.setState({
      users: [...useDb.getState().users, teacher, officeLeader, unselectedUser, foreignUser],
      students: [...useDb.getState().students, foreignStudent, unscopedStudent],
      teachers: [{ id: "teacher-record", tenant_id: school.id, code: "T-1", fullName: teacher.fullName, phone: "", gender: "M", status: "active", classIds: ["class-a"], userId: teacher.id, joinDate: "2026-01-01" }],
      roleHolders: [{ id: "chair-holder", tenant_id: school.id, studentId: outsidePupil.studentId!, roleTitle: "ሰብሳቢ", meetingsHeld: 0, meetingsAttended: 0, since: "2026-01-01" }],
    });

    render(<RecordEditor initial={scheduledRecord(emptyRecord("program", school.id, "arts-event-1", actor))} onClose={() => undefined} />);
    expect(screen.getByText("ለዝግጅቱ የሚሳተፉ ሰዎች ምረጥ")).toBeTruthy();
    expect(screen.queryByText("ኃላፊ / አሰልጣኝ")).toBeNull();
    expect(screen.queryByText("ተሳታፊዎች")).toBeNull();
    expect(screen.queryByText(foreignStudent.fullName)).toBeNull();
    expect(screen.queryByText(unscopedStudent.fullName)).toBeNull();
    expect(screen.queryByText(foreignUser.fullName)).toBeNull();
    expect(screen.getAllByText("ተማሪ")).toHaveLength(1);
    expect(screen.getByText("ሕፃናት ክፍል")).toBeTruthy();

    const search = screen.getByRole("textbox", { name: "ሰርች" });
    fireEvent.change(search, { target: { value: "ሕፃናት" } });
    fireEvent.click(screen.getByRole("checkbox", { name: new RegExp(pupilRecord.fullName) }));
    fireEvent.change(search, { target: { value: "መምህር" } });
    fireEvent.click(screen.getByRole("checkbox", { name: new RegExp(teacher.fullName) }));
    fireEvent.change(search, { target: { value: officeLeader.fullName } });
    fireEvent.click(screen.getByRole("checkbox", { name: new RegExp(officeLeader.fullName) }));
    fireEvent.change(search, { target: { value: "ሰብሳቢ" } });
    fireEvent.click(screen.getByRole("checkbox", { name: new RegExp(leaderRecord.fullName) }));
    fireEvent.change(search, { target: { value: "" } });
    fireEvent.change(screen.getByLabelText("ርዕስ"), { target: { value: "የኪነ ጥበብ ዝግጅት" } });
    fireEvent.change(screen.getByLabelText("ቦታ"), { target: { value: "ዋና አዳራሽ" } });
    fireEvent.change(screen.getByLabelText("ዝርዝር"), { target: { value: "የተመረጡ ተሳታፊዎች ብቻ" } });
    fireEvent.click(screen.getByRole("button", { name: "አስቀምጥ" }));

    await waitFor(() => expect(useDb.getState().announcements).toHaveLength(1));
    const event = useDb.getState().phase3Records.find((record) => record.id === "arts-event-1");
    const announcement = useDb.getState().announcements[0]!;
    expect(event).toMatchObject({ kind: "program", ownerId: "", participantIds: [pupil.studentId, teacher.id, officeLeader.id, outsidePupil.studentId] });
    expect(announcement).toMatchObject({ tenant_id: school.id, schoolSlug: school.slug, targetType: "user", targetIds: [pupil.studentId, teacher.id, officeLeader.id, outsidePupil.studentId] });
    expect(announcementVisibleToUser(announcement, pupil, useDb.getState().students, useDb.getState().classes, school.id, school.slug)).toBe(true);
    expect(announcementVisibleToUser(announcement, teacher, useDb.getState().students, useDb.getState().classes, school.id, school.slug)).toBe(true);
    expect(announcementVisibleToUser(announcement, officeLeader, useDb.getState().students, useDb.getState().classes, school.id, school.slug)).toBe(true);
    expect(announcementVisibleToUser(announcement, unselectedUser, useDb.getState().students, useDb.getState().classes, school.id, school.slug)).toBe(false);
    expect(announcementVisibleToUser(announcement, foreignUser, useDb.getState().students, useDb.getState().classes, school.id, school.slug)).toBe(false);

    act(() => useAuth.getState().setSession(pupil.id, "participant-session", school.slug));
    const participantInbox = render(<AnnouncementsPage />);
    expect(screen.getByText(announcement.title)).toBeTruthy();
    participantInbox.unmount();
    act(() => useAuth.getState().setSession(unselectedUser.id, "unselected-session", school.slug));
    render(<AnnouncementsPage />);
    expect(screen.queryByText(announcement.title)).toBeNull();
  });

  it("selects development head and chairperson once and delivers offline notifications only within the tenant", async () => {
    const { school, actor } = setupTenant("arts_head");
    const developmentHead = makeUser(school, "development-head", "development_head", {
      fullName: "የልማት ክፍል ኃላፊ",
      departmentId: "development",
    });
    const chairperson = makeUser(school, "chairperson", "school_manager", { fullName: "ሰብሳቢ" });
    const foreignDevelopmentHead = makeUser(
      { id: "another-school", slug: "another-school" },
      "foreign-development-head",
      "development_head",
      { fullName: "የሌላ ትምህርት ቤት የልማት ኃላፊ" },
    );
    useDb.setState({ users: [...useDb.getState().users, developmentHead, chairperson, foreignDevelopmentHead] });
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);

    render(<RecordEditor initial={scheduledRecord(emptyRecord("program", school.id, "leaders-offline-event", actor))} onClose={() => undefined} />);
    const search = screen.getByRole("textbox", { name: "ሰርች" });
    fireEvent.change(search, { target: { value: "የልማት ክፍል ኃላፊ" } });
    expect(screen.getAllByText("የልማት ክፍል ኃላፊ")).toHaveLength(2);
    expect(screen.queryByText(foreignDevelopmentHead.fullName)).toBeNull();
    const developmentCheckbox = screen.getByRole("checkbox", { name: new RegExp(developmentHead.fullName) });
    expect(screen.getAllByRole("checkbox", { name: new RegExp(developmentHead.fullName) })).toHaveLength(1);
    fireEvent.click(developmentCheckbox);

    fireEvent.change(search, { target: { value: "ሰብሳቢ" } });
    expect(screen.getByText("ሰብሳቢ")).toBeTruthy();
    const chairCheckbox = screen.getByRole("checkbox", { name: new RegExp(chairperson.fullName) });
    expect(screen.getAllByRole("checkbox", { name: new RegExp(chairperson.fullName) })).toHaveLength(1);
    fireEvent.click(chairCheckbox);

    fireEvent.change(search, { target: { value: "" } });
    fireEvent.change(screen.getByLabelText("ርዕስ"), { target: { value: "የመሪዎች ዝግጅት" } });
    fireEvent.change(screen.getByLabelText("ቦታ"), { target: { value: "ዋና አዳራሽ" } });
    fireEvent.click(screen.getByRole("button", { name: "አስቀምጥ" }));

    await waitFor(() => expect(useSyncQueue.getState().items.map((item) => item.kind).sort()).toEqual(["announcement_save", "phase3_save"]));
    const announcement = useDb.getState().announcements[0]!;
    expect(announcement).toMatchObject({
      tenant_id: school.id,
      schoolSlug: school.slug,
      targetType: "user",
      targetIds: [developmentHead.id, chairperson.id],
    });
    expect(announcementVisibleToUser(announcement, developmentHead, useDb.getState().students, useDb.getState().classes, school.id, school.slug)).toBe(true);
    expect(announcementVisibleToUser(announcement, chairperson, useDb.getState().students, useDb.getState().classes, school.id, school.slug)).toBe(true);
    expect(announcementVisibleToUser(announcement, foreignDevelopmentHead, useDb.getState().students, useDb.getState().classes, school.id, school.slug)).toBe(false);
    expect(useSyncQueue.getState().items.find((item) => item.kind === "announcement_save")).toMatchObject({
      tenant_id: school.id,
      school_slug: school.slug,
      payload: { kind: "announcement_save", data: { announcement: { targetIds: [developmentHead.id, chairperson.id] } } },
    });

    vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
    await act(async () => {
      expect(await useSyncQueue.getState().syncNow()).toEqual({ synced: 2, failed: 0 });
    });
    act(() => useAuth.getState().setSession(developmentHead.id, "development-head-session", school.slug));
    const developmentInbox = render(<AnnouncementsPage />);
    expect(screen.getByText("የመሪዎች ዝግጅት")).toBeTruthy();
    developmentInbox.unmount();
    act(() => useAuth.getState().setSession(chairperson.id, "chairperson-session", school.slug));
    render(<AnnouncementsPage />);
    expect(screen.getByText("የመሪዎች ዝግጅት")).toBeTruthy();
  });

  it("edits an existing Arts event with hydrated participants and keeps the offline save tenant-scoped", async () => {
    const { school, actor, pupil, outsidePupil } = setupTenant("arts_head");
    const pupilRecord = useDb.getState().students.find((student) => student.id === pupil.studentId)!;
    const outsideRecord = useDb.getState().students.find((student) => student.id === outsidePupil.studentId)!;
    const existing = {
      ...emptyRecord("program", school.id, "existing-arts-event", actor),
      title: "የቀድሞ ዝግጅት",
      date: "2026-12-06",
      location: "ዋና አዳራሽ",
      participantIds: [pupilRecord.id, pupilRecord.id],
    };
    const foreign = { ...existing, id: "other-tenant-event", tenant_id: "another-school", title: "የሌላ ትምህርት ቤት ዝግጅት" };
    const previousAnnouncement: Announcement = {
      id: "existing-arts-announcement",
      tenant_id: school.id,
      schoolSlug: school.slug,
      eventId: existing.id,
      title: "የቀድሞ ዝግጅት",
      body: "ቀድሞ የተላከ ማስታወቂያ",
      priority: "normal",
      targetType: "user",
      targetIds: [pupilRecord.id],
      authorId: actor.id,
      authorName: actor.fullName,
      createdAt: "2026-12-01",
      readBy: [pupil.id],
    };
    useDb.setState({ phase3Records: [existing, foreign], announcements: [previousAnnouncement] });
    const onlineStatus = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);

    render(<RecordEditor initial={existing} onClose={() => undefined} />);
    const selectedParticipant = screen.getByRole("checkbox", { name: new RegExp(pupilRecord.fullName) });
    expect(selectedParticipant.getAttribute("aria-checked")).toBe("true");
    fireEvent.click(screen.getByRole("checkbox", { name: new RegExp(outsideRecord.fullName) }));
    fireEvent.change(screen.getByLabelText("ርዕስ"), { target: { value: "የተሻሻለ ዝግጅት" } });
    fireEvent.click(screen.getByRole("button", { name: "አስቀምጥ" }));

    await waitFor(() => expect(useSyncQueue.getState().items.map((item) => item.kind).sort()).toEqual(["announcement_save", "phase3_save"]));
    expect(useDb.getState().announcements).toHaveLength(2);
    expect(useDb.getState().announcements.find((announcement) => announcement.id === previousAnnouncement.id)).toEqual(previousAnnouncement);
    const addedAnnouncement = useDb.getState().announcements.find((announcement) => announcement.id !== previousAnnouncement.id)!;
    expect(addedAnnouncement).toMatchObject({ eventId: existing.id, tenant_id: school.id, schoolSlug: school.slug, targetType: "user", targetIds: [outsideRecord.id] });
    expect(announcementVisibleToUser(addedAnnouncement, outsidePupil, useDb.getState().students, useDb.getState().classes, school.id, school.slug)).toBe(true);
    expect(announcementVisibleToUser(addedAnnouncement, pupil, useDb.getState().students, useDb.getState().classes, school.id, school.slug)).toBe(false);
    expect(announcementVisibleToUser(addedAnnouncement, makeUser({ id: "another-school", slug: "another-school" }, "foreign-user", "student"), useDb.getState().students, useDb.getState().classes, school.id, school.slug)).toBe(false);
    expect(useDb.getState().phase3Records.find((record) => record.id === existing.id)).toMatchObject({
      tenant_id: school.id,
      participantIds: [pupilRecord.id, outsideRecord.id],
      title: "የተሻሻለ ዝግጅት",
    });
    expect(useDb.getState().phase3Records.find((record) => record.id === foreign.id)).toEqual(foreign);
    expect(useSyncQueue.getState().items.find((item) => item.kind === "phase3_save")).toMatchObject({
      kind: "phase3_save",
      tenant_id: school.id,
      school_slug: school.slug,
      payload: { kind: "phase3_save", data: { record: { tenant_id: school.id, participantIds: [pupilRecord.id, outsideRecord.id] } } },
    });

    onlineStatus.mockReturnValue(true);
    await act(async () => {
      expect(await useSyncQueue.getState().syncNow()).toEqual({ synced: 2, failed: 0 });
    });
    expect(useSyncQueue.getState().items.every((item) => item.status === "synced")).toBe(true);
    expect(useDb.getState().announcements.find((announcement) => announcement.id === previousAnnouncement.id)).toEqual(previousAnnouncement);

    act(() => useAuth.getState().setSession(outsidePupil.id, "new-participant-session", school.slug));
    const participantInbox = render(<AnnouncementsPage />);
    expect(screen.getByText("የተሻሻለ ዝግጅት")).toBeTruthy();
    participantInbox.unmount();
  });

  it("queues both the event and its private recipient list while offline", async () => {
    const { school, actor, pupil } = setupTenant("arts_head");
    const pupilRecord = useDb.getState().students.find((student) => student.id === pupil.studentId)!;
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    render(<RecordEditor initial={scheduledRecord(emptyRecord("program", school.id, "offline-arts-event", actor))} onClose={() => undefined} />);
    fireEvent.click(screen.getByRole("checkbox", { name: new RegExp(pupilRecord.fullName) }));
    fireEvent.change(screen.getByLabelText("ርዕስ"), { target: { value: "ከመስመር ውጭ ዝግጅት" } });
    fireEvent.change(screen.getByLabelText("ቦታ"), { target: { value: "ዋና አዳራሽ" } });
    fireEvent.click(screen.getByRole("button", { name: "አስቀምጥ" }));

    await waitFor(() => expect(useDb.getState().announcements).toHaveLength(1));
    expect(useDb.getState().phase3Records.some((record) => record.id === "offline-arts-event")).toBe(true);
    expect(useDb.getState().announcements[0]).toMatchObject({ tenant_id: school.id, schoolSlug: school.slug, targetType: "user", targetIds: [pupil.studentId] });
    expect(useSyncQueue.getState().items.map((item) => item.kind)).toEqual(["announcement_save", "phase3_save"]);
  });
});

describe("active student leadership announcements and department tasks", () => {
  const leadershipFixtures = () => {
    const context = setupTenant("mezmur_head");
    const { school, pupil } = context;
    const chairperson = makeUser(school, "chairperson", "school_manager", { fullName: "ሰብሳቢ" });
    const communication = {
      ...useDb.getState().departments.find((department) => department.id === "communication")!,
      standardKey: "communication",
    };
    const holder = {
      id: "active-communication-leader",
      tenant_id: school.id,
      studentId: pupil.studentId!,
      departmentId: communication.id,
      roleTitle: "የግንኙነት ኃላፊ",
      meetingsHeld: 0,
      meetingsAttended: 0,
      status: "active" as const,
      since: "2026-01-01",
    };
    const announcement: Announcement = {
      id: "leadership-department-announcement",
      tenant_id: school.id,
      schoolSlug: school.slug,
      title: "ለግንኙነት ኃላፊ የደረሰ",
      body: "የክፍሉ ስብሰባ ይካሄዳል።",
      priority: "normal",
      targetType: "department",
      targetIds: [communication.id],
      authorId: chairperson.id,
      authorName: chairperson.fullName,
      createdAt: "2026-12-01T10:00:00.000Z",
      readBy: [],
    };
    const message = {
      ...emptyRecord("message", school.id, "leadership-phase3-message", chairperson),
      title: "የግንኙነት መልዕክት",
      body: "ለንቁ ኃላፊዎች ብቻ።",
      status: "published" as const,
      targetType: "department" as const,
      targetIds: [communication.id],
    };
    const task: Task = {
      id: "chairperson-department-task",
      title: "የግንኙነት ሪፖርት አዘጋጅ",
      description: "ከሰብሳቢው የተመደበ ተግባር",
      assigneeName: communication.name,
      departmentId: communication.id,
      dueDate: "2026-12-10",
      status: "Pending",
      priority: "normal",
      createdAt: "2026-12-01",
    };
    useDb.setState({
      users: [...useDb.getState().users, chairperson],
      departments: [...useDb.getState().departments.filter((department) => department.id !== communication.id), communication],
      roleHolders: [holder],
      leadershipAssignments: [],
      announcements: [announcement],
      phase3Records: [message],
      tasks: [task],
    });
    act(() => useAuth.getState().setSession(pupil.id, "leadership-student-session", school.slug));
    return { ...context, communication, holder, announcement, message, task };
  };

  it("shows active leadership messages in department management and surfaces chairperson tasks", async () => {
    const { school, pupil, communication, announcement, message, task } = leadershipFixtures();
    const inbox = render(<AnnouncementsPage departmentId={communication.id} />);
    expect(screen.getByText(announcement.title)).toBeTruthy();
    expect(screen.getByText(message.title)).toBeTruthy();
    expect(screen.getByTestId("announcement-publish")).toBeTruthy();

    fireEvent.click(screen.getByText(announcement.title));
    fireEvent.click(screen.getByRole("button", { name: "አንብቤያለሁ" }));
    await waitFor(() => expect(useDb.getState().announcements.find((row) => row.id === announcement.id)?.readBy).toContain(pupil.id));

    const draft: Announcement = {
      ...announcement,
      id: "student-leader-announcement",
      authorId: pupil.id,
      targetIds: [communication.id],
    };
    expect(useDb.getState().validateAnnouncement(draft).ok).toBe(true);
    expect(useDb.getState().validateAnnouncement({ ...draft, targetIds: ["mezmur"] }).ok).toBe(false);
    inbox.unmount();

    render(<TasksPage />);
    expect(screen.getByText(task.title)).toBeTruthy();
    fireEvent.click(screen.getByText(task.title));
    expect(screen.getByLabelText("ሁኔታ")).not.toBeDisabled();
    expect(screen.getByText(task.description)).toBeTruthy();
    expect(useDb.getState().users.find((user) => user.id === pupil.id)?.role).toBe("student");
    expect(school.slug).toBe("target-test");
  });

  it("excludes ended canonical assignments from announcements, tasks, reading and sending", () => {
    const { school, pupil, holder, announcement, task } = leadershipFixtures();
    useDb.setState({
      leadershipAssignments: [{
        id: "ended-canonical-assignment",
        tenant_id: school.id,
        studentId: pupil.studentId!,
        departmentId: holder.departmentId,
        positionId: "communication-position",
        startDate: holder.since,
        endDate: "2026-11-30",
        status: "completed",
      }],
    });
    render(<AnnouncementsPage departmentId={holder.departmentId} />);
    expect(screen.queryByText(announcement.title)).toBeNull();
    expect(screen.queryByTestId("announcement-publish")).toBeNull();
    expect(useDb.getState().markAnnouncementRead(announcement.id).ok).toBe(false);
    expect(useDb.getState().validateAnnouncement({ ...announcement, id: "ended-leader-send", authorId: pupil.id }).ok).toBe(false);
    cleanup();

    render(<TasksPage />);
    expect(screen.queryByText(task.title)).toBeNull();
  });
});

describe("student leader department announcement workspaces", () => {
  const workspaceFixtures = (key: "communication" | "arts" | "mezmur" | "development") => {
    const context = setupTenant("mezmur_head");
    const { school, pupil } = context;
    const department = {
      id: `department-${key}`,
      standardKey: key,
      tenant_id: school.id,
      name: key,
      description: "",
      leaderName: pupil.fullName,
      color: "brand",
      icon: "megaphone",
      active: true,
    };
    const holder = {
      id: `active-${key}-leader`,
      tenant_id: school.id,
      studentId: pupil.studentId!,
      departmentId: department.id,
      roleTitle: "ኃላፊ",
      meetingsHeld: 0,
      meetingsAttended: 0,
      status: "active" as const,
      since: "2026-01-01",
    };
    const base: Announcement = {
      id: "base",
      tenant_id: school.id,
      schoolSlug: school.slug,
      title: "ማስታወቂያ",
      body: "ዝርዝር",
      priority: "normal",
      targetType: "department",
      targetIds: [department.id],
      authorId: "chairperson",
      authorName: "ሰብሳቢ",
      createdAt: "2026-12-01T10:00:00.000Z",
      readBy: [],
    };
    const studentMessage: Announcement = {
      ...base,
      id: `${key}-student-only`,
      title: "ለተማሪው ብቻ",
      targetType: "user",
      targetIds: [pupil.studentId!],
    };
    const unreadLeadership: Announcement = { ...base, id: `${key}-leadership-unread`, title: "ያልተነበበ የክፍል መልዕክት" };
    const readLeadership: Announcement = {
      ...base,
      id: `${key}-leadership-read`,
      title: "የተነበበ የክፍል መልዕክት",
      readBy: [pupil.id],
    };
    const sentMessage: Announcement = {
      ...base,
      id: `${key}-sent`,
      title: "ኃላፊው የላከው",
      targetType: "user",
      targetIds: [pupil.studentId!],
      authorId: pupil.id,
      authorName: pupil.fullName,
      readBy: [pupil.id],
    };
    useDb.setState({
      departments: [department],
      roleHolders: [holder],
      leadershipAssignments: [],
      leadershipPositions: [],
      leadershipPolicies: [],
      announcements: [studentMessage, unreadLeadership, readLeadership, sentMessage],
      phase3Records: [],
    });
    act(() => useAuth.getState().setSession(pupil.id, `${key}-leader-session`, school.slug));
    return { ...context, department, holder, studentMessage, unreadLeadership, readLeadership, sentMessage };
  };

  it.each(["communication", "arts", "mezmur", "development"] as const)("%s shows department tabs, read filters and publishing", key => {
    const { department, studentMessage, unreadLeadership, readLeadership, sentMessage } = workspaceFixtures(key);
    render(<AnnouncementsPage departmentId={department.id} />);
    expect(screen.getByRole("button", { name: /የተላከልኝ/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /የላኳቸው/ })).toBeTruthy();
    expect(screen.getByTestId("announcement-publish")).toHaveTextContent("አትም");
    expect(screen.getByText(unreadLeadership.title)).toBeTruthy();
    expect(screen.getByText(readLeadership.title)).toBeTruthy();
    expect(screen.queryByText(studentMessage.title)).toBeNull();
    expect(screen.queryByText(sentMessage.title)).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "የተነበበ" }));
    expect(screen.queryByText(unreadLeadership.title)).toBeNull();
    expect(screen.getByText(readLeadership.title)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "ያልተነበበ" }));
    expect(screen.getByText(unreadLeadership.title)).toBeTruthy();
    expect(screen.queryByText(readLeadership.title)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "ሁሉም" }));
    fireEvent.click(screen.getByRole("button", { name: /የላኳቸው/ }));
    expect(screen.getByText(sentMessage.title)).toBeTruthy();
    expect(screen.queryByText(unreadLeadership.title)).toBeNull();
  });

  it.each(["communication", "arts", "mezmur", "development"] as const)("delivers a Chairperson announcement to the active %s student head", key => {
    const { school, pupil, department } = workspaceFixtures(key);
    const chairperson = makeUser(school, "chairperson-account", "school_manager");
    useDb.setState({ users: [...useDb.getState().users, chairperson] });
    act(() => useAuth.getState().setSession(chairperson.id, "chairperson-session", school.slug));
    const published = useDb.getState().addAnnouncement({
      tenant_id: school.id,
      schoolSlug: school.slug,
      title: `ከሰብሳቢው ለ${key}`,
      body: "የክፍሉ ኃላፊ ይህን ማስታወቂያ ያይ",
      priority: "normal",
      targetType: "department",
      targetIds: [department.id],
      departmentId: department.id,
    });
    expect(published.ok).toBe(true);
    act(() => useAuth.getState().setSession(pupil.id, `${key}-recipient-session`, school.slug));
    render(<AnnouncementsPage departmentId={department.id} />);
    expect(screen.getByText(`ከሰብሳቢው ለ${key}`)).toBeTruthy();
  });

  it("keeps student messages on the student page and sent messages in department management", () => {
    const { department, studentMessage, unreadLeadership, sentMessage } = workspaceFixtures("communication");
    const studentInbox = render(<AnnouncementsPage />);
    expect(screen.getByText(studentMessage.title)).toBeTruthy();
    expect(screen.queryByText(unreadLeadership.title)).toBeNull();
    expect(screen.queryByText(sentMessage.title)).toBeNull();
    expect(screen.queryByTestId("announcement-publish")).toBeNull();
    expect(screen.queryByTestId("announcement-primary-tabs")).toBeNull();
    studentInbox.unmount();

    render(<AnnouncementsPage departmentId={department.id} />);
    expect(screen.queryByText(studentMessage.title)).toBeNull();
    expect(screen.getByText(unreadLeadership.title)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /የላኳቸው/ }));
    expect(screen.getByText(sentMessage.title)).toBeTruthy();
  });

  it("lets an active Development student leader publish within the tenant without changing identity", async () => {
    const { school, pupil, outsidePupil, department } = workspaceFixtures("development");
    const recipientName = useDb.getState().students.find(student => student.id === outsidePupil.studentId)!.fullName;
    render(<AnnouncementsPage departmentId={department.id} />);
    fireEvent.click(screen.getByTestId("announcement-publish"));
    fireEvent.change(screen.getByLabelText("ተቀባዮች"), { target: { value: "user" } });
    fireEvent.click(screen.getByRole("checkbox", { name: recipientName }));
    fireEvent.change(screen.getByLabelText("ርዕስ"), { target: { value: "የልማት ኃላፊ መልዕክት" } });
    fireEvent.change(screen.getByLabelText("ዝርዝር መግለጫ"), { target: { value: "ለተመረጠው ተማሪ" } });
    fireEvent.click(screen.getAllByRole("button", { name: "አትም" }).at(-1)!);

    await waitFor(() => expect(useDb.getState().announcements.some(row => row.title === "የልማት ኃላፊ መልዕክት")).toBe(true));
    expect(useDb.getState().announcements.find(row => row.title === "የልማት ኃላፊ መልዕክት")).toMatchObject({
      tenant_id: school.id,
      schoolSlug: school.slug,
      authorId: pupil.id,
      targetType: "user",
      targetIds: [outsidePupil.studentId],
    });
    expect(useDb.getState().users.find(user => user.id === pupil.id)?.role).toBe("student");
  });

  it("excludes student-role announcements from department admin view while keeping them on student view and keeping leadership/sent items", () => {
    const { school, pupil, department, unreadLeadership } = workspaceFixtures("communication");
    const studentRoleAnnouncement: Announcement = {
      ...unreadLeadership,
      id: "student-role-only",
      title: "የወርሃዊ መዋጮ ማስታወሻ",
      targetType: "role",
      targetIds: ["student"],
    };
    const leaderRoleAnnouncement: Announcement = {
      ...unreadLeadership,
      id: "communication-head-role",
      title: "ለግንኙነት ኃላፊዎች መመሪያ",
      targetType: "role",
      targetIds: ["communication_head"],
    };
    const leaderSentToStudents: Announcement = {
      ...unreadLeadership,
      id: "leader-sent-student-role",
      title: "ኃላፊው ለተማሪዎች የላከው",
      targetType: "role",
      targetIds: ["student"],
      authorId: pupil.id,
      authorName: pupil.fullName,
      readBy: [pupil.id],
    };
    useDb.setState({
      announcements: [studentRoleAnnouncement, leaderRoleAnnouncement, leaderSentToStudents, unreadLeadership],
      phase3Records: [],
    });
    expect(school.id).toBeTruthy();

    const studentView = render(<AnnouncementsPage />);
    expect(screen.getByText(studentRoleAnnouncement.title)).toBeTruthy();
    expect(screen.queryByText(leaderRoleAnnouncement.title)).toBeNull();
    expect(screen.queryByText(unreadLeadership.title)).toBeNull();
    expect(screen.queryByText(leaderSentToStudents.title)).toBeNull();
    studentView.unmount();

    render(<AnnouncementsPage departmentId={department.id} />);
    expect(screen.queryByText(studentRoleAnnouncement.title)).toBeNull();
    expect(screen.getByText(leaderRoleAnnouncement.title)).toBeTruthy();
    expect(screen.getByText(unreadLeadership.title)).toBeTruthy();
    expect(screen.queryByText(leaderSentToStudents.title)).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /የላኳቸው/ }));
    expect(screen.getByText(leaderSentToStudents.title)).toBeTruthy();
    expect(screen.queryByText(studentRoleAnnouncement.title)).toBeNull();
  });

  it("shows incoming department and leadership-role announcements to a receive-only Finance student head", () => {
    const { school, pupil } = setupTenant("membership_head");
    const chairperson = makeUser(school, "finance-chairperson", "school_manager", { fullName: "ሰብሳቢ" });
    const finance = { id: "finance", standardKey: "finance", tenant_id: school.id, name: "ፋይናንስ", description: "", leaderName: pupil.fullName, color: "brand", icon: "wallet", active: true };
    const otherDepartment = { ...finance, id: "assets", standardKey: "assets", name: "ንብረት" };
    const holder = { id: "active-finance-head", tenant_id: school.id, studentId: pupil.studentId!, departmentId: finance.id, roleTitle: "የፋይናንስ ኃላፊ", meetingsHeld: 0, meetingsAttended: 0, status: "active" as const, since: "2026-01-01" };
    const base: Announcement = { id: "finance-incoming", tenant_id: school.id, schoolSlug: school.slug, title: "ለፋይናንስ ኃላፊ የደረሰ", body: "የወርሃዊ ሪፖርት ያቅርቡ።", priority: "normal", targetType: "department", targetIds: [finance.id], authorId: chairperson.id, authorName: chairperson.fullName, createdAt: "2026-12-09T08:00:00.000Z", readBy: [] };
    const roleMessage = { ...base, id: "finance-role-incoming", title: "የፋይናንስ ኃላፊዎች መመሪያ", targetType: "role" as const, targetIds: ["finance_head"] };
    const foreign = { ...base, id: "foreign-finance", title: "የሌላ ትምህርት ቤት መልዕክት", tenant_id: "other-school", schoolSlug: "other-school" };
    const unrelated = { ...base, id: "assets-only", title: "ለንብረት ኃላፊ ብቻ", targetIds: [otherDepartment.id] };
    const studentMessage = { ...base, id: "student-personal", title: "የተማሪው የግል መልዕክት", targetType: "user" as const, targetIds: [pupil.studentId!] };
    const phase3Message = { ...emptyRecord("message", school.id, "finance-phase3-incoming", chairperson), title: "የፋይናንስ ክፍል መልዕክት", body: "ስብሰባው ይካሄዳል።", status: "published" as const, targetType: "department" as const, targetIds: [finance.id] };
    useDb.setState({
      users: [...useDb.getState().users, chairperson],
      departments: [finance, otherDepartment],
      roleHolders: [holder],
      leadershipAssignments: [],
      leadershipPositions: [],
      leadershipPolicies: [],
      announcements: [base, roleMessage, foreign, unrelated, studentMessage],
      phase3Records: [phase3Message],
    });
    act(() => useAuth.getState().setSession(pupil.id, "receive-only-finance-session", school.slug));

    render(<AnnouncementsPage />);
    expect(screen.getByText(base.title)).toBeTruthy();
    expect(screen.getByText(roleMessage.title)).toBeTruthy();
    expect(screen.getByText(phase3Message.title)).toBeTruthy();
    expect(screen.getByText(studentMessage.title)).toBeTruthy();
    expect(screen.queryByText(foreign.title)).toBeNull();
    expect(screen.queryByText(unrelated.title)).toBeNull();
    expect(screen.queryByTestId("announcement-publish")).toBeNull();
    expect(useDb.getState().users.find(user => user.id === pupil.id)?.role).toBe("student");
  });
});
