import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Ban, CheckCircle2, Pencil, Plus, UserPlus, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogBody, SafeDialogContent, safeDialog } from "@/components/common/AdaptiveDialog";
import { Field } from "@/components/common/Field";
import { StatusBadge } from "@/components/common/StatusBadge";
import { useTenant } from "@/stores/tenant";
import { usePlatform } from "@/stores/platform";
import { suggestSlug, validateManager, validateSchool, type SchoolInput } from "@/lib/rules/schools";
import { generateTempPassword } from "@/lib/rules/accounts";
import type { School } from "@/types/tenant";
import { t } from "@/i18n";
import { BrandingImageInput } from "@/components/tenant/BrandingImageInput";
import { saveBrandingImage, removeBrandingImage } from "@/lib/branding-images";
import { persistBrandingImages } from "@/lib/rules/branding";

export const Route = createFileRoute("/system-admin/_console/schools")({
  head: () => ({
    meta: [
      { title: "ሰንበት ትምህርት ቤቶች — የመድረክ አስተዳደር" },
      { name: "description", content: "የተመዘገቡ ሰንበት ትምህርት ቤቶችን ይመዝግቡ፣ ያስተካክሉ፣ ያግዱ እና ሰብሳቢ ይመድቡ" },
      { property: "og:title", content: "ሰንበት ትምህርት ቤቶች — የመድረክ አስተዳደር" },
      { property: "og:description", content: "የተመዘገቡ ሰንበት ትምህርት ቤቶችን ማስተዳደሪያ" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SchoolsPage,
});

const s = t.systemAdmin;
const err = (code?: string) => (code ? (code === "format" ? s.errors["format"] : s.errors[code]) ?? code : undefined);

function statusBadge(x: School) {
  return <StatusBadge label={x.status === "active" ? t.tenant.statusActive : t.tenant.statusSuspended} tone={x.status === "active" ? "success" : "danger"} />;
}

function SchoolsPage() {
  const schools = useTenant((x) => x.schools);
  const managers = usePlatform((x) => x.managers);
  const [q, setQ] = useState("");
  const [form, setForm] = useState<{ school?: School } | null>(null);
  const [detail, setDetail] = useState<string | null>(null);
  const [assign, setAssign] = useState<School | null>(null);
  const shown = useMemo(
    () => schools.filter((x) => !q.trim() || x.schoolName.includes(q.trim()) || x.slug.includes(q.trim().toLowerCase())),
    [schools, q],
  );
  const detailSchool = schools.find((x) => x.id === detail);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-navy">{s.schools}</h1>
        <Button onClick={() => setForm({})}><Plus className="mr-1 h-4 w-4" />{s.registerSchool}</Button>
      </div>
      <Input placeholder={s.search} value={q} onChange={(e) => setQ(e.target.value)} className="max-w-sm bg-white" />
      {shown.length === 0 ? (
        <p className="rounded-lg border bg-white p-6 text-center text-muted-foreground">{s.noSchools}</p>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {shown.map((x) => {
            const mgr = managers.find((m) => m.schoolId === x.id);
            return (
              <button key={x.id} type="button" onClick={() => setDetail(x.id)} className="row-click rounded-lg border border-black/10 bg-white p-4 text-left shadow-sm hover:border-brand">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-bold text-navy">{x.schoolName}</p>
                  {statusBadge(x)}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">/{x.slug} · {x.location} · {x.phone}</p>
                <p className="mt-2 text-xs">{s.manager}: <span className="font-medium">{mgr?.fullName ?? s.noManager}</span></p>
              </button>
            );
          })}
        </div>
      )}

      {form && <SchoolForm school={form.school} onClose={() => setForm(null)} />}
      {assign && <ManagerForm school={assign} onClose={() => setAssign(null)} />}
      <Dialog open={!!detailSchool} onOpenChange={(o) => !o && setDetail(null)}>
        <SafeDialogContent data-testid="school-detail-dialog">
          {detailSchool && (
            <>
              <DialogHeader className={safeDialog.header}><DialogTitle>{s.schoolDetail}</DialogTitle></DialogHeader>
              <DialogBody>
              <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 break-words text-sm">
                <dt className="text-muted-foreground">{s.schoolName}</dt><dd className="font-medium">{detailSchool.schoolName}</dd>
                <dt className="text-muted-foreground">{s.slug}</dt><dd>/{detailSchool.slug}</dd>
                <dt className="text-muted-foreground">{s.location}</dt><dd>{detailSchool.location}</dd>
                <dt className="text-muted-foreground">{s.phone}</dt><dd>{detailSchool.phone}</dd>
                <dt className="text-muted-foreground">{s.email}</dt><dd>{detailSchool.email || "—"}</dd>
                <dt className="text-muted-foreground">{s.status}</dt><dd>{statusBadge(detailSchool)}</dd>
                <dt className="text-muted-foreground">{s.managerTitle}</dt>
                <dd>{managers.find((m) => m.schoolId === detailSchool.id)?.fullName ?? s.noManager}</dd>
              </dl>
              </DialogBody>
              <DialogFooter className={`${safeDialog.footer} flex-wrap`}>
                <Button variant="outline" onClick={() => setDetail(null)}>{t.actions.cancel}</Button>
                <Button variant="outline" onClick={() => { setForm({ school: detailSchool }); setDetail(null); }}><Pencil className="mr-1 h-4 w-4" />{s.edit}</Button>
                <Button variant="outline" onClick={() => { setAssign(detailSchool); setDetail(null); }}><UserPlus className="mr-1 h-4 w-4" />{s.assignManager}</Button>
                <StatusToggle school={detailSchool} />
              </DialogFooter>
            </>
          )}
        </SafeDialogContent>
      </Dialog>
    </div>
  );
}

function StatusToggle({ school }: { school: School }) {
  const setStatus = useTenant((x) => x.setStatus);
  const suspending = school.status === "active";
  return (
    <Button
      variant={suspending ? "destructive" : "default"}
      onClick={() => {
        if (!window.confirm(suspending ? s.confirmSuspend : s.confirmActivate)) return;
        setStatus(school.id, suspending ? "suspended" : "active");
        toast.success(s.statusChanged);
      }}
    >
      {suspending ? <Ban className="mr-1 h-4 w-4" /> : <CheckCircle2 className="mr-1 h-4 w-4" />}
      {suspending ? s.suspend : s.activate}
    </Button>
  );
}

function SchoolForm({ school, onClose }: { school?: School | undefined; onClose: () => void }) {
  const schools = useTenant((x) => x.schools);
  const registerSchool = useTenant((x) => x.registerSchool);
  const updateSchool = useTenant((x) => x.updateSchool);
  const [schoolId] = useState(() => school?.id ?? `school-${crypto.randomUUID()}`);
  const [images, setImages] = useState({ logo_url: school?.logo_url ?? "", login_bg_url: school?.login_bg_url ?? "" });
  const [imageBusy, setImageBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [v, setV] = useState<SchoolInput>({
    schoolName: school?.schoolName ?? "", slug: school?.slug ?? "", location: school?.location ?? "",
    phone: school?.phone ?? "", email: school?.email ?? "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (k: keyof SchoolInput) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setV((p) => ({ ...p, [k]: k === "slug" ? e.target.value.toLowerCase() : e.target.value }));

  const save = async () => {
    if (saving || imageBusy) return;
    const e = validateSchool(v, schools, school?.id);
    setErrors(e as Record<string, string>);
    if (Object.keys(e).length) return;
    const data = { ...v, schoolName: v.schoolName.trim(), slug: v.slug.trim(), location: v.location.trim(), phone: v.phone.trim(), email: v.email.trim() };
    setSaving(true); setSaveError("");
    const { saved, failed } = await persistBrandingImages(images, (kind, value) => saveBrandingImage(schoolId, kind, value));
    try {
      if (school) { updateSchool(school.id, { ...data, ...saved }); toast.success(s.schoolSaved); }
      else { registerSchool({ ...data, ...saved, id: schoolId, status: "active" }); toast.success(s.schoolRegistered); }
      if (failed.length) toast.warning(t.tenant.brandingFallbackWarning);
      for (const kind of ["logo_url", "login_bg_url"] as const) {
        const previous = school?.[kind];
        if (previous && previous !== saved[kind] && !failed.includes(kind)) void removeBrandingImage(schoolId, kind, previous).catch(() => {});
      }
      onClose();
    } catch {
      for (const kind of ["logo_url", "login_bg_url"] as const) {
        if (saved[kind] && saved[kind] !== images[kind]) void removeBrandingImage(schoolId, kind, saved[kind]).catch(() => {});
      }
      setSaveError(t.tenant.schoolSaveFailed);
    } finally { setSaving(false); }
  };

  const slugErr = errors["slug"] === "format" ? s.errors["slugFormat"] : err(errors["slug"]);
  return (
    <Dialog open onOpenChange={(o) => !o && !saving && !imageBusy && onClose()}>
      <DialogContent
        fixedBody
        overlayClassName="overflow-y-auto p-3 sm:p-6"
        className="mx-auto flex max-h-[90vh] w-full max-w-2xl flex-col gap-0 overflow-hidden p-0"
        sheetClassName="mx-auto max-h-[90vh] w-full max-w-2xl overflow-hidden p-0"
      >
        <DialogHeader className="mb-0 shrink-0 border-b px-4 py-4 pr-14 sm:px-6">
          <DialogTitle>{school ? s.editSchool : s.registerSchool}</DialogTitle>
        </DialogHeader>
        <div data-testid="school-form-body" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field className="min-w-0" label={s.schoolName} htmlFor="sc-name" error={err(errors["schoolName"])}><Input id="sc-name" value={v.schoolName} onChange={set("schoolName")} /></Field>
            <Field className="min-w-0" label={s.slug} htmlFor="sc-slug" error={slugErr} hint={s.slugHint}>
              <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                <Input id="sc-slug" className="min-w-0" value={v.slug} onChange={set("slug")} />
                <Button type="button" variant="outline" className="shrink-0 px-2.5 sm:px-4" onClick={() => setV((p) => ({ ...p, slug: suggestSlug(p, schools.filter((x) => x.id !== school?.id)) }))}>
                  <Wand2 className="h-4 w-4" />{s.suggestSlug}
                </Button>
              </div>
            </Field>
            <Field className="min-w-0" label={s.location} htmlFor="sc-loc" error={err(errors["location"])}><Input id="sc-loc" value={v.location} onChange={set("location")} /></Field>
            <Field className="min-w-0" label={s.phone} htmlFor="sc-phone" error={err(errors["phone"])}><Input id="sc-phone" value={v.phone} onChange={set("phone")} /></Field>
            <Field className="min-w-0 sm:col-span-2" label={s.email} htmlFor="sc-email" optional error={err(errors["email"])}><Input id="sc-email" type="email" value={v.email} onChange={set("email")} /></Field>
            {(["logo_url", "login_bg_url"] as const).map((kind) => <BrandingImageInput key={kind} schoolId={schoolId} kind={kind} value={images[kind]} disabled={saving || imageBusy} onBusy={setImageBusy} onChange={(value) => setImages((previous) => ({ ...previous, [kind]: value }))} />)}
            {saveError && <p role="alert" className="text-sm text-destructive sm:col-span-2">{saveError}</p>}
          </div>
        </div>
        <DialogFooter data-testid="school-form-footer" className="grid shrink-0 grid-cols-2 gap-2 border-t bg-card px-4 py-3 sm:flex sm:px-6">
          <Button className="tap" variant="outline" disabled={saving || imageBusy} onClick={onClose}>{t.actions.cancel}</Button>
          <Button className="tap" disabled={saving || imageBusy} onClick={() => void save()}>{saving ? t.labels.loading : s.save}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ManagerForm({ school, onClose }: { school: School; onClose: () => void }) {
  const managers = usePlatform((x) => x.managers);
  const assignManager = usePlatform((x) => x.assignManager);
  const current = managers.find((m) => m.schoolId === school.id);
  const [v, setV] = useState({ fullName: current?.fullName ?? "", username: current?.username ?? "", phone: current?.phone ?? "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [temp, setTemp] = useState<string | null>(null);

  const save = () => {
    const e = validateManager(v, managers, current?.id);
    setErrors(e as Record<string, string>);
    if (Object.keys(e).length) return;
    const assigned = assignManager(school.id, v);
    setTemp(assigned.password ?? generateTempPassword());
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <SafeDialogContent data-testid="manager-dialog">
        <DialogHeader className={safeDialog.header}><DialogTitle className="break-words">{s.assignManager} — {school.schoolName}</DialogTitle></DialogHeader>
        {temp ? (
          <>
            <DialogBody className="space-y-2 text-sm">
              <p>{s.managerAssigned}</p>
              <p className="break-all rounded-md bg-navy px-3 py-2 font-mono text-lg tracking-wider text-brand">{temp}</p>
              <p className="text-muted-foreground">{s.tempPasswordNote}</p>
            </DialogBody>
            <DialogFooter className={safeDialog.footer}><Button onClick={onClose}>{s.close}</Button></DialogFooter>
          </>
        ) : (
          <>
            <DialogBody className="space-y-3">
            <p className="text-sm text-muted-foreground">{s.managerTitle}</p>
              <Field label={s.managerFullName} htmlFor="mg-name" error={err(errors["fullName"])}><Input id="mg-name" value={v.fullName} onChange={(e) => setV({ ...v, fullName: e.target.value })} /></Field>
              <Field label={s.username} htmlFor="mg-user" error={err(errors["username"])}><Input id="mg-user" value={v.username} onChange={(e) => setV({ ...v, username: e.target.value })} /></Field>
              <Field label={s.phone} htmlFor="mg-phone" optional error={err(errors["phone"])}><Input id="mg-phone" value={v.phone} onChange={(e) => setV({ ...v, phone: e.target.value })} /></Field>
            </DialogBody>
            <DialogFooter className={safeDialog.footer}>
              <Button variant="outline" onClick={onClose}>{s.cancel}</Button>
              <Button onClick={save}>{s.save}</Button>
            </DialogFooter>
          </>
        )}
      </SafeDialogContent>
    </Dialog>
  );
}
