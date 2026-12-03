import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";
import { toast } from "sonner";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { Toaster } from "@/components/ui/sonner";
import { onAuthExpired } from "@/services/apiClient";
import { logoutRedirectTarget } from "@/lib/rules/tenant-routing";
import { resetTenantSession } from "@/lib/session-isolation";
import { useAuth } from "@/stores/auth";
import { usePlatform } from "@/stores/platform";
import { useTenant } from "@/stores/tenant";
import { t } from "@/i18n";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">ገጹ አልተገኘም</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          የሚፈልጉት ገጽ የለም ወይም ተዛውሯል።
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            ወደ መነሻ ገጽ
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          ገጹ መጫን አልቻለም
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          ችግር ተፈጥሯል። እንደገና ይሞክሩ ወይም ወደ መነሻ ገጽ ይመለሱ።
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            እንደገና ሞክር
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            ወደ መነሻ ገጽ
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    // Replace these placeholders with the app's name and description when first building the app.
    // Each content route, / included, must still set its own head(). Never add og:image or
    // twitter:image here: every page without its own would inherit the root's preview image.
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { title: "ቅዱስ ሚካአል ሰንበት ትምህርት ቤት — አስተዳደር ሥርዓት" },
      { name: "description", content: "የሰንበት ትምህርት ቤት ተማሪዎች፣ ክትትል፣ ፋይናንስ፣ ንብረትና አገልግሎት በአንድ ቦታ።" },
      { name: "author", content: "ቅዱስ ሚካአል ሰንበት ትምህርት ቤት" },
      { name: "theme-color", content: "#0F1115" },
      { property: "og:title", content: "ቅዱስ ሚካአል ሰንበት ትምህርት ቤት — አስተዳደር ሥርዓት" },
      { property: "og:description", content: "የሰንበት ትምህርት ቤት አስተዳደር ሥርዓት" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Noto+Sans+Ethiopic:wght@400;500;600;700&family=Noto+Serif+Ethiopic:wght@600;700&display=swap",
      },
      { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
      { rel: "apple-touch-icon", href: "/favicon.svg" },
      { rel: "manifest", href: "/manifest.webmanifest" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="am">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const router = useRouter();

  useEffect(() => {
    return onAuthExpired(() => {
      const pathname = router.state.location.pathname;
      const target = logoutRedirectTarget({
        pathname,
        tenantSlug: useAuth.getState().tenantSlug,
        activeSlug: useTenant.getState().activeSlug,
      });
      if (target.to === "/system-admin/login") {
        usePlatform.getState().signOut();
      } else {
        resetTenantSession();
      }
      queryClient.clear();
      toast.error(t.tenant.sessionExpired, { id: "auth-expired" });
      const nextPath =
        target.to === "/$schoolSlug/login" ? `/${target.params.schoolSlug}/login` : target.to;
      if (pathname !== nextPath) {
        void router.navigate({ ...target, replace: true });
      }
    });
  }, [queryClient, router]);

  return (
    <QueryClientProvider client={queryClient}>
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <Outlet />
      <Toaster position="top-center" richColors closeButton />
    </QueryClientProvider>
  );
}
