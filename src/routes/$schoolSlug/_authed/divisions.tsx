import { createFileRoute, redirect } from "@tanstack/react-router";

// Divisions were merged into Classes; keep the old link working.
export const Route = createFileRoute("/$schoolSlug/_authed/divisions")({
  beforeLoad: ({ params }) => { throw redirect({ to: "/$schoolSlug/classes", params, replace: true }); },
});
