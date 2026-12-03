import { useState } from "react";
import { ArrowLeft, ExternalLink, Music } from "lucide-react";
import { useDb } from "@/stores/db";
import { t } from "@/i18n";
import { community as c } from "@/i18n/am/community";
import { matchesAny } from "@/lib/amharic-search";
import { safeMaterialUrl } from "@/lib/rules/phase3";
import type { Phase3Record } from "@/types/phase3";
import type { Quick } from "@/components/quick/quick";
import { RequirePerm } from "@/components/common/RequirePerm";
import { PageHeader } from "@/components/common/PageHeader";
import { SearchInput } from "@/components/common/SearchInput";
import { FilterBar } from "@/components/common/FilterBar";
import { Field } from "@/components/common/Field";
import { Panel } from "@/components/common/Panel";
import { EmptyState } from "@/components/common/EmptyState";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  SafeDialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogBody,
  DialogFooter,
  safeDialog,
} from "@/components/common/AdaptiveDialog";
import { selectClass } from "@/components/finance/ModuleUi";

function MaterialLink({ record }: { record: Phase3Record }) {
  if (!record.url || !safeMaterialUrl(record.url)) return null;
  return (
    <Button asChild variant="outline" className="tap">
      <a href={record.url} target="_blank" rel="noopener noreferrer">
        <ExternalLink className="h-4 w-4" />
        {c.openMaterial}
      </a>
    </Button>
  );
}

function SongReading({ record, onBack }: { record: Phase3Record; onBack?: () => void }) {
  return (
    <article className="min-w-0 space-y-5">
      {onBack && (
        <Button type="button" variant="ghost" className="tap -ml-2" onClick={onBack}>
          <ArrowLeft className="h-4 w-4" />
          {c.library}
        </Button>
      )}
      <dl className="grid gap-3 rounded-2xl bg-muted/60 p-4 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-xs text-muted-foreground">{c.category}</dt>
          <dd className="mt-1 break-words font-medium text-navy">{record.category || "—"}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">{c.author}</dt>
          <dd className="mt-1 break-words font-medium text-navy">{record.authorName || "—"}</dd>
        </div>
      </dl>
      <section aria-label={c.lyrics}>
        <h3 className="mb-2 text-sm font-semibold text-navy">{c.lyrics}</h3>
        <p className="whitespace-pre-wrap break-words text-base leading-8 text-foreground [overflow-wrap:anywhere]">
          {record.body}
        </p>
      </section>
      <MaterialLink record={record} />
    </article>
  );
}

/** Clean member-facing song and lyrics library, deliberately separate from department administration. */
export function MezmurLibraryPage({ quick }: { quick?: Quick }) {
  const db = useDb();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const tenantId = db.tenantId ?? "school-baja";
  const songs = db.phase3Records.filter(
    (record) => record.tenant_id === tenantId && record.kind === "song" && record.status === "approved",
  );
  const categories = [...new Set(songs.map((record) => record.category).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b),
  );
  const filtered = songs.filter(
    (record) =>
      matchesAny([record.title, record.body, record.category, record.authorName], query) &&
      (!category || record.category === category),
  );
  const selected = songs.find((record) => record.id === selectedId);

  const list = (
    <>
      <div className="space-y-3">
        <SearchInput value={query} onChange={setQuery} className="sm:max-w-md" />
        <FilterBar summary={`${filtered.length} ${c.mezmur}`}>
          <Field label={c.category}>
            <select className={selectClass} value={category} onChange={(event) => setCategory(event.target.value)}>
              <option value="">{c.all}</option>
              {categories.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </Field>
        </FilterBar>
      </div>
      {filtered.length ? (
        <div className="grid min-w-0 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((record) => (
            <Panel key={record.id} onOpen={() => setSelectedId(record.id)} className="flex min-h-48 flex-col">
              <div className="flex flex-1 flex-col gap-3">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-accent text-brand-deep">
                  <Music className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-brand-deep">{record.category}</p>
                  <h2 className="mt-1 break-words font-display text-lg font-bold text-navy [overflow-wrap:anywhere]">
                    {record.title}
                  </h2>
                </div>
                <p className="line-clamp-3 whitespace-pre-wrap break-words text-sm leading-6 text-muted-foreground">
                  {record.body}
                </p>
                <p className="mt-auto break-words text-xs text-muted-foreground">
                  {c.author}: {record.authorName}
                </p>
              </div>
            </Panel>
          ))}
        </div>
      ) : (
        <Panel>
          <EmptyState title={c.libraryEmpty} hint={c.emptyHint} icon={Music} />
        </Panel>
      )}
    </>
  );

  if (quick) {
    return (
      <RequirePerm perm="mezmur.library">
        <Dialog open onOpenChange={(open) => { if (!open) quick.onDone(); }}>
          <SafeDialogContent className="sm:max-w-3xl">
            <DialogHeader className={safeDialog.header}>
              <DialogTitle>{selected?.title ?? quick.title ?? t.nav.mezmur}</DialogTitle>
              <DialogDescription>{c.libraryHint}</DialogDescription>
            </DialogHeader>
            <DialogBody>
              {selected ? <SongReading record={selected} onBack={() => setSelectedId(null)} /> : <div className="space-y-5">{list}</div>}
            </DialogBody>
            <DialogFooter className={safeDialog.footer}>
              <Button variant="outline" className="tap" onClick={quick.onDone}>{c.close}</Button>
            </DialogFooter>
          </SafeDialogContent>
        </Dialog>
      </RequirePerm>
    );
  }

  return (
    <RequirePerm perm="mezmur.library">
      <div className="min-w-0 space-y-5">
        <PageHeader title={t.nav.mezmur} description={c.libraryHint} icon={Music} />
        {list}
      </div>
      {selected && (
        <Dialog open onOpenChange={(open) => { if (!open) setSelectedId(null); }}>
          <SafeDialogContent className="sm:max-w-2xl">
            <DialogHeader className={safeDialog.header}>
              <DialogTitle>{selected.title}</DialogTitle>
              <DialogDescription>{selected.category}</DialogDescription>
            </DialogHeader>
            <DialogBody>
              <SongReading record={selected} />
            </DialogBody>
            <DialogFooter className={safeDialog.footer}>
              <Button variant="outline" className="tap" onClick={() => setSelectedId(null)}>{c.close}</Button>
            </DialogFooter>
          </SafeDialogContent>
        </Dialog>
      )}
    </RequirePerm>
  );
}
