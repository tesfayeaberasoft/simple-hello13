import { useEffect, useMemo, useState } from "react";
import { Archive, Download, Eye, FileText, Plus } from "lucide-react";
import { toast } from "sonner";
import type { StudentDocument } from "@/features/membership/types/membership.types";
import { documentDownloadUrl, readStudentDocumentFile, saveStudentDocumentFile } from "@/features/membership/services/studentDocumentStorage";
import { useCan, useCurrentUser } from "@/hooks/use-session";
import { submitOrQueue } from "@/lib/sync-queue";
import { uuid } from "@/lib/format";
import { useDb } from "@/stores/db";
import { t } from "@/i18n";
import { DateText } from "@/components/common/DateText";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/common/Field";
import { Input } from "@/components/ui/input";
import { Editor } from "@/components/finance/ModuleUi";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  safeDialog,
} from "@/components/common/AdaptiveDialog";

const ml = t.membershipLeadership;
type DocumentDraft = { title: string; documentType: string; notes: string; file: File | null };

export function StudentDocuments({ studentId }: { studentId: string }) {
  const tenantId = useDb((state) => state.tenantId);
  const documents = useDb((state) => state.studentDocuments);
  const users = useDb((state) => state.users);
  const canManage = useCan("membership.manage");
  const user = useCurrentUser();
  const [draft, setDraft] = useState<DocumentDraft | null>(null);
  const [pendingArchive, setPendingArchive] = useState<StudentDocument | null>(null);
  const [preview, setPreview] = useState<StudentDocument | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const rows = useMemo(
    () => documents
      .filter((document) => document.tenant_id === tenantId && document.studentId === studentId)
      .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt)),
    [documents, studentId, tenantId],
  );

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    setPreviewUrl(null);
    if (!preview) return;
    void readStudentDocumentFile(preview).then((file) => {
      if (!file) {
        if (active) toast.error(ml.documentErrors.fileMissing);
        return;
      }
      objectUrl = URL.createObjectURL(file);
      if (active) setPreviewUrl(objectUrl);
      else URL.revokeObjectURL(objectUrl);
    }).catch((error: unknown) => {
      if (active) toast.error(error instanceof Error ? error.message : ml.documentErrors.fileMissing);
    });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [preview]);

  const upload = async () => {
    if (!tenantId || !user || !draft?.file || !draft.title.trim() || !draft.documentType.trim()) {
      toast.error(t.validation.required);
      return;
    }
    setBusy(true);
    const id = uuid();
    try {
      const storageKey = await saveStudentDocumentFile(tenantId, id, draft.file);
      const document: StudentDocument = {
        id,
        tenant_id: tenantId,
        studentId,
        title: draft.title.trim(),
        documentType: draft.documentType.trim(),
        notes: draft.notes.trim(),
        fileName: draft.file.name,
        mimeType: draft.file.type,
        fileSize: draft.file.size,
        storageKey,
        uploadedAt: new Date().toISOString(),
        uploadedBy: user.id,
        status: "active",
        syncStatus: "pending",
      };
      const result = await submitOrQueue({ kind: "membership_document_upload", data: document }, ml.addDocument);
      if (!result.ok) {
        toast.error(result.error || ml.documentErrors.uploadFailed);
        if (result.conflict) setDraft(null);
        return;
      }
      toast.success(result.queued ? ml.queued : t.phase2.membership.saved);
      setDraft(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : ml.documentErrors.uploadFailed);
    } finally {
      setBusy(false);
    }
  };

  const archive = async () => {
    if (!pendingArchive) return;
    setBusy(true);
    try {
      const result = await submitOrQueue(
        { kind: "membership_document_archive", data: pendingArchive },
        ml.archiveDocument,
      );
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(result.queued ? ml.queued : t.phase2.membership.saved);
      setPendingArchive(null);
    } finally {
      setBusy(false);
    }
  };

  const download = async (document: StudentDocument) => {
    try {
      const url = await documentDownloadUrl(document);
      if (!url) {
        toast.error(ml.documentErrors.fileMissing);
        return;
      }
      const anchor = window.document.createElement("a");
      anchor.href = url;
      anchor.download = document.fileName;
      window.document.body.append(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : ml.documentErrors.fileMissing);
    }
  };

  if (!canManage) return <p role="alert" className="text-sm text-muted-foreground">{t.toast.noPermission}</p>;

  return (
    <section className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">{ml.documentHelp}</p>
        <Button type="button" className="tap min-h-11 whitespace-normal" onClick={() => setDraft({ title: "", documentType: "", notes: "", file: null })}>
          <Plus className="h-4 w-4 shrink-0" />{ml.addDocument}
        </Button>
      </div>
      {rows.length ? (
        <ul className="grid min-w-0 gap-3 sm:grid-cols-2">
          {rows.map((document) => (
            <li key={document.id} className="min-w-0 rounded-xl border bg-card p-3">
              <div className="flex min-w-0 items-start gap-3">
                <FileText className="mt-1 h-5 w-5 shrink-0 text-primary" />
                <div className="min-w-0 flex-1">
                  <h3 className="break-words font-semibold text-navy">{document.title}</h3>
                  <p className="break-words text-sm text-muted-foreground">{document.documentType} · {document.fileName}</p>
                  {document.notes && <p className="mt-2 break-words text-sm">{document.notes}</p>}
                  <dl className="mt-2 grid gap-1 text-xs text-muted-foreground">
                    <div className="flex flex-wrap gap-1"><dt>{ml.uploadDate}:</dt><dd><DateText iso={document.uploadedAt} /></dd></div>
                    <div className="flex flex-wrap gap-1"><dt>{ml.uploadedBy}:</dt><dd>{users.find((row) => row.id === document.uploadedBy)?.fullName ?? document.uploadedBy}</dd></div>
                    <div className="flex flex-wrap gap-1"><dt>{ml.documentSync[document.syncStatus]}</dt>{document.status === "archived" && <dd>· {ml.documentArchived}</dd>}</div>
                  </dl>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button type="button" variant="outline" className="tap min-h-10" onClick={() => setPreview(document)}><Eye className="h-4 w-4" />{ml.preview}</Button>
                <Button type="button" variant="outline" className="tap min-h-10" onClick={() => void download(document)}><Download className="h-4 w-4" />{ml.download}</Button>
                {document.status === "active" && <Button type="button" variant="outline" className="tap min-h-10" onClick={() => setPendingArchive(document)}><Archive className="h-4 w-4" />{ml.archiveDocument}</Button>}
              </div>
            </li>
          ))}
        </ul>
      ) : <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">{ml.noDocuments}</p>}

      {draft && <Editor title={ml.addDocument} close={() => setDraft(null)} submit={upload} busy={busy}>
        <Field label={ml.documentTitle}><Input autoFocus required maxLength={120} className="tap min-h-11" value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} /></Field>
        <Field label={ml.documentType}><Input required maxLength={80} className="tap min-h-11" value={draft.documentType} onChange={(event) => setDraft({ ...draft, documentType: event.target.value })} /></Field>
        <Field label={ml.documentNotes}><textarea className="min-h-24 w-full rounded-xl border border-input bg-card p-3 text-sm" maxLength={1000} value={draft.notes} onChange={(event) => setDraft({ ...draft, notes: event.target.value })} /></Field>
        <Field label={ml.chooseFile}><Input required type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="tap min-h-11 h-auto py-2" onChange={(event) => setDraft({ ...draft, file: event.target.files?.[0] ?? null })} /></Field>
        <p className="text-xs text-muted-foreground">{ml.documentFileLimit}</p>
      </Editor>}

      {pendingArchive && <Editor title={ml.archiveDocument} close={() => setPendingArchive(null)} submit={archive} busy={busy}>
        <p className="break-words rounded-xl bg-accent p-3 text-sm text-navy">{ml.confirmDocumentArchive}: {pendingArchive.title}</p>
      </Editor>}

      {preview && <Dialog open onOpenChange={(open) => { if (!open) setPreview(null); }}>
        <DialogContent className="mx-auto flex max-h-[90dvh] w-full max-w-4xl flex-col gap-0 overflow-hidden p-0">
          <DialogHeader className={safeDialog.header}>
            <DialogTitle className="break-words">{preview.title}</DialogTitle>
            <DialogDescription>{preview.fileName}</DialogDescription>
          </DialogHeader>
          <DialogBody className="flex min-h-0 flex-1 justify-center overflow-auto">
            {previewUrl && preview.mimeType.startsWith("image/") ? (
              <img src={previewUrl} alt={preview.title} className="max-h-full max-w-full object-contain" />
            ) : previewUrl ? (
              <iframe title={preview.title} src={previewUrl} className="min-h-[60vh] w-full border-0" />
            ) : <p role="status" className="text-sm text-muted-foreground">{ml.documentLoading}</p>}
          </DialogBody>
        </DialogContent>
      </Dialog>}
    </section>
  );
}
