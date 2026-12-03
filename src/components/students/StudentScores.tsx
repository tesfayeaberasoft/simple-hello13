import { useState } from 'react';
import { cn } from '@/lib/utils';
import { GraduationCap } from 'lucide-react';
import { useDb } from '@/stores/db';
import { useCurrentUser } from '@/hooks/use-session';
import { studentPublishedResults } from '@/lib/rules/score-publication';
import { t } from '@/i18n';
import { Button } from '@/components/ui/button';
import { Records } from '@/components/finance/ModuleUi';
import { EmptyState } from '@/components/common/EmptyState';
import { Dialog, SafeDialogContent, DialogHeader, DialogTitle, DialogDescription, DialogBody, DialogFooter, safeDialog } from '@/components/common/AdaptiveDialog';

export function StudentScoresButton({ className }: { className?: string }) {
  const db = useDb(), user = useCurrentUser();
  const [open, setOpen] = useState(false);
  const e = t.phase2.education;
  const student = db.students.find(s => s.id === user?.studentId);
  const yearId = db.classes.find(c => c.id === student?.classId)?.academicYearId;
  const sent = studentPublishedResults(db.scorePublications, user, student, db.tenantId, db.tenantSlug, yearId);
  return <Dialog open={open} onOpenChange={setOpen}>
    <Button variant="secondary" className={cn("tap max-w-full", className)} onClick={() => setOpen(true)}><GraduationCap className="h-4 w-4 shrink-0" aria-hidden /><span className="min-w-0 break-words">{e.viewScores}</span></Button>
    {open && <SafeDialogContent>
      <DialogHeader className={safeDialog.header}><DialogTitle>{e.myScores}</DialogTitle><DialogDescription>{student?.fullName ?? e.student}</DialogDescription></DialogHeader>
      <DialogBody className="space-y-4">
        {sent ? <>
          <Records headers={[e.subject, e.score100, e.rank]} emptyTitle={e.noScores} rows={sent.result.subjects.map(s => ({ id: s.subject, cells: [s.subject, String(s.score), String(s.rank)] }))} />
          {sent.result.subjects.length > 1 && <dl className="grid grid-cols-2 gap-3 border-t pt-4"><div><dt className="text-sm text-muted-foreground">{e.average}</dt><dd className="text-2xl font-bold text-navy">{sent.result.average}</dd></div><div><dt className="text-sm text-muted-foreground">{e.averageRank}</dt><dd className="text-2xl font-bold text-brand">{sent.result.rank}</dd></div></dl>}
        </> : <EmptyState title={e.unpublished} />}
      </DialogBody>
      <DialogFooter className={safeDialog.footer}><Button variant="outline" onClick={() => setOpen(false)}>{t.phase2.common.close}</Button></DialogFooter>
    </SafeDialogContent>}
  </Dialog>;
}