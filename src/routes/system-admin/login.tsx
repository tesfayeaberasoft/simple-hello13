import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { LogIn, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/common/Field";
import { LogoMark } from "@/components/brand/Logo";
import { usePlatform } from "@/stores/platform";
import { PLATFORM_DEMO_PASSWORD, PLATFORM_DEMO_USERNAME, checkPlatformCredentials } from "@/lib/rules/schools";
import { t } from "@/i18n";

export const Route = createFileRoute("/system-admin/login")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "የመድረክ አስተዳዳሪ መግቢያ — SSMS" },
      { name: "description", content: "የሰንበት ትምህርት ቤቶች የመድረክ አስተዳዳሪ መግቢያ ገጽ" },
      { property: "og:title", content: "የመድረክ አስተዳዳሪ መግቢያ — SSMS" },
      { property: "og:description", content: "የሰንበት ትምህርት ቤቶች የመድረክ አስተዳዳሪ መግቢያ ገጽ" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PlatformLogin,
});

function PlatformLogin() {
  const s = t.systemAdmin;
  const navigate = useNavigate();
  const token = usePlatform((x) => x.adminToken);
  const signIn = usePlatform((x) => x.signIn);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (token) void navigate({ to: "/system-admin/dashboard", replace: true });
  }, [token, navigate]);

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password) return setError(s.errors["required"] ?? null);
    if (!checkPlatformCredentials(username, password)) return setError(s.badCredentials);
    signIn(`platform-${Date.now()}`);
  };

  return (
    <div className="grid min-h-svh place-items-center bg-hero p-4">
      <form onSubmit={onSubmit} className="w-full max-w-md rounded-lg border border-black/10 bg-white p-6 shadow-lift sm:p-8">
        <div className="mb-5 flex items-center gap-3">
          <LogoMark className="h-12 w-12" />
          <div>
            <h1 className="text-xl font-bold text-navy">{s.title}</h1>
            <p className="text-sm text-muted-foreground">{s.subtitle}</p>
          </div>
        </div>
        <div className="space-y-4">
          <Field label={s.username} htmlFor="pa-user">
            <Input id="pa-user" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} />
          </Field>
          <Field label={s.password} htmlFor="pa-pass">
            <Input id="pa-pass" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          {error && <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
          <Button type="submit" className="w-full"><LogIn className="mr-2 h-4 w-4" />{s.signIn}</Button>
          <p className="flex items-center gap-2 rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">
            <ShieldCheck className="h-4 w-4 text-brand" />{s.demoHint} {PLATFORM_DEMO_USERNAME} / {PLATFORM_DEMO_PASSWORD}
          </p>
        </div>
      </form>
    </div>
  );
}
