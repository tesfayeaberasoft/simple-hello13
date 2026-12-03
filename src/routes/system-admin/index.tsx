import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/system-admin/")({
  beforeLoad: () => {
    throw redirect({ to: "/system-admin/dashboard" });
  },
});
