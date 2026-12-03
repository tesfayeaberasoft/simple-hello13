import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "@tanstack/react-router";
import { ArrowRight, Eye, EyeOff, KeyRound, Loader2, Lock, User } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogBody, DialogFooter, SafeDialogContent, safeDialog } from "@/components/common/AdaptiveDialog";
import { Field } from "@/components/common/Field";
import { SchoolLogo } from "@/components/brand/SchoolLogo";
import { useBrandingImage } from "@/hooks/use-branding-image";
import { api } from "@/services/api";
import { useAuth } from "@/stores/auth";
import { useDb } from "@/stores/db";
import { usePlatform } from "@/stores/platform";
import { useTenant } from "@/stores/tenant";
import { validatePasswordChange } from "@/lib/rules/schools";
import { isDemoTenant } from "@/lib/rules/tenant-data";
import { homePathForRole } from "@/lib/rules/tenant-routing";
import { DEMO_PASSWORD, SCHOOL_NAME } from "@/data/mock";
import { ACCENT, type Accent } from "@/lib/accent";
import { cn } from "@/lib/utils";
import { t } from "@/i18n";
import type { LegacyRole } from "@/lib/rules/roles";

const ROLE_ACCENT: Record<LegacyRole, Accent> = {
  manager: "brand",
  finance: "gold",
  asset: "orange",
  teacher: "success",
  development: "lime",
  mezmur: "rose",
  student: "sky",
};

const DEMO_ROLES: LegacyRole[] = ["manager", "finance", "asset", "teacher", "development", "mezmur", "student"];

interface LoginFormProps {
  schoolName?: string;
  location?: string;
  slug?: string;
  suspended?: boolean;
  schoolId?: string;
  logoUrl?: string;
  loginBgUrl?: string;
}

