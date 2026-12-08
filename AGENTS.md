<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules

- Period locks and audit projections follow `src/features/historical-data/AGENTS.md` to protect history.

- Score publication stores immutable tenant/class/year/level batches through the REST/IndexedDB pipeline; student dialogs select only the signed-in student's published snapshot, so later draft edits stay private until republished.

- School entry redirects run in a browser-only index route with tenant-matched session checks; tenant consumers subscribe to school records through the parent context so persisted registrations and edits stay reactive.
- All UI text comes from `src/i18n/am/*` dictionaries (`t` from `@/i18n`); never hardcode English UI strings, so more languages can plug in later.
- App data lives in the zustand store `src/stores/db.ts` (seeded from `src/data/mock.ts`); business rules live in pure functions under `src/lib/rules/` so they can be unit-tested and mirrored by the future PHP backend.
- Offline-capable writes go through `submitOrQueue` in `src/lib/sync-queue.ts` (IndexedDB queue with `clientUuid`) and `src/services/api.ts` (`/api/v1` REST client with a local mock adapter), so swapping in the real server only touches the adapter.
- Signed-in pages live under the pathless `src/routes/_authenticated` layout, which renders only after client hydration because session and data come from localStorage.
- Role checks use `can(role, permission)` from `src/lib/permissions.ts`; pages wrap restricted content in `<RequirePerm>`.
- User-supplied login photography uses an imported CDN asset pointer and CSS-only tonal overlays/motion so the actual architecture remains intact and rendering stays lightweight.
- Create/edit/detail flows open in place via `@/components/common/AdaptiveDialog` (centered modal ≥768px, slide-up bottom sheet on phones) instead of new routes, so actions finish without leaving the current screen; deep-link routes like `/students/$id` stay only as fallbacks.
- Phone layout (<768px) uses the bottom nav + "More" sheet in `AppShell`, `Fab` for the page's primary create action, `FilterBar` for filters and `Records` for list data (table on tablet/desktop, touch cards on phones), so new pages get the native-app pattern for free.
- List rows/cards open their detail via `rowOpen` (`@/components/common/clickable`) and the `row-click` utility; `Records` rows and `Panel` accept `onOpen` (Records falls back to a built-in detail + actions modal), so inner checkboxes/buttons keep working without per-page `stopPropagation`.
- Account rules (staff-only user list, temp passwords, suspend/role-change protection) live in `src/lib/rules/accounts.ts` so the future backend can mirror them.
- Domain defaults are dictionary-backed and class validation lives in pure rules; versioned on-device upgrades preserve recorded marks, financial amounts, stock quantities, and internal role IDs instead of reseeding.
- Offline queue rows carry tenant_id/school_slug/user_id/sync_status and live under a per-(tenant,user) IndexedDB key (`src/lib/rules/tenant-isolation.ts`); sign-out and school switch call `resetTenantSession`, so one school's or user's data never leaks into another.
- Queue replay and delayed mock requests revalidate their captured session before touching local records; network fallback retains the original client UUID so retry cannot duplicate a server-accepted write.
- Each school's records persist under their own storage key (`src/lib/rules/tenant-data.ts`); `useDb.activateTenant` swaps datasets in the `/$schoolSlug` layout and the header reads branding from TenantContext, so no school sees another's data or name.
- Tenant sign-in uses the pure `checkTenantLogin` in `src/lib/rules/login.ts` (users then students, id-or-slug tenant match, stored password with demo fallback for seeded accounts) so the backend can mirror one credential rule.
- School branding uploads are compressed in Canvas, persisted in IndexedDB with school-id/kind-owned references in the tenant registry, and resolved through an identity-guarded hook; this keeps localStorage small and prevents stale cross-school images while also accepting future HTTPS storage URLs.

- Phase 3 departments use tenant-owned typed records, a schema-driven safe dialog editor, and pure kind-specific rules; migrations preserve legacy source records and the unified REST/IndexedDB pipeline keeps all new writes idempotent.
- Phase 3 DepartmentPage branches on the URL section: dashboards use bounded overview lists, while subviews alone mount Records and filters; this prevents duplicated management interfaces and preserves sidebar deep links.
- Print-ready secretary records render through a body-level print portal with tenant-owned branding and QR identity, so app navigation and dialog overlays never print.
- Phase 4 reports: one `ReportsPage` (components/reports) serves `/reports` and each department page's in-place `DepartmentReportAction`; `buildReport` in `src/lib/rules/reports.ts` authorizes tenant+department before filtering, so heads stay limited to their own data.
- Report samples are completed only for explicitly designated demo tenants; empty-state restoration fills missing sources without replacing records or credentials, so real-school datasets remain clean.
- Report windows use an explicit calendar and normalized Gregorian storage dates; undated assessments use academic-year overlap, so valid records are not silently dropped by period or calendar differences.
- Non-demo schools start with empty Phase 3 department records (no generic samples); store v10 strips untouched `${tenantId}-p3-*` samples, so new schools never show identical ግንኙነት/ኪነ-ጥበብ/መዝሙር/ጸሐፊ report rows.

- Teacher assignments are canonical education records mirrored to class/account links; teacher, schedule, score, and credential mutations validate the active session scope before writing, so stale links or school switches cannot grant access.
- External teacher login edits use the pure registration username resolver before the existing atomic teacher/account store update; omitted credentials preserve appointment-only edits and student-linked accounts remain untouched.

- Dashboard dialog triggers accept the shared hero action classes, with wrapping labels and auto-height buttons, so personal actions remain inside the banner at narrow widths.

- Entered teacher score rows open the shared score editor directly, without inline actions; this keeps one viewport-safe form and the existing scoped offline save pipeline.

- Student workspaces derive capabilities from canonical leadership lifecycle records (legacy responsibility fallback only before canonical history exists); scoped operations independently revalidate the session and assignment, while the department provider never changes the saved student role. Expected end dates remain advisory; an explicit end/status change revokes access.

- Student department navigation derives operational sections from the department head menus and uses `/department?d=&tab=`; finance and assets mirror tabs in the URL so sidebar deep links open the selected view without changing student identity.

- Development leadership home reuses the role-aware DashboardPage under the existing workspace provider; projects use `tab=projects`, and shared tab/department matching keeps all navigation surfaces mutually exclusive.
- Student teaching mode uses `?mode=teacher` across existing teacher pages under TeachingWorkspaceBoundary; its live tenant-scoped presentation actor never changes the saved identity, and attendance writes independently revalidate canonical teaching assignments so revocation also blocks offline replay.
- Department heads must be active student accounts of a registered student in the same school (`eligibleDepartmentHeads`); legacy unlinked sample heads are stripped by `cleanOrphanDepartmentHeads` (seed + store v15), handing their tasks/announcements to the chairperson so nothing is orphaned.

- Cross-module visual refinements belong in shared UI/common primitives and semantic CSS tokens; preserve their event handlers and domain adapters so presentation changes cannot alter scoped workflows.
