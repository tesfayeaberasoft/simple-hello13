import { beforeEach, describe, expect, it } from "vitest";
import { api } from "@/services/api";
import { useAuth } from "@/stores/auth";
import { useDb } from "@/stores/db";
import { usePlatform } from "@/stores/platform";
import { migrateTenantState, useTenant } from "@/stores/tenant";
import { DEMO_PASSWORD } from "@/data/mock";
import { newStudent } from "@/components/students/StudentProfile";
import { t } from "@/i18n";

beforeEach(() => {
  localStorage.clear();
  useAuth.getState().clear();
  usePlatform.setState({ adminToken: null, managers: [] });
  useTenant.setState({ schools: migrateTenantState({}, 0).schools, activeSlug: null });
  useDb.getState().activateTenant(null);
});

function firstClass(): string {
  if (!useDb.getState().classes.length) {
    let year = useDb.getState().academicYears.find((y) => y.status === "active");
    if (!year) {
      useDb.getState().addAcademicYear({ name: "2019 ዓ.ም", startDate: "2026-09-11", endDate: "2027-09-10" });
      year = useDb.getState().academicYears[0];
      if (year) useDb.getState().activateAcademicYear(year.id);
      year = useDb.getState().academicYears.find((y) => y.status === "active");
    }
    if (!year) throw new Error("active school year was not created");
    useDb.getState().addClass({ name: "ቀዳማይ", level: "", academicYearId: year.id, teacherIds: [], room: "", schedule: "", color: "brand" });
  }
  return useDb.getState().classes[0]!.id;
}

describe("/:schoolSlug/login", () => {
  it("signs in the assigned School Manager (የሰንበት ትምህርት ቤቱ ሰብሳቢ) with trimmed, case-insensitive username", async () => {
    const school = useTenant.getState().registerSchool({ schoolName: "ሀዋሳ", slug: "hawassa-login", location: "ሀዋሳ", phone: "+251911000001", email: "", status: "active" });
    const mgr = usePlatform.getState().assignManager(school.id, { fullName: "ሰብሳቢ", username: "sebsabi", phone: "" });
    const res = await api.auth.login({ username: "  SebSabi ", password: mgr.password!, schoolSlug: school.slug });
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.data.user.role).toBe("manager");
  });

  it("signs in a newly registered student with their username and initial password", async () => {
    const school = useTenant.getState().registerSchool({ schoolName: "ጎንደር", slug: "gondar-login", location: "ጎንደር", phone: "+251911000002", email: "", status: "active" });
    useDb.getState().activateTenant(school);
    const classId = firstClass();
    const reg = useDb.getState().registerStudent({ ...newStudent(), fullName: "ሳሙኤል ታደሰ", gender: "M", birthDate: "2012-01-01", classId, username: "samuel" });
    expect(reg.ok).toBe(true);
    if (!reg.ok) return;
    expect(reg.value.password).toBeTruthy();
    expect(reg.value.tenantId).toBe(school.id);

    const bad = await api.auth.login({ username: "samuel", password: "wrong", schoolSlug: school.slug });
    expect(bad.ok).toBe(false);
    const res = await api.auth.login({ username: "Samuel", password: reg.value.password!, schoolSlug: school.slug });
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.data.user.studentId).toBe(reg.value.id);
  });

  it("keeps membership registration separate from optional account creation and records the active enrollment", () => {
    const school = useTenant.getState().registerSchool({ schoolName: "ሐረር", slug: "harar-membership", location: "ሐረር", phone: "+251911000005", email: "", status: "active" });
    useDb.getState().activateTenant(school);
    const classId = firstClass();
    const reg = useDb.getState().registerStudent({
      ...newStudent(),
      firstName: "ሐና",
      lastName: "ገብረ",
      gender: "F",
      birthDate: "2013-04-02",
      classId,
    }, { withAccount: false });
    expect(reg.ok).toBe(true);
    if (!reg.ok) return;
    expect(reg.value.fullName).toBe("ሐና ገብረ");
    expect(reg.value.personId).toBeTruthy();
    expect(useDb.getState().users.some((user) => user.studentId === reg.value.id)).toBe(false);
    expect(useDb.getState().membershipEnrollments).toContainEqual(expect.objectContaining({
      studentId: reg.value.id,
      tenant_id: school.id,
      classId,
      status: "active",
    }));

    const login = useDb.getState().createStudentLogin(reg.value.id);
    expect(login.ok).toBe(true);
    expect(useDb.getState().users.some((user) => user.studentId === reg.value.id)).toBe(true);
  });

  it("reports a suspended student as inactive, not as a wrong password", async () => {
    const school = useTenant.getState().registerSchool({ schoolName: "ደሴ", slug: "dessie-login", location: "ደሴ", phone: "+251911000003", email: "", status: "active" });
    useDb.getState().activateTenant(school);
    const classId = firstClass();
    const reg = useDb.getState().registerStudent({ ...newStudent(), fullName: "ማርታ", gender: "F", birthDate: "2012-01-01", classId, username: "marta" });
    if (!reg.ok) throw new Error("register failed");
    useDb.getState().setStudentActive(reg.value.id, false);
    const res = await api.auth.login({ username: "marta", password: reg.value.password!, schoolSlug: school.slug });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toBe(t.login.inactive);
  });

  it("signs in the Baja sample user", async () => {
    const res = await api.auth.login({ username: "finance", password: DEMO_PASSWORD, schoolSlug: "baja" });
    expect(res.ok).toBe(true);
  });
});

describe("password and status sync", () => {
  it("lets a newly created staff user sign in with the generated password, and blocks a student set inactive via edit", async () => {
    const school = useTenant.getState().registerSchool({ schoolName: "ባሕር ዳር", slug: "bahirdar-login", location: "ባሕር ዳር", phone: "+251911000004", email: "", status: "active" });
    useDb.getState().activateTenant(school);
    const added = useDb.getState().addUser({ username: "Teacher1 ", fullName: "መምህር", email: "", phone: "", role: "teacher", active: true });
    if (!added.ok) throw new Error("add failed");
    const staff = await api.auth.login({ username: "teacher1", password: added.value.password!, schoolSlug: school.slug });
    expect(staff.ok).toBe(true);
    expect((await api.auth.login({ username: "teacher1", password: DEMO_PASSWORD, schoolSlug: school.slug })).ok).toBe(false);

    const classId = firstClass();
    const reg = useDb.getState().registerStudent({ ...newStudent(), fullName: "ዮናስ", gender: "M", birthDate: "2012-01-01", classId, username: "yonas" });
    if (!reg.ok) throw new Error("register failed");
    useDb.getState().updateStudent(reg.value.id, { status: "inactive" });
    const res = await api.auth.login({ username: "yonas", password: reg.value.password!, schoolSlug: school.slug });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toBe(t.login.inactive);
  });
});
