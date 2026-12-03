import { createFileRoute, redirect } from "@tanstack/react-router";

// Divisions were merged into Classes; keep the old link working.
export const Route = createFileRoute("/_authenticated/divisions")({
  beforeLoad: () => { throw redirect({ to: "/classes", replace: true }); },
});
