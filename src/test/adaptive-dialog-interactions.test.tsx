import { useState } from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Dialog, DialogBody, DialogFooter, DialogHeader, DialogTitle, SafeDialogContent, safeDialog } from "@/components/common/AdaptiveDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { t } from "@/i18n";

afterEach(cleanup);

function Editor({ save }: { save: (value: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("ሙከራ");
  return <Dialog open><SafeDialogContent>
    <DialogHeader className={safeDialog.header}><DialogTitle>{t.actions.edit}</DialogTitle></DialogHeader>
    {editing ? <form onSubmit={(event) => { event.preventDefault(); save(value); setEditing(false); }} className="flex min-h-0 flex-1 flex-col">
      <DialogBody><Input aria-label={t.labels.fullName} value={value} onChange={(event) => setValue(event.target.value)} /></DialogBody>
      <DialogFooter className={safeDialog.footer}><Button type="submit">{t.actions.save}</Button></DialogFooter>
    </form> : <><DialogBody><p>{value}</p></DialogBody><DialogFooter className={safeDialog.footer}><Button onClick={() => setEditing(true)}>{t.actions.edit}</Button></DialogFooter></>}
  </SafeDialogContent></Dialog>;
}

describe("shared adaptive form/detail interaction preservation", () => {
  it("keeps the same dialog and entered value through inspection, editing and save", () => {
    const save = vi.fn();
    render(<Editor save={save} />);
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: t.actions.edit }));
    fireEvent.change(within(dialog).getByRole("textbox", { name: t.labels.fullName }), { target: { value: "ተስፋዬ" } });
    fireEvent.click(within(dialog).getByRole("button", { name: t.actions.save }));
    expect(save).toHaveBeenCalledExactlyOnceWith("ተስፋዬ");
    expect(screen.getByRole("dialog")).toBe(dialog);
    expect(within(dialog).queryByRole("textbox")).toBeNull();
    expect(within(dialog).getByText("ተስፋዬ")).toBeVisible();
  });

  it("preserves an action-only form's submit handler and close action", () => {
    const submit = vi.fn();
    const close = vi.fn();
    render(<Dialog open onOpenChange={close}><SafeDialogContent sizing="form">
      <DialogHeader><DialogTitle>{t.actions.save}</DialogTitle></DialogHeader>
      <DialogBody><Button onClick={submit}>{t.actions.save}</Button></DialogBody>
    </SafeDialogContent></Dialog>);
    fireEvent.click(screen.getByRole("button", { name: t.actions.save }));
    expect(submit).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole("button", { name: t.actions.close }));
    expect(close).toHaveBeenCalledExactlyOnceWith(false);
  });
});