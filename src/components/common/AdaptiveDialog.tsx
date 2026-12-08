import * as React from "react";
import { Drawer as Vaul } from "vaul";
import { X } from "lucide-react";
import * as Base from "@/components/ui/dialog";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";
import { t } from "@/i18n";
import { dialogTier, profileDialog, type DialogSizing, type DialogTier } from "@/lib/ui/dialog-sizing";

/**
 * Drop-in replacement for the shadcn Dialog parts: a centered modal on tablet/desktop
 * and a native-style slide-up bottom sheet on phones (< 768px).
 */
const SheetMode = React.createContext(false);

type RootProps = React.ComponentProps<typeof Base.Dialog>;

export function Dialog({ children, open, defaultOpen, onOpenChange, modal }: RootProps) {
  const mobile = useIsMobile();
  const shared = {
    ...(open === undefined ? {} : { open }),
    ...(defaultOpen === undefined ? {} : { defaultOpen }),
    ...(onOpenChange ? { onOpenChange } : {}),
    ...(modal === undefined ? {} : { modal }),
  };
  if (mobile) {
    return (
      <SheetMode.Provider value>
        <Vaul.Root {...shared}>{children}</Vaul.Root>
      </SheetMode.Provider>
    );
  }
  return (
    <SheetMode.Provider value={false}>
      <Base.Dialog {...shared}>{children}</Base.Dialog>
    </SheetMode.Provider>
  );
}

type AdaptiveDialogContentProps = React.ComponentPropsWithoutRef<typeof Base.DialogContent> & {
  fixedBody?: boolean;
  sheetClassName?: string;
  /** Auto measures fields, toggles and tables; explicit tiers pin the desktop width. */
  sizing?: DialogSizing;
};

export const DialogContent = React.forwardRef<HTMLDivElement, AdaptiveDialogContentProps>(
  ({ className, children, overlayClassName, fixedBody = false, sheetClassName, sizing = "auto", ...props }, ref) => {
    const sheet = React.useContext(SheetMode);
    const [node, setNode] = React.useState<HTMLDivElement | null>(null);
    const [tier, setTier] = React.useState<DialogTier>(sizing === "form" ? "compact" : sizing === "auto" || sizing === "detail" ? "detail" : sizing);
    const setRefs = React.useCallback((node: HTMLDivElement | null) => {
      setNode(node);
      if (typeof ref === "function") ref(node);
      else if (ref) ref.current = node;
    }, [ref]);
    React.useLayoutEffect(() => {
      const el = node;
      if (sheet || !el) return;
      const update = () => setTier(dialogTier(sizing, profileDialog(el)));
      update();
      const observer = new MutationObserver(update);
      observer.observe(el, { childList: true, subtree: true, attributes: true, attributeFilter: ["disabled", "readonly", "aria-disabled"] });
      return () => observer.disconnect();
    }, [sheet, sizing, node]);
    if (!sheet) {
      return (
        <Base.DialogContent ref={setRefs} data-ssms-dialog-sizing={sizing} data-ssms-dialog-tier={tier} {...(overlayClassName ? { overlayClassName } : {})} className={cn("rounded-lg border-border bg-card shadow-lift", className)} {...props}>
          {children}
        </Base.DialogContent>
      );
    }
    const hideClose = className?.includes("[&>button]:hidden");
    return (
      <Vaul.Portal>
        <Vaul.Overlay className={cn("fixed inset-0 z-50 bg-navy-deep/60 backdrop-blur-[2px]", overlayClassName)} />
        <Vaul.Content
          ref={ref}
          className={cn("fixed inset-x-0 bottom-0 z-50 flex max-h-[90dvh] w-full min-w-0 max-w-[100vw] flex-col overflow-hidden rounded-t-2xl border-t border-border bg-card text-card-foreground shadow-lift outline-none", sheetClassName)}
          {...props}
        >
          <div className="mx-auto mt-3 mb-1 h-1 w-10 shrink-0 rounded-full bg-border" aria-hidden />
          {!hideClose && (
            <Vaul.Close className="tap absolute right-2 top-2 z-10 grid place-items-center rounded-md bg-card text-muted-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <X className="h-5 w-5" />
              <span className="sr-only">{t.actions.close}</span>
            </Vaul.Close>
          )}
          <div className={cn(
            "min-h-0 min-w-0 flex-1 overflow-x-hidden",
            fixedBody
              ? "flex flex-col overflow-hidden"
              : "overflow-y-auto overscroll-contain px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-3",
          )}>
            {children}
          </div>
        </Vaul.Content>
      </Vaul.Portal>
    );
  },
);
DialogContent.displayName = "AdaptiveDialogContent";

export function DialogHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  const sheet = React.useContext(SheetMode);
  return <div data-dialog-header className={cn("flex min-w-0 shrink-0 flex-col space-y-2 pr-10 text-left", sheet && "mb-4", className)} {...props} />;
}

export function DialogFooter({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div data-dialog-footer className={cn("flex min-w-0 shrink-0 flex-col-reverse gap-2 sm:flex-row sm:flex-wrap sm:justify-end [&>*]:min-w-0 [&>*]:max-w-full", className)} {...props} />;
}

export const DialogTitle = React.forwardRef<HTMLHeadingElement, React.ComponentPropsWithoutRef<typeof Base.DialogTitle>>(
  ({ className, ...props }, ref) => {
    const sheet = React.useContext(SheetMode);
    const cls = cn("break-words font-display text-lg font-bold leading-relaxed text-navy", className);
    return sheet ? <Vaul.Title ref={ref} className={cls} {...props} /> : <Base.DialogTitle ref={ref} className={cls} {...props} />;
  },
);
DialogTitle.displayName = "AdaptiveDialogTitle";

export const DialogDescription = React.forwardRef<HTMLParagraphElement, React.ComponentPropsWithoutRef<typeof Base.DialogDescription>>(
  ({ className, ...props }, ref) => {
    const sheet = React.useContext(SheetMode);
    const cls = cn("break-words text-sm leading-relaxed text-muted-foreground", className);
    return sheet ? <Vaul.Description ref={ref} className={cls} {...props} /> : <Base.DialogDescription ref={ref} className={cls} {...props} />;
  },
);
DialogDescription.displayName = "AdaptiveDialogDescription";

/** Shared viewport-safe modal pattern: fixed header/footer, scrolling body, capped at 90vh. */
export const safeDialog = {
  overlay: "overflow-y-auto p-3 sm:p-6",
  content: "mx-auto flex max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg flex-col gap-0 overflow-hidden p-0 sm:max-w-xl",
  sheet: "mx-auto max-h-[90dvh] w-full max-w-xl overflow-hidden p-0",
  header: "mb-0 shrink-0 border-b bg-card px-4 py-5 pr-14 sm:pl-6 sm:pr-14",
  body: "min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-4 py-5 sm:px-6",
  footer: "shrink-0 gap-3 border-t bg-muted/40 px-4 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6",
} as const;

export const SafeDialogContent = React.forwardRef<HTMLDivElement, AdaptiveDialogContentProps>(
  ({ className, overlayClassName, sheetClassName, ...props }, ref) => (
    <DialogContent
      ref={ref}
      fixedBody
      overlayClassName={cn(safeDialog.overlay, overlayClassName)}
      className={cn(safeDialog.content, className)}
      sheetClassName={cn(safeDialog.sheet, sheetClassName)}
      {...props}
    />
  ),
);
SafeDialogContent.displayName = "SafeDialogContent";

export function DialogBody({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div data-dialog-body className={cn(safeDialog.body, className)} {...props} />;
}
