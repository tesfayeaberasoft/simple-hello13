import { useState, type ReactNode } from "react";
import { SlidersHorizontal } from "lucide-react";
import { Panel } from "@/components/common/Panel";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  SafeDialogContent,
  safeDialog,
} from "@/components/common/AdaptiveDialog";
import { t } from "@/i18n";

/**
 * Filters: inline card on tablet/desktop; on phones a compact "filter" button
 * that opens the same controls in a bottom sheet (changes apply live).
 */
export function FilterBar({ children, summary }: { children: ReactNode; summary?: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Panel className="hidden w-full min-w-0 md:block">
        <div className="grid min-w-0 gap-3 sm:grid-cols-2 [&>*]:min-w-0">{children}</div>
      </Panel>
      <div className="flex items-center gap-2 md:hidden">
        <Button type="button" variant="outline" className="tap gap-2 rounded-full bg-card px-4" onClick={() => setOpen(true)}>
          <SlidersHorizontal className="h-4 w-4 text-brand-deep" />
          {t.actions.filter}
        </Button>
        {summary && <div className="min-w-0 flex-1 truncate text-sm text-muted-foreground">{summary}</div>}
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <SafeDialogContent className="max-h-[90vh] max-w-lg flex flex-col overflow-hidden md:hidden">
          <DialogHeader className={safeDialog.header}>
            <DialogTitle>{t.actions.filter}</DialogTitle>
            <DialogDescription>{t.labels.noDataHint}</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <div className="space-y-4 [&>div]:grid-cols-1">{children}</div>
          </DialogBody>
          <DialogFooter className={safeDialog.footer}>
            <Button type="button" className="tap w-full" onClick={() => setOpen(false)}>
              {t.actions.confirm}
            </Button>
          </DialogFooter>
        </SafeDialogContent>
      </Dialog>
    </>
  );
}
