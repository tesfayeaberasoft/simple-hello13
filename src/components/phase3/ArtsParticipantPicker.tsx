import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { t } from "@/i18n";
import type { RoleHolder, SchoolClass, Student, Teacher, User } from "@/types/models";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/common/Field";
import { p } from "./config";

type Participant = { id: string; name: string; detail: string; badge?: string };

interface ArtsParticipantPickerProps {
  users: User[];
  students: Student[];
  teachers: Teacher[];
  roleHolders: RoleHolder[];
  classes: SchoolClass[];
  tenantId: string;
  schoolSlug: string;
  selectedIds: string[];
  onChange: (ids: string[]) => void;
}

function belongsToSchool(
  person: { tenantId?: string; schoolSlug?: string },
  tenantId: string,
  schoolSlug: string,
) {
  return person.tenantId === tenantId && person.schoolSlug === schoolSlug;
}

export function ArtsParticipantPicker({
  users,
  students,
  teachers,
  roleHolders,
  classes,
  tenantId,
  schoolSlug,
  selectedIds,
  onChange,
}: ArtsParticipantPickerProps) {
  const [query, setQuery] = useState("");
  const classNames = useMemo(() => new Map(classes.map((schoolClass) => [schoolClass.id, schoolClass.name])), [classes]);
  const scopedUsers = users.filter((person) => person.active && belongsToSchool(person, tenantId, schoolSlug));
  const scopedStudents = students.filter((student) => student.status === "active" && belongsToSchool(student, tenantId, schoolSlug));
  const scopedTeachers = teachers.filter((teacher) => teacher.tenant_id === tenantId && teacher.status === "active");
  const scopedHolders = roleHolders.filter((holder) => holder.tenant_id === tenantId);
  const userById = new Map(scopedUsers.map((person) => [person.id, person]));
  const studentById = new Map(scopedStudents.map((student) => [student.id, student]));

  const roleHolderStudentIds = new Set(
    scopedHolders
      .filter((holder) => studentById.has(holder.studentId))
      .map((holder) => holder.studentId),
  );
  const studentParticipants: Participant[] = scopedStudents
    .filter((student) => !roleHolderStudentIds.has(student.id))
    .map((student) => ({
      id: student.id,
      name: student.fullName,
      detail: classNames.get(student.classId) ?? "",
      badge: p.studentBadge,
    }));
  const teacherParticipants: Participant[] = scopedUsers
    .filter((person) => person.role === "teacher")
    .map((person) => ({ id: person.id, name: person.fullName, detail: t.roles[person.role] }));
  for (const teacher of scopedTeachers) {
    const linkedUser = teacher.userId ? userById.get(teacher.userId) : undefined;
    if (linkedUser?.role === "teacher" && !teacherParticipants.some((person) => person.id === linkedUser.id)) {
      teacherParticipants.push({ id: linkedUser.id, name: teacher.fullName, detail: t.roles.teacher });
    }
  }

  const leadersById = new Map<string, Participant>();
  for (const person of scopedUsers.filter((candidate) => candidate.role !== "student" && candidate.role !== "teacher" && candidate.role !== "department_member")) {
    leadersById.set(person.id, { id: person.id, name: person.fullName, detail: t.roles[person.role] });
  }
  for (const holder of scopedHolders) {
    const student = studentById.get(holder.studentId);
    if (!student) continue;
    leadersById.set(holder.studentId, {
      id: holder.studentId,
      name: student.fullName,
      detail: `${holder.roleTitle} · ${classNames.get(student.classId) ?? ""}`,
    });
  }

  const normalizedQuery = query.trim().toLocaleLowerCase();
  const filterPeople = (people: Participant[]) => people.filter((person) =>
    `${person.name} ${person.detail}`.toLocaleLowerCase().includes(normalizedQuery),
  );
  const groups: { label: string; people: Participant[] }[] = [
    { label: p.studentParticipants, people: filterPeople(studentParticipants) },
    { label: p.teacherParticipants, people: filterPeople(teacherParticipants) },
    { label: p.leaderParticipants, people: filterPeople([...leadersById.values()]) },
  ];

  return (
    <Field label={p.chooseParticipants}>
      <div className="flex min-h-0 flex-col gap-3 rounded-lg border p-3">
        <div className="relative">
          <Search aria-hidden="true" className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            aria-label={p.searchParticipants}
            placeholder={p.searchParticipants}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="ps-9"
          />
        </div>
        <div className="max-h-56 min-h-0 overflow-y-auto overscroll-contain">
          {groups.map((group) => (
            <fieldset key={group.label} className="min-w-0 border-b py-2 last:border-b-0">
              <legend className="w-full py-1 text-sm font-semibold">{group.label}</legend>
              {group.people.length ? (
                <div className="flex flex-col">
                  {group.people.map((person) => (
                    <label key={`${group.label}:${person.id}`} className="flex min-h-11 min-w-0 cursor-pointer items-center gap-3 rounded-md px-2 py-1 hover:bg-muted/60">
                      <Checkbox
                        className="size-5 rounded-full"
                        checked={selectedIds.includes(person.id)}
                        onCheckedChange={(checked) => onChange(
                          checked
                            ? [...new Set([...selectedIds, person.id])]
                            : selectedIds.filter((id) => id !== person.id),
                        )}
                      />
                      <span className="min-w-0 flex-1 break-words text-sm">{person.name}</span>
                      {person.badge && <Badge variant="outline" className="shrink-0 text-xs">{person.badge}</Badge>}
                      {person.detail && <Badge variant="secondary" className="max-w-[45%] shrink break-words text-end text-xs">{person.detail}</Badge>}
                    </label>
                  ))}
                </div>
              ) : (
                <p className="px-2 py-2 text-sm text-muted-foreground">{p.noPeople}</p>
              )}
            </fieldset>
          ))}
        </div>
      </div>
    </Field>
  );
}
