import type { Assessment, LessonSchedule, RoleHolder, Teacher, TeacherAttendance, Weekday } from "@/types/models";
import type { DbData } from "@/stores/db";

const SAMPLE_TEACHERS: Array<Pick<Teacher, "fullName" | "phone" | "gender">> = [
  { fullName: "መምህር ዳዊት ተሾመ", phone: "0911223344", gender: "M" },
  { fullName: "መምህርት ማርታ ገብሩ", phone: "0912334455", gender: "F" },
  { fullName: "መምህር ይኩኖ አምላክ", phone: "0913445566", gender: "M" },
];
const SUBJECTS = ["ትምህርተ ሃይማኖት", "ግዕዝ", "መዝሙር", "ታሪከ ቤተ ክርስቲያን"];

/**
 * Adds Phase 2 records (teachers, lesson schedules, teacher attendance, assessments, role holders)
 * to a school's saved data without touching anything that already exists.
 * Sample rows are derived from the school's own classes, students and teachers only.
 */
export function seedPhase2(data: Partial<DbData>, tenantId: string, withSamples = true): void {
  const has = (k: keyof DbData) => Array.isArray(data[k]);
  if (has("teachers") && has("lessonSchedules") && has("teacherAttendance") && has("assessments") && has("roleHolders")) return;
  const classes = data.classes ?? [];
  const students = data.students ?? [];
  const year = (data.academicYears ?? []).find((y) => y.status === "active") ?? data.academicYears?.[0];
  const sample = withSamples && classes.length > 0 && !!year;

  if (!has("teachers")) {
    const staff = (data.users ?? []).filter((u) => u.role === "teacher" && u.active);
    const fromStaff: Teacher[] = staff.map((u, i) => ({
      id: `t-${u.id}`, tenant_id: tenantId, code: `መም-${String(i + 1).padStart(3, "0")}`, fullName: u.fullName, phone: u.phone,
      gender: "M", status: "active", classIds: u.classIds ?? [], userId: u.id, joinDate: u.createdAt,
    }));
    const extra: Teacher[] = sample && fromStaff.length < 2
      ? SAMPLE_TEACHERS.slice(0, 3 - fromStaff.length).map((p, i) => ({
          ...p, id: `t-sample-${i + 1}`, tenant_id: tenantId, code: `መም-${String(fromStaff.length + i + 1).padStart(3, "0")}`,
          status: "active" as const, classIds: classes[i % classes.length] ? [classes[i % classes.length]!.id] : [], joinDate: year!.startDate,
        }))
      : [];
    data.teachers = [...fromStaff, ...extra];
  }
  const teachers = data.teachers ?? [];

  if (!has("lessonSchedules")) {
    const out: LessonSchedule[] = [];
    if (sample && teachers.length) {
      const slots: Array<[Weekday, string, string]> = [["sun", "08:00", "09:00"], ["sun", "09:15", "10:15"], ["wed", "16:00", "17:00"]];
      classes.slice(0, 4).forEach((c, i) => {
        const teacher = teachers.find((t: Teacher) => t.classIds.includes(c.id)) ?? teachers[i % teachers.length]!;
        const [day, start, end] = slots[i % slots.length]!;
        out.push({
          id: `ls-${c.id}`, tenant_id: tenantId, academicYearId: year!.id, classId: c.id,
          ...(c.division_id ? { division_id: c.division_id } : {}), ...(c.level_id ? { level_id: c.level_id } : {}),
          teacherId: teacher.id, subject: SUBJECTS[i % SUBJECTS.length]!, day, start, end, room: c.room || `ክፍል ${i + 1}`,
        });
      });
    }
    data.lessonSchedules = out;
  }

  if (!has("teacherAttendance")) {
    const out: TeacherAttendance[] = [];
    if (sample) {
      const dates = ["2026-11-01", "2026-11-08", "2026-11-15", "2026-11-22"];
      (data.lessonSchedules ?? []).forEach((s: LessonSchedule, i: number) => dates.forEach((date, d) => out.push({
        id: `ta-${s.id}-${d}`, tenant_id: tenantId, teacherId: s.teacherId, scheduleId: s.id, date,
        status: i === 1 && d >= 2 ? "absent" : i === 2 && d === 1 ? "late" : "completed",
      })));
    }
    data.teacherAttendance = out;
  }

  if (!has("assessments")) {
    const out: Assessment[] = [];
    if (sample) {
      students.slice(0, 24).forEach((st, i) => SUBJECTS.slice(0, 2).forEach((subject, j) => out.push({
        id: `as-${st.id}-${j}`, tenant_id: tenantId, academicYearId: year!.id, classId: st.classId, studentId: st.id, subject,
        coursework: 22 + ((i * 7 + j * 3) % 18), exam: 28 + ((i * 11 + j * 5) % 32),
      })));
    }
    data.assessments = out;
  }

  if (!has("roleHolders")) {
    const titles = ["የመዝሙር ክፍል ተወካይ", "የክፍል አለቃ", "የልማት ክፍል አባል"];
    const depts = data.departments ?? [];
    data.roleHolders = sample
      ? students.filter((s) => s.status === "active").slice(0, 3).map((st, i): RoleHolder => ({
          id: `rh-${st.id}`, tenant_id: tenantId, studentId: st.id,
          ...(depts[i] ? { departmentId: depts[i]!.id } : {}),
          roleTitle: titles[i]!, meetingsHeld: 8, meetingsAttended: [8, 6, 3][i]!, since: year!.startDate,
        }))
      : [];
  }
}

const PHASE2_KEYS = ["teachers", "lessonSchedules", "teacherAttendance", "assessments", "roleHolders"] as const;

/**
 * On-device upgrade: empty Phase 2 lists count as "never seeded" and receive the school's own
 * sample rows; lists that already hold records are kept exactly as they are.
 */
export function activatePhase2Samples(data: Partial<DbData>, tenantId: string): void {
  for (const k of PHASE2_KEYS) {
    const v = data[k];
    if (Array.isArray(v) && v.length === 0) delete data[k];
  }
  seedPhase2(data, tenantId, true);
}
