import { DepartmentReportAction } from '@/components/reports/DepartmentReportAction';
import { useEffect, useState } from "react";
import {
  Plus,
  Music,
  CalendarDays,
  FolderArchive,
  CheckCheck,
  Palette,
  Megaphone,
  NotebookPen,
} from "lucide-react";
import { useDb } from "@/stores/db";
import { useCurrentUser, useCan } from "@/hooks/use-session";
import { useUrlTab } from "@/hooks/use-url-tab";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/common/PageHeader";
import { OperationalPeriodNotice } from "@/components/common/OperationalPeriodNotice";
import { StatCard } from "@/components/common/StatCard";
import { Fab } from "@/components/common/Fab";
import { SearchInput } from "@/components/common/SearchInput";
import { RequirePerm } from "@/components/common/RequirePerm";
import { Records, selectClass } from "@/components/finance/ModuleUi";
import { DateText } from "@/components/common/DateText";
import { FilterBar } from "@/components/common/FilterBar";
import { Field } from "@/components/common/Field";
import { BackToDashboard, OverviewCard, SectionLinks } from "@/components/dept/DeptUi";
import { matchesAny } from "@/lib/amharic-search";
import {
  emptyRecord,
  moduleKinds,
  modulePermission,
  managePermission,
  messagePublished,
  audienceIncludes,
  pendingMeetingActions,
} from "@/lib/rules/phase3";
import { todayIso } from "@/lib/ethiopian-calendar";
import type { Phase3Module, Phase3Kind, Phase3Record } from "@/types/phase3";
import type { Quick } from "@/components/quick/quick";
import { useQuickDone } from "@/components/quick/quick";
import { p, sections, sectionLabels, sectionKind, actionLabels } from "./config";
import { RecordEditor } from "./RecordEditor";
import { RecordDetail } from "./RecordDetail";

const departmentIcons = {
  mezmur: Music,
  arts: Palette,
  communication: Megaphone,
  secretary: NotebookPen,
};