export function LoginForm({ schoolName = SCHOOL_NAME, location, slug, suspended = false, schoolId = "", logoUrl = "", loginBgUrl = "" }: LoginFormProps) {
  const background = useBrandingImage(schoolId, "login_bg_url", loginBgUrl);
  const [failedBackground, setFailedBackground] = useState("");
  const customBackground = !!background && failedBackground !== background;
  const navigate = useNavigate();
  const setSession = useAuth((s) => s.setSession);
  const userId = useAuth((s) => s.userId);
  const tenantSlug = useAuth((s) => s.tenantSlug);
  // Demo shortcuts list only this school's own accounts, never another school's people.
  const demoUsers = useDb((s) => s.users);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [forgot, setForgot] = useState(false);
  const [pendingAuth, setPendingAuth] = useState<{ userId: string; fullName: string; token: string } | null>(null);
  const [newPass, setNewPass] = useState("");
  const [confirmPass, setConfirmPass] = useState("");
  const [passErr, setPassErr] = useState<string | null>(null);

  const homeFor = (role?: string) => homePathForRole(role, slug);
  const redirectTo = homeFor(demoUsers.find((x) => x.id === userId)?.role);
  const showDemoShortcuts =
    (!slug || isDemoTenant(slug)) &&
    DEMO_ROLES.some((role) => demoUsers.some((x) => x.role === role && x.active));

  useEffect(() => {
    if (userId && (slug ? tenantSlug === slug : true)) void navigate({ to: redirectTo, replace: true });
  }, [userId, tenantSlug, slug, navigate, redirectTo]);

  const signIn = async (u: string, p: string) => {
    setBusy(true);
    setError(null);
    const res = await api.auth.login({ username: u, password: p, ...(slug ? { schoolSlug: slug } : {}) });
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    if (res.data.user.mustChangePassword) {
      setPendingAuth({ userId: res.data.user.id, fullName: res.data.user.fullName, token: res.data.token });
      setNewPass("");
      setConfirmPass("");
      setPassErr(null);
      return;
    }
    setSession(res.data.user.id, res.data.token, slug);
    if (slug) useTenant.getState().setActiveSlug(slug);
    toast.success(`${t.login.welcomeBack}፣ ${res.data.user.fullName}`);
    void navigate({ to: homeFor(res.data.user.role) });
  };

  const submitNewPassword = (e: FormEvent) => {
    e.preventDefault();
    if (!pendingAuth) return;
    const errCode = validatePasswordChange(newPass, confirmPass);
    if (errCode) {
      setPassErr(errCode === "length" ? t.tenant.passwordTooShort : errCode === "mismatch" ? t.tenant.passwordMismatch : t.validation.required);
      return;
    }
    usePlatform.getState().changeManagerPassword(pendingAuth.userId, newPass);
    if (useDb.getState().users.some((x) => x.id === pendingAuth.userId)) {
      useDb.getState().updateUser(pendingAuth.userId, { mustChangePassword: false, password: newPass });
    }
    setSession(pendingAuth.userId, pendingAuth.token, slug);
    if (slug) useTenant.getState().setActiveSlug(slug);
    setPendingAuth(null);
    toast.success(t.tenant.passwordUpdated);
    void navigate({ to: homeFor(useDb.getState().users.find((x) => x.id === pendingAuth.userId)?.role) });
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (suspended) {
      setError(t.tenant.suspendedBody);
      return;
    }
    if (!username.trim() || !password) {
      setError(t.validation.required);
      return;
    }
    void signIn(username, password);
  };

  return (
    <div className="login-page flex min-h-svh max-w-full flex-col overflow-x-hidden sm:grid sm:grid-cols-[45fr_55fr] lg:grid-cols-[45fr_55fr]">
      <section data-testid="login-brand-panel" className="login-church relative isolate flex max-h-[45vh] min-h-[260px] overflow-hidden bg-navy-deep text-navy-foreground sm:max-h-none sm:min-h-svh">
        <img
          src={customBackground ? background : "/church-fallback.jpg"}
          alt={customBackground ? t.tenant.background : t.login.churchPhotoAlt}
          onError={() => setFailedBackground(background)}
          className={cn(
            "login-church-photo pointer-events-none absolute inset-0 h-full w-full object-cover",
            customBackground && "login-church-photo-custom",
          )}
        />
        <div className="login-photo-shade pointer-events-none absolute inset-0" />
        <div className="login-photo-vignette pointer-events-none absolute inset-0" />
        <div className="login-brand relative z-[1] flex w-full flex-col items-center justify-center px-5 pb-8 pt-6 text-center sm:px-8 sm:py-10 lg:px-12">
          <div className="flex flex-col items-center gap-3 sm:gap-5">
            <div className="login-logo-ring grid shrink-0 place-items-center rounded-full border-2 border-gold/30 bg-navy-foreground/10 p-1.5 backdrop-blur-sm">
              <SchoolLogo
                schoolId={schoolId}
                reference={logoUrl}
                className="h-16 w-16 rounded-full bg-navy-foreground/10 p-2 sm:h-24 sm:w-24 sm:p-3 lg:h-28 lg:w-28"
              />
            </div>
            <div className="min-w-0 max-w-md">
              <h1 className="font-display text-2xl font-extrabold leading-snug tracking-wide text-navy-foreground drop-shadow-md sm:text-3xl lg:text-4xl xl:text-5xl">{schoolName}</h1>
              {(location || slug) && (
                <p className="mt-1 text-xs font-semibold tracking-wider text-gold sm:text-sm">
                  {[location, slug ? `/${slug}` : ""].filter(Boolean).join(" · ")}
                </p>
              )}
              <p className="mt-1 text-sm font-bold text-brand sm:text-base lg:text-lg">{t.login.systemTitle}</p>
            </div>
            <div className="h-1 w-14 rounded-full bg-gradient-gold lg:w-20" />
            <p className="max-w-sm font-display text-sm font-semibold leading-relaxed text-navy-foreground/90 sm:text-lg lg:text-xl">{t.login.tagline}</p>
          </div>
          <p className="login-hero-copyright absolute hidden bottom-2 sm:block left-0 w-full text-center text-[10px] text-navy-foreground/65 sm:bottom-5 sm:text-xs">© {schoolName}</p>
        </div>
      </section>

      <section data-testid="login-form-panel" className="login-controls relative z-10 -mt-6 flex min-w-0 max-w-full flex-1 items-start justify-center rounded-t-3xl bg-muted px-4 pt-6 sm:mt-0 sm:min-h-svh sm:items-center sm:rounded-none sm:px-6 sm:py-10 lg:px-12">
        <div className="login-form w-full min-w-0 max-w-md rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-xl sm:p-10">
          <h2 className="text-2xl font-extrabold text-navy sm:text-3xl">{t.login.title}</h2>
          <p className="mt-1.5 text-sm text-muted-foreground">{t.login.subtitle}</p>

          {suspended && (
            <div className="mt-3 rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm font-medium text-destructive">
              {t.tenant.suspendedBody}
            </div>
          )}

          <form onSubmit={onSubmit} className="mt-5 space-y-3 sm:mt-6 sm:space-y-4" noValidate>
            <Field label={t.login.username} htmlFor="username">
              <div className="relative">
              <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="username"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder={t.login.usernamePh}
                className="login-input h-12 rounded-xl pl-10"
              />
              </div>
            </Field>
            <Field label={t.login.password} htmlFor="password">
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="password"
                  type={show ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t.login.passwordPh}
                  className="login-input h-12 rounded-xl pl-10 pr-12"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => setShow((v) => !v)}
                  aria-label={show ? t.login.hide : t.login.show}
                  title={show ? t.login.hide : t.login.show}
                  aria-pressed={show}
                  className="tap absolute right-0.5 top-1/2 h-11 w-11 -translate-y-1/2 rounded-lg text-muted-foreground hover:bg-muted"
                >
                  {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </Button>
              </div>
            </Field>
            {error && (
              <p role="alert" className="rounded-xl bg-destructive/10 px-3 py-2 text-sm font-medium text-destructive animate-pop">
                {error}
              </p>
            )}
            <Button type="submit" disabled={busy || suspended} className="tap h-auto w-full rounded-xl bg-brand py-3.5 text-base font-bold tracking-wider text-primary-foreground shadow-md transition-all hover:bg-brand/90 hover:shadow-glow active:scale-95">
              {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : null}
              {busy ? t.login.signingIn : t.login.submit}
              {!busy && <ArrowRight className="h-5 w-5" />}
            </Button>
            <Button type="button" variant="link" onClick={() => setForgot(true)} className="tap w-full whitespace-normal text-sm font-medium text-muted-foreground hover:text-brand">
              {t.login.forgot}
            </Button>
          </form>

          {showDemoShortcuts && (
            <div className="mt-6 border-t pt-5">
              <p className="text-sm font-semibold text-navy">{t.login.demoTitle}</p>
              <p className="text-xs text-muted-foreground">{t.login.demoHint}</p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                {DEMO_ROLES.map((role) => {
                  const u = demoUsers.find((x) => x.role === role && x.active);
                  if (!u) return null;
                  const a = ACCENT[ROLE_ACCENT[role]];
                  return (
                    <Button
                      key={role}
                      type="button"
                      variant="outline"
                      disabled={busy || suspended}
                      onClick={() => void signIn(u.username, DEMO_PASSWORD)}
                      className={cn(
                        "tap h-auto min-w-0 justify-start gap-2 whitespace-normal rounded-lg border px-2.5 py-2 text-left text-xs font-medium leading-relaxed text-navy transition-shadow hover:shadow-card",
                        a.border,
                      )}
                    >
                      <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full", a.solid)} />
                      <span className="min-w-0">{t.roles[role]}</span>
                    </Button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </section>

      <Dialog open={forgot} onOpenChange={setForgot}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-brand" /> {t.login.forgotTitle}
            </DialogTitle>
            <DialogDescription className="leading-relaxed">{t.login.forgotBody}</DialogDescription>
          </DialogHeader>
          <Button className="tap" onClick={() => setForgot(false)}>
            {t.actions.close}
          </Button>
        </DialogContent>
      </Dialog>

      <Dialog open={!!pendingAuth} onOpenChange={(o) => !o && setPendingAuth(null)}>
        <SafeDialogContent data-testid="change-password-dialog">
          <DialogHeader className={safeDialog.header}>
            <DialogTitle>{t.tenant.changePasswordTitle}</DialogTitle>
            <DialogDescription>{t.tenant.changePasswordSubtitle}</DialogDescription>
          </DialogHeader>
          <form onSubmit={submitNewPassword} className="flex min-h-0 flex-1 flex-col">
            <DialogBody className="space-y-3">
              <Field label={t.tenant.newPassword} htmlFor="new-pass">
                <Input id="new-pass" type="password" value={newPass} onChange={(e) => setNewPass(e.target.value)} />
              </Field>
              <Field label={t.tenant.confirmPassword} htmlFor="confirm-pass">
                <Input id="confirm-pass" type="password" value={confirmPass} onChange={(e) => setConfirmPass(e.target.value)} />
              </Field>
              {passErr && <p role="alert" className="text-sm text-destructive">{passErr}</p>}
            </DialogBody>
            <DialogFooter className={safeDialog.footer}>
              <Button type="button" variant="outline" className="tap" onClick={() => setPendingAuth(null)}>{t.actions.cancel}</Button>
              <Button type="submit" className="tap">{t.actions.save}</Button>
            </DialogFooter>
          </form>
        </SafeDialogContent>
      </Dialog>
    </div>
  );
}
