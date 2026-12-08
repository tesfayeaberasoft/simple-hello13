import { createFileRoute, Outlet } from "@tanstack/react-router";

export const Route = createFileRoute("/$schoolSlug/_authed/history")({
  component: Outlet,
});
