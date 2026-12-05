import { Children, useState, type ReactNode } from "react";
import { SlidersHorizontal } from "lucide-react";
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
      <div className="hidden w-full min-w-0 border-y border-border py-5 md:block">
        <div className={Children.count(children) > 1 ? "grid min-w-0 items-end gap-4 sm:grid-cols-2 xl:grid-cols-3 [&>*]:min-w-0" : "grid min-w-0 gap-4 [&>*]:min-w-0"}>{children}</div>
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-3 md:hidden">
        <Button type="button" variant="outline" className="tap gap-2 rounded-full bg-card px-4" onClick={() => setOpen(true)}>
          <SlidersHorizontal className="h-4 w-4 text-brand-deep" />
          {t.actions.filter}
        </Button>
        {summary && <div className="min-w-0 flex-1 break-words text-sm leading-relaxed text-muted-foreground">{summary}</div>}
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
