import type { ReactNode } from "react";
import { t } from "@/i18n";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogFooter, DialogHeader, DialogTitle, SafeDialogContent, safeDialog } from "@/components/common/AdaptiveDialog";

/** Viewport-safe read-only detail with sticky header/footer. */
export function HistoryDetail({ title, open, onClose, children }: { title: string; open: boolean; onClose: () => void; children: ReactNode }) {
  return <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
    <SafeDialogContent className="sm:max-w-2xl">
      <DialogHeader className={safeDialog.header}><DialogTitle className="break-words">{title}</DialogTitle></DialogHeader>
      <DialogBody className="space-y-5">{children}</DialogBody>
      <DialogFooter className={safeDialog.footer}><Button variant="outline" className="tap" onClick={onClose}>{t.actions.close}</Button></DialogFooter>
    </SafeDialogContent>
  </Dialog>;
}

export function DetailSection({ title, children }: { title: string; children: ReactNode }) {
  return <section className="min-w-0"><h3 className="mb-2 text-sm font-semibold text-navy">{title}</h3>{children}</section>;
}

export function Facts({ items }: { items: [string, ReactNode][] }) {
  return <dl className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">{items.map(([k, v]) => <div key={k} className="min-w-0 rounded-xl bg-muted/50 p-3">
    <dt className="text-xs text-muted-foreground">{k}</dt><dd className="mt-1 break-words text-sm font-medium text-navy">{v}</dd></div>)}</dl>;
}
