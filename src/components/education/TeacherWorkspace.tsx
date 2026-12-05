import { useMemo, useState } from "react";
import { NotebookPen, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useDb } from "@/stores/db";
import { useCurrentUser } from "@/hooks/use-session";
import { useQuickDone, type Quick } from "@/components/quick/quick";
import { PageHeader } from "@/components/common/PageHeader";
import { RequirePerm } from "@/components/common/RequirePerm";
import { Fab } from "@/components/common/Fab";
import { Field } from "@/components/common/Field";
import { LevelPick } from "@/components/common/LevelPick";
import { Editor, Pick, Records, Text, selectClass } from "@/components/finance/ModuleUi";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { inLevel } from "@/lib/rules/classes";
import { assignedClassesForTeacher, assignedLessonsForTeacher, COURSEWORK_MAX, EXAM_MAX, finalScore, rankSubject, searchRoster, teacherCanEnterScore, teacherSubjects, validScore } from "@/lib/rules/education";
import { submitOrQueue } from "@/lib/sync-queue";
import type { Assessment, AssessmentItem } from "@/types/models";
import { t } from "@/i18n";

const e = t.phase2.education;

type ItemDraft = { id: string; label: string; score: string; max: string };
type ScoreDraft = { studentId: string; subject: string; mode: "standard" | "custom"; coursework: string; exam: string; items: ItemDraft[] };

const newItem = (n: number, max = "10"): ItemDraft => ({ id: crypto.randomUUID(), label: `${e.itemDefault} ${n}`, score: "", max });
const blank = (subject = ""): ScoreDraft => ({ studentId: "", subject, mode: "custom", coursework: "", exam: "", items: [newItem(1)] });
const fromAssessment = (a: Assessment): Pick<ScoreDraft, "mode" | "coursework" | "exam" | "items"> => a.items?.length
  ? { mode: "custom", coursework: "", exam: "", items: a.items.map((i) => ({ id: i.id, label: i.label, score: String(i.score), max: String(i.max) })) }
  : { mode: "standard", coursework: String(a.coursework), exam: String(a.exam), items: [newItem(1)] };

export function TeacherWorkspace({ quick, studentTeacher }: { quick?: Quick | undefined; studentTeacher?: boolean } = {}) {
  // Student-teachers keep their student role; their active teaching record is the access check.
  if (studentTeacher) return <TeacherScores quick={quick} />;
  return <RequirePerm perm="education.view"><TeacherScores quick={quick} /></RequirePerm>;
}

function TeacherScores({ quick }: { quick?: Quick | undefined }) {
  const db = useDb();
  const user = useCurrentUser();
  const activeYear = db.academicYears.find((year) => year.status === "active") ?? db.academicYears[0];
  const assignedClasses = useMemo(
    () => user ? assignedClassesForTeacher(user, db.teachers, db.classes).filter((schoolClass) => !activeYear || schoolClass.academicYearId === activeYear.id) : [],
    [user, db.teachers, db.classes, activeYear],
  );
  const assignedLessons = useMemo(
    () => user ? assignedLessonsForTeacher(user, db.teachers, db.classes, db.lessonSchedules).filter((lesson) => lesson.academicYearId === activeYear?.id) : [],
    [user, db.teachers, db.classes, db.lessonSchedules, activeYear],
  );
  const [classId, setClassId] = useState("");
  const [levelId, setLevelId] = useState<string | undefined>(undefined);
  const [scoreEdit, setScoreEdit] = useState<ScoreDraft | null>(quick?.action === "scores" ? blank() : null);
  const [search, setSearch] = useState("");
  const [listSearch, setListSearch] = useState("");
  const [busy, setBusy] = useState(false);
  useQuickDone(quick, !!scoreEdit);

  const effectiveClassId = assignedClasses.some((schoolClass) => schoolClass.id === classId) ? classId : assignedClasses[0]?.id ?? "";
  const className = (id: string, level?: string) => {
    const schoolClass = db.classes.find((candidate) => candidate.id === id);
    const levelName = schoolClass?.sublevels?.find((candidate) => candidate.id === level)?.name;
    return schoolClass ? `${schoolClass.name}${levelName ? ` — ${levelName}` : ""}` : "—";
  };
  const studentName = (id: string) => db.students.find((student) => student.id === id)?.fullName ?? "—";
  const subjects = useMemo(
    () => user && activeYear && effectiveClassId ? teacherSubjects(user, db.teachers, db.classes, db.lessonSchedules, effectiveClassId, activeYear.id, levelId) : [],
    [user, db.teachers, db.classes, db.lessonSchedules, effectiveClassId, activeYear, levelId],
  );
  const [rankSubjectSel, setRankSubjectSel] = useState("");
  const rankSubjectName = subjects.includes(rankSubjectSel) ? rankSubjectSel : subjects[0] ?? "";
  const roster = db.students.filter((student) => student.status === "active" && student.enrollments.some((enrollment) => enrollment.classId === effectiveClassId && enrollment.academicYearId === activeYear?.id && enrollment.status === "enrolled") && inLevel(student.level_id, levelId));
  const matches = searchRoster(roster, search);
  const scopedAssessments = db.assessments.filter((assessment) => !!user && assessment.tenant_id === db.tenantId && assessment.classId === effectiveClassId && assessment.academicYearId === activeYear?.id && inLevel(assessment.level_id, levelId) && teacherCanEnterScore(user, db.teachers, db.classes, db.students, db.lessonSchedules, assessment));
  const ranked = useMemo(
    () => activeYear && effectiveClassId && rankSubjectName ? rankSubject(scopedAssessments, effectiveClassId, activeYear.id, rankSubjectName, levelId) : [],
    [scopedAssessments, effectiveClassId, activeYear, levelId, rankSubjectName],
  );
  const listIds = new Set(searchRoster(roster, listSearch).map((student) => student.id));

  const items: AssessmentItem[] | undefined = scoreEdit?.mode === "custom"
    ? scoreEdit.items.map((i) => ({ id: i.id, label: i.label.trim(), score: Number(i.score), max: Number(i.max) }))
    : undefined;
  const scoreDraft = scoreEdit
    ? items
      ? { coursework: items.reduce((x, i) => x + (Number.isFinite(i.score) ? i.score : 0), 0), exam: 0, items }
      : { coursework: Number(scoreEdit.coursework), exam: Number(scoreEdit.exam) }
    : null;
  const valid = !!scoreDraft && (scoreEdit?.mode === "custom" ? scoreEdit.items.every((i) => i.score !== "" && i.max !== "") : !!scoreEdit?.coursework && !!scoreEdit.exam) && validScore(scoreDraft);

  const openScore = () => { setSearch(""); setScoreEdit(blank(subjects[0] ?? "")); };
  const editScore = (a: Assessment) => { setSearch(""); setScoreEdit({ studentId: a.studentId, subject: a.subject, ...fromAssessment(a) }); };
  const openRankedScore = (studentId: string) => {
    const assessment = scopedAssessments.find((candidate) => candidate.studentId === studentId && candidate.subject.trim() === rankSubjectName);
    if (assessment) editScore(assessment);
  };
  const changeScoreSelection = (patch: Partial<Pick<ScoreDraft, "studentId" | "subject">>) => {
    if (!scoreEdit) return;
    const next = { ...scoreEdit, ...patch };
    const existing = db.assessments.find((assessment) => assessment.studentId === next.studentId && assessment.classId === effectiveClassId && assessment.academicYearId === activeYear?.id && assessment.subject === next.subject && inLevel(assessment.level_id, levelId));
    setScoreEdit(existing ? { ...next, ...fromAssessment(existing) } : { ...next, coursework: "", exam: "", items: scoreEdit.mode === "custom" ? scoreEdit.items.map((i) => ({ ...i, score: "" })) : scoreEdit.items });
  };
  const patchItem = (id: string, patch: Partial<ItemDraft>) => scoreEdit && setScoreEdit({ ...scoreEdit, items: scoreEdit.items.map((i) => (i.id === id ? { ...i, ...patch } : i)) });
  const saveScore = async () => {
    if (!scoreEdit || !scoreDraft || !activeYear || busy) return;
    if (!scoreEdit.studentId || !scoreEdit.subject || !valid) { toast.error(scoreEdit.mode === "custom" ? e.customInvalid : e.scoreInvalid); return; }
    const student = db.students.find((candidate) => candidate.id === scoreEdit.studentId);
    const selectedLevel = levelId ?? student?.level_id;
    setBusy(true);
    try {
      const result = await submitOrQueue({ kind: "assessment_save", data: {
        coursework: scoreDraft.coursework,
        exam: scoreDraft.exam,
        ...(scoreDraft.items ? { items: scoreDraft.items } : {}),
        subject: scoreEdit.subject,
        studentId: scoreEdit.studentId,
        classId: effectiveClassId,
        academicYearId: activeYear.id,
        ...(selectedLevel ? { level_id: selectedLevel } : {}),
      } }, `${e.addScore} — ${studentName(scoreEdit.studentId)} — ${scoreEdit.subject}`);
      if (!result.ok) { toast.error(result.error); return; }
      toast.success(result.queued ? e.queued : e.saved);
      setScoreEdit(null);
    } catch { toast.error(t.students.failed); } finally { setBusy(false); }
  };

  const studentOptions = (scoreEdit?.studentId && !matches.some((m) => m.id === scoreEdit.studentId)
    ? [...roster.filter((r) => r.id === scoreEdit.studentId), ...matches]
    : matches).map((student) => ({ id: student.id, name: `${student.fullName} · ${student.code}` }));

  const selectedAssessment = scoreEdit ? scopedAssessments.find((assessment) => assessment.studentId === scoreEdit.studentId && assessment.subject === scoreEdit.subject) : undefined;
  const selectedRank = scoreEdit ? ranked.find((row) => row.studentId === scoreEdit.studentId) : undefined;
  const editor = scoreEdit && scoreDraft ? (
    <Editor title={`${selectedAssessment ? e.editScore : e.addScore} · ${className(effectiveClassId, levelId)}`} close={() => { if (!busy) setScoreEdit(null); }} submit={saveScore} busy={busy}>
      {selectedAssessment && <section aria-label={e.enteredScores} className="space-y-3 rounded-xl border bg-muted/30 p-3">
        <h2 className="font-semibold text-navy">{studentName(selectedAssessment.studentId)} · {selectedAssessment.subject}</h2>
        <dl className="grid grid-cols-2 gap-3 text-sm">
          <div><dt className="text-muted-foreground">{e.rank}</dt><dd className="font-medium">{selectedRank?.rank ?? "—"}</dd></div>
          <div><dt className="text-muted-foreground">{e.level}</dt><dd className="font-medium">{selectedRank ? e.levels[selectedRank.level] : "—"}</dd></div>
          {selectedAssessment.items?.length ? selectedAssessment.items.map((item) => <div key={item.id} className="min-w-0"><dt className="break-words text-muted-foreground">{item.label}</dt><dd className="font-medium">{item.score} / {item.max}</dd></div>) : <>
            <div><dt className="text-muted-foreground">{e.coursework}</dt><dd className="font-medium">{selectedAssessment.coursework} / 40</dd></div>
            <div><dt className="text-muted-foreground">{e.exam}</dt><dd className="font-medium">{selectedAssessment.exam} / 60</dd></div>
          </>}
          <div className="col-span-2 border-t pt-2"><dt className="text-muted-foreground">{e.score100}</dt><dd className="font-semibold">{finalScore(selectedAssessment)} / 100</dd></div>
        </dl>
      </section>}
      {!assignedLessons.length && <p role="alert" className="rounded-xl bg-accent p-3 text-sm text-navy">{e.noAssignedClasses}</p>}
      <Field label={e.searchStudent} htmlFor="score-student-search"><Input id="score-student-search" type="search" className="tap min-h-11" value={search} onChange={(event) => setSearch(event.target.value)} placeholder={e.searchStudent} /></Field>
      {search.trim() && !matches.length && <p className="text-sm text-muted-foreground">{e.noStudentMatch}</p>}
      <Pick label={e.student} value={scoreEdit.studentId} onChange={(studentId) => changeScoreSelection({ studentId })} options={studentOptions} />
      <Pick label={e.subject} value={scoreEdit.subject} onChange={(subject) => changeScoreSelection({ subject })} options={subjects.map((subject) => ({ id: subject, name: subject }))} />
      <Field label={e.scoreMode} htmlFor="score-mode"><select id="score-mode" className={selectClass} value={scoreEdit.mode} onChange={(event) => setScoreEdit({ ...scoreEdit, mode: event.target.value === "custom" ? "custom" : "standard" })}><option value="standard">{e.modeStandard}</option><option value="custom">{e.modeCustom}</option></select></Field>
      {scoreEdit.mode === "standard" ? <div className="grid gap-4 sm:grid-cols-2">
        <Text label={e.coursework} type="number" min={0} step="any" value={scoreEdit.coursework} onChange={(coursework) => setScoreEdit({ ...scoreEdit, coursework })} required />
        <Text label={e.exam} type="number" min={0} step="any" value={scoreEdit.exam} onChange={(exam) => setScoreEdit({ ...scoreEdit, exam })} required />
      </div> : <fieldset className="space-y-3" data-testid="score-items">
        <p className="text-sm text-muted-foreground">{e.customRule}</p>
        {scoreEdit.items.map((item, index) => <div key={item.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 rounded-xl border p-3 sm:grid-cols-[minmax(0,1fr)_6rem_6rem_auto] sm:items-end">
          <Field label={e.itemLabel} htmlFor={`item-label-${item.id}`} className="col-span-2 sm:col-span-1"><Input id={`item-label-${item.id}`} className="tap min-h-11 min-w-0" value={item.label} onChange={(event) => patchItem(item.id, { label: event.target.value })} required /></Field>
          <Field label={e.itemScore} htmlFor={`item-score-${item.id}`}><Input id={`item-score-${item.id}`} type="number" min={0} step="any" className="tap min-h-11 min-w-0" value={item.score} onChange={(event) => patchItem(item.id, { score: event.target.value })} required /></Field>
          <Field label={e.itemMax} htmlFor={`item-max-${item.id}`}><Input id={`item-max-${item.id}`} type="number" min={1} step="any" className="tap min-h-11 min-w-0" value={item.max} onChange={(event) => patchItem(item.id, { max: event.target.value })} required /></Field>
          <Button type="button" variant="ghost" size="icon" className="tap self-end" aria-label={`${e.removeItem} ${index + 1}`} disabled={scoreEdit.items.length < 2} onClick={() => setScoreEdit({ ...scoreEdit, items: scoreEdit.items.filter((i) => i.id !== item.id) })}><Trash2 className="h-4 w-4" /></Button>
        </div>)}
        <Button type="button" variant="outline" className="tap min-h-11" onClick={() => setScoreEdit({ ...scoreEdit, items: [...scoreEdit.items, newItem(scoreEdit.items.length + 1)] })}><Plus className="h-4 w-4" />{e.addItem}</Button>
      </fieldset>}
      <p className={valid ? "rounded-xl bg-accent p-3 text-sm font-semibold text-navy" : "rounded-xl bg-destructive/10 p-3 text-sm text-destructive"}>
        {valid ? `${e.final}: ${finalScore(scoreDraft)}` : scoreEdit.mode === "custom" ? e.customInvalid : `${e.scoreInvalid} (${COURSEWORK_MAX} + ${EXAM_MAX})`}
      </p>
    </Editor>
  ) : null;

  if (quick) return editor;

  return <div className="min-w-0 pb-24 md:pb-6">
    <PageHeader title={e.teacherScores} description={e.teacherWorkspaceHint} icon={NotebookPen} actions={<Button data-testid="teacher-add-score" className="tap hidden min-h-11 md:inline-flex" onClick={openScore}><Plus className="h-4 w-4" />{e.addScore}</Button>} />
    <section data-testid="teacher-scores-view" className="space-y-4">
      <p className="rounded-xl bg-accent p-3 text-sm text-navy">{e.scoreRule}</p>
      <div className="grid max-w-4xl gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label={e.selectClass}><select aria-label={e.selectClass} className={selectClass} value={effectiveClassId} onChange={(event) => { setClassId(event.target.value); setLevelId(undefined); }}>{assignedClasses.map((schoolClass) => <option key={schoolClass.id} value={schoolClass.id}>{schoolClass.name}</option>)}</select></Field>
        <LevelPick classes={db.classes} classId={effectiveClassId} value={levelId} onChange={setLevelId} />
        <Field label={e.rankSubject}><select aria-label={e.rankSubject} className={selectClass} value={rankSubjectName} onChange={(event) => setRankSubjectSel(event.target.value)}>{subjects.map((subject) => <option key={subject} value={subject}>{subject}</option>)}</select></Field>
        <Field label={e.searchStudent} htmlFor="score-list-search"><Input id="score-list-search" type="search" className="tap min-h-11" value={listSearch} onChange={(event) => setListSearch(event.target.value)} /></Field>
      </div>
      <p className="text-sm text-muted-foreground">{e.rankRule}</p>
      <Records headers={[e.rank, e.student, e.score100, e.level]} emptyTitle={e.noScores} rows={ranked.filter((row) => !listSearch.trim() || listIds.has(row.studentId)).map((row) => ({
        id: row.studentId,
        onOpen: () => openRankedScore(row.studentId),
        cells: [String(row.rank), studentName(row.studentId), String(row.score), e.levels[row.level]],
      }))} />
    </section>
    <Fab label={e.addScore} onClick={openScore} />
    {editor}
  </div>;
}