export function DepartmentPage({ module, quick }: { module: Phase3Module; quick?: Quick }) {
  const db = useDb(),
    user = useCurrentUser(),
    manage = useCan(managePermission[module]);
  const [tab] = useUrlTab(["home", ...sections[module]], "home");
  const [query, setQuery] = useState(""),
    [category, setCategory] = useState(""),
    [status, setStatus] = useState("");
  const [editor, setEditor] = useState<Phase3Record | null>(null),
    [detail, setDetail] = useState<string | null>(null);
  const [quickInitial] = useState(() =>
    quick && quick.action !== "browse"
      ? emptyRecord(
          quick.action === "practice" ? "practice" : "song",
          db.tenantId ?? "school-baja",
          crypto.randomUUID(),
          user,
        )
      : null,
  );
  const [quickOpen, setQuickOpen] = useState(!!quickInitial);
  useQuickDone(quick, quickOpen || !!detail || !!editor);
  useEffect(() => {
    setQuery("");
    setCategory("");
    setStatus("");
  }, [tab]);
  const make = (kind: Phase3Kind, completed = false) => {
    const record = emptyRecord(kind, db.tenantId ?? "school-baja", crypto.randomUUID(), user);
    record.date = todayIso();
    record.issueDate = todayIso();
    if (completed) {
      record.status = "completed";
      record.progress = 100;
    }
    setEditor(record);
  };
  if (!user) return null;
  const tenantId = db.tenantId ?? "school-baja";
  const now = new Date().toISOString();
  const all = db.phase3Records.filter(
    (r) =>
      r.tenant_id === tenantId &&
      moduleKinds[module].includes(r.kind) &&
      (manage ||
        (r.kind === "song" && r.status === "approved") ||
        (r.kind === "media" && r.status === "approved") ||
        (r.kind === "message" &&
          messagePublished(r, now) &&
          audienceIncludes(r, user, db.students, db.roleHolders))),
  );
  const items = all.filter(
    (r) =>
      (tab === "home" || r.kind === sectionKind[tab]) &&
      (tab !== "completed" || r.status === "completed") &&
      (tab !== "scheduled" || (r.status === "scheduled" && !messagePublished(r, now))) &&
      (tab !== "history" || messagePublished(r, now)) &&
      matchesAny([r.title, r.body, r.category, r.authorName], query) &&
      (!category || r.category === category) &&
      (!status || r.status === status),
  );
  const current = all.find((r) => r.id === detail);
  const metric = [
    {
      label:
        module === "communication"
          ? p.announcements
          : module === "secretary"
            ? p.meetings
            : module === "arts"
              ? p.programs
              : p.songs,
      value: all.filter((r) => r.kind === moduleKinds[module][0]).length,
      icon: departmentIcons[module],
    },
    {
      label: module === "communication" ? p.scheduled : p.upcoming,
      value: all.filter((r) =>
        module === "communication"
          ? r.status === "scheduled" && !messagePublished(r, now)
          : ["practice", "rehearsal", "meeting"].includes(r.kind) &&
            r.date >= todayIso() &&
            r.status !== "completed",
      ).length,
      icon: CalendarDays,
    },
    {
      label:
        module === "secretary"
          ? p.documents
          : module === "arts"
            ? p.completed
            : module === "communication"
              ? p.history
              : p.approved,
      value: all.filter((r) =>
        module === "secretary"
          ? r.kind === "document"
          : module === "arts"
            ? r.status === "completed"
            : module === "communication"
              ? messagePublished(r, now)
              : r.status === "approved",
      ).length,
      icon: FolderArchive,
    },
    {
      label:
        module === "secretary"
          ? p.pendingActions
          : module === "communication"
            ? p.read
            : p.progress,
      value:
        module === "secretary"
          ? pendingMeetingActions(all)
          : module === "communication"
            ? all.reduce((n, r) => n + r.readBy.length, 0)
            : `${Math.round(all.length ? all.reduce((n, r) => n + r.progress, 0) / all.length : 0)}%`,
      icon: CheckCheck,
    },
  ];
  const primaryKind =
    tab === "home" ? (moduleKinds[module][0] ?? "song") : (sectionKind[tab] ?? "song");
  const actionLabel = tab === "completed" ? p.addCompleted : actionLabels[primaryKind];
  const recordCategory = (r: Phase3Record) =>
    p.artsTypes[r.category as keyof typeof p.artsTypes] ??
    p.documentTypes[r.category as keyof typeof p.documentTypes] ??
    (r.kind === "message" ? p.audiences[r.targetType] : r.category);
  const recordStatus = (r: Phase3Record) =>
    p.statuses[r.kind === "message" && messagePublished(r, now) ? "published" : r.status];
  const upcoming = all
    .filter((r) =>
      module === "communication"
        ? r.status === "scheduled" && !messagePublished(r, now)
        : ["practice", "rehearsal", "program", "meeting"].includes(r.kind) &&
          r.date >= todayIso() &&
          r.status !== "completed",
    )
    .sort((a, b) => `${a.date}${a.startTime}`.localeCompare(`${b.date}${b.startTime}`))
    .slice(0, 5);
  const recent = [...all].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 5);
  const pending = all
    .filter((r) => r.kind === "meeting" || r.kind === "minutes")
    .flatMap((r) =>
      r.actions.filter((a) => a.status !== "completed").map((action) => ({ record: r, action })),
    )
    .slice(0, 5);
  const overviewList = (records: Phase3Record[]) =>
    records.length === 0 ? (
      <p className="text-sm text-muted-foreground">{p.none}</p>
    ) : (
      <ul className="divide-y">
        {records.map((r) => (
          <li key={r.id}>
            <Button
              variant="ghost"
              className="h-auto min-h-14 w-full min-w-0 justify-start gap-3 whitespace-normal rounded-lg px-2 py-3 text-left"
              onClick={() => setDetail(r.id)}
            >
              <span className="min-w-0 flex-1">
                <span className="block break-words font-semibold">{r.title}</span>
                <span className="mt-1 block text-xs text-muted-foreground">
                  {r.date ? <DateText iso={r.date} /> : <DateText iso={r.createdAt} />}
                  {r.startTime && ` · ${r.startTime}`}
                </span>
              </span>
              <span className="max-w-24 shrink-0 break-words text-xs text-muted-foreground">
                {recordStatus(r)}
              </span>
            </Button>
          </li>
        ))}
      </ul>
    );

  return (
    <RequirePerm perm={modulePermission[module]}>
      <div className="min-w-0 space-y-5 pb-24 md:pb-6">
        {!quick && (
          <>
            {tab !== "home" && <BackToDashboard to={`/${module}`} />}
            <PageHeader
              title={tab === "home" ? p[module] : (sectionLabels[tab] ?? p[module])}
              icon={departmentIcons[module]}
              actions={
                <>
                  <DepartmentReportAction department={module} />
                  {manage && tab !== "home" && (
                    <Button
                      className="hidden min-h-11 md:inline-flex"
                      onClick={() => make(primaryKind, tab === "completed")}
                    >
                      <Plus className="h-4 w-4" />
                      {actionLabel}
                    </Button>
                  )}
                </>
              }
            />
            <OperationalPeriodNotice />
            {tab === "home" ? (
              <>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  {metric.map((m) => (
                    <StatCard key={m.label} {...m} />
                  ))}
                </div>
                {manage && (
                  <section aria-label={p.quickActions}>
                    <h2 className="mb-3 text-sm font-semibold">{p.quickActions}</h2>
                    <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
                      {moduleKinds[module].map((kind) => (
                        <Button
                          key={kind}
                          className="h-auto min-h-14 min-w-0 justify-start whitespace-normal rounded-lg px-4 py-3 text-left"
                          onClick={() => make(kind)}
                        >
                          <Plus className="h-4 w-4 shrink-0" />
                          <span className="min-w-0 break-words">{actionLabels[kind]}</span>
                        </Button>
                      ))}
                      {module === "arts" && (
                        <Button
                          variant="outline"
                          className="h-auto min-h-14 min-w-0 justify-start whitespace-normal rounded-lg px-4 py-3 text-left"
                          onClick={() => make("program", true)}
                        >
                          <Plus className="h-4 w-4 shrink-0" />
                          {p.addCompleted}
                        </Button>
                      )}
                    </div>
                  </section>
                )}
                <div className="grid min-w-0 gap-3 lg:grid-cols-2">
                  <OverviewCard
                    title={
                      module === "communication"
                        ? p.scheduled
                        : module === "secretary"
                          ? p.pendingMeetings
                          : p.upcoming
                    }
                  >
                    {module !== "secretary" ? (
                      overviewList(upcoming)
                    ) : pending.length === 0 ? (
                      <p className="text-sm text-muted-foreground">{p.none}</p>
                    ) : (
                      <ul className="divide-y">
                        {pending.map(({ record, action }) => (
                          <li key={`${record.id}-${action.id}`}>
                            <Button
                              variant="ghost"
                              className="h-auto min-h-14 w-full min-w-0 justify-start whitespace-normal px-2 py-3 text-left"
                              onClick={() => setDetail(record.id)}
                            >
                              <span className="min-w-0">
                                <span className="block break-words font-semibold">
                                  {action.title}
                                </span>
                                <span className="mt-1 block break-words text-xs text-muted-foreground">
                                  {record.title} · <DateText iso={action.deadline} />
                                </span>
                              </span>
                            </Button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </OverviewCard>
                  <OverviewCard title={p.latest}>{overviewList(recent)}</OverviewCard>
                </div>
                <SectionLinks to={`/${module}`} items={sections[module].map(section => ({ tab: section, label: sectionLabels[section] ?? p[module], icon: departmentIcons[module] }))} />
              </>
            ) : (
              <div className="grid min-w-0 gap-3 xl:grid-cols-[minmax(0,1fr)_minmax(28rem,auto)] xl:items-end">
                <div className="min-w-0">
                  <SearchInput value={query} onChange={setQuery} />
                </div>
                <div className="min-w-0">
                  <FilterBar summary={(category ? 1 : 0) + (status ? 1 : 0) || undefined}>
                    <Field label={p.category}>
                      <select
                        aria-label={p.category}
                        className={selectClass}
                        value={category}
                        onChange={(e) => setCategory(e.target.value)}
                      >
                        <option value="">{p.all}</option>
                        {[
                          ...new Set(
                            all
                              .filter((r) => r.kind === primaryKind)
                              .map((r) => r.category)
                              .filter(Boolean),
                          ),
                        ].map((c) => (
                          <option key={c} value={c}>
                            {p.artsTypes[c as keyof typeof p.artsTypes] ??
                              p.documentTypes[c as keyof typeof p.documentTypes] ??
                              c}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field label={p.status}>
                      <select
                        aria-label={p.status}
                        className={selectClass}
                        value={status}
                        onChange={(e) => setStatus(e.target.value)}
                      >
                        <option value="">{p.all}</option>
                        {Object.entries(p.statuses).map(([id, label]) => (
                          <option key={id} value={id}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </Field>
                  </FilterBar>
                </div>
              </div>
            )}
          </>
        )}
        {(tab !== "home" || quick) && (
          <Records
            headers={[p.title, tab === "members" ? p.member : p.category, p.date, p.status]}
            emptyTitle={p.none}
            rows={items.map((r) => ({
              id: r.id,
              onOpen: () => setDetail(r.id),
              cells: [
                r.title,
                r.kind === "card"
                  ? (db.students.find((s) => s.id === r.memberId)?.fullName ?? "—")
                  : recordCategory(r),
                r.date ? <DateText iso={r.date} /> : <DateText iso={r.createdAt} />,
                recordStatus(r),
              ],
            }))}
          />
        )}
        {!quick && manage && tab !== "home" && (
          <Fab label={actionLabel} onClick={() => make(primaryKind, tab === "completed")} />
        )}
        {(editor || (quickOpen && quickInitial)) && (
          <RecordEditor
            initial={editor ?? quickInitial ?? emptyRecord("song", tenantId, "")}
            onClose={() => {
              setEditor(null);
              setQuickOpen(false);
            }}
          />
        )}
        {current && !editor && (
          <RecordDetail
            record={current}
            manage={manage}
            onClose={() => setDetail(null)}
            onEdit={() => {
              setEditor({
                ...current,
                ...(current.kind === "message" && messagePublished(current, now)
                  ? { status: "published" as const }
                  : {}),
              });
              setDetail(null);
            }}
          />
        )}
      </div>
    </RequirePerm>
  );
}
