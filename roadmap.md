# SSMS Roadmap

## Current request: live historical records — 2026-12-08
- [ ] Project school-owned students, leadership, department activities and asset lifecycle records into history
- [ ] Add live history and attendance-session regressions and pass full tests
- [ ] Check compilation, production output and signed-in 390/768/1440px views
- [ ] Record results and commit all request changes

## Current request: tenant-login tests and department year alignment — 2026-12-08
- [ ] Fix the four tenant-login regressions using a school-owned active academic year
- [ ] Connect academic/budget-year visibility, finance filtering, and closed-year enforcement across department pages
- [ ] Add focused regressions and run the full Vitest suite; inspect automatic compilation
- [ ] Verify signed-in year closing and department pages at 390/768/1440px with no horizontal overflow
- [ ] Commit the completed changes

## Current request: desktop form and content-fitted detail windows — 2026-12-08
- [x] Capture actual 390/768/1440px registration-window baseline
- [x] Apply shared desktop-only attendance-width forms and content-fitted inspection windows without changing tablet/phone sizing or domain workflows
- [x] Add two interaction regressions; full Vitest 525/525 passed and automatic compilation reports build OK
- [x] Verify signed-in registration/event/announcement/task forms and finance details at 390/768/1440px; preserved 390px phone and 672px tablet registration widths, 896px desktop forms, no horizontal overflow; verify teacher reference and student attendance at 896px
- [x] Save repeatable browser checks and commit focused presentation changes
- [ ] Independent TypeScript/production commands are prohibited by this environment; report automatic compilation only

## Current request: shared horizontal tab scrolling — 2026-12-08
- [x] Add shared edge controls, smooth scrolling, native touch/trackpad and mouse drag to all existing horizontal navigation strips
- [x] Preserve navigation, scoped workflows and dictionaries; six interaction regressions and full Vitest 523/523 passed
- [x] Verify signed-in 390/768/1440px strips and zero page overflow; automatic compilation build OK; commit
- [ ] Independent TypeScript/production-build commands remain prohibited by this environment; only automatic compilation results are available


## Current request: Education-head task menu and teacher delivery — 2026-12-07
- [x] Add the ተግባር destination to the Education & Training Head workspace without changing desktop-flat/mobile-grouped navigation
- [x] Create tenant-scoped tasks for active student-selected and external teachers and deliver status updates to their ተግባር page offline-first
- [x] Preserve historical data, role/menu rules, appointment lifecycle and the multiple-appointment setting with regressions; full Vitest 517/517
- [x] Verify signed-in creation/offline readback/teacher status updates at 390/768/1440px with zero horizontal overflow; automatic compilation build OK; commit
- [ ] Independent TypeScript/production-build results: blocked by environment prohibition on manual checks; only automatic build OK available

## Previous request: demo history, student heads and teacher appointments — 2026-12-07
- [ ] Populate isolated demo history for Membership, Communication, Secretary and Arts
- [ ] Ensure every demo department head is a registered student, including Finance and Assets
- [ ] Enable scoped Education-head task assignment to active student and external teachers
- [ ] Enforce the multiple-appointment setting for student teaching appointments at write/replay boundaries
- [ ] Add regressions, run full Vitest, inspect automatic compilation, verify signed-in 390/768/1440px flows and commit

## Current request: Asset student-head menus and scoped history — 2026-12-07
- [ ] Give active Asset student heads exactly dashboard, assets, tasks and reports destinations with working scoped views
- [ ] Add Historical Data navigation and direct-route access limited to each active student head's assigned departments and school
- [ ] Preserve Finance/external-teacher menus and desktop-flat/mobile-grouped navigation; add regressions and run the full suite
- [ ] Verify signed-in 390/768/1440px navigation, scoped history and zero overflow; inspect compilation and commit

## Current request: Finance student-head workspace — 2026-12-07
- [x] Replace fragmented Finance navigation with dashboard, Finance, tasks and reports; reuse existing scoped pages
- [x] Cover Finance destinations, active selection, tenant isolation and return-to-student behavior; full Vitest 486/486
- [x] Verify signed-in 390/768/1440px navigation, all Finance tabs, report reload and safe income dialogs; automatic compilation build OK; commit focused changes

## Current request: finish Historical Data Part 4 — 2026-12-07
- [x] Identify and fix the HistoricalReport School.schoolName compilation error
- [x] Fix legacy history deep links incorrectly treating `history` as a school slug
- [x] Re-test scoped Timeline and Report access, print/PDF and genuine XLSX download
- [x] Complete tenant/user-scoped offline, cached-record, pending-change and last-sync status
- [x] Add Part 4 permission, tenant-isolation, calendar, report/export and sync regressions; full Vitest 466/466
- [x] Verify Dashboard, Table, Timeline and Report at 390/768/1440px with zero horizontal overflow and safe dialogs
- [x] Inspect automatic TypeScript/production compilation (build OK) and create the final frontend commit

## Current request: finish Historical Data Part 3 — 2026-12-07
- [x] Fix reported compilation errors; automatic compilation reports build OK
- [ ] Complete tenant year/audit routes, independently dated periods and controlled closing/reopening
- [ ] Enforce closed-year locks at operational write boundaries and local/offline replay
- [ ] Add Part 3 permissions, lock, calendar, audit and tenant-isolation regressions; run full tests
- [ ] Verify signed-in closing/reopening/readback at 390/768/1440px, inspect automatic compilation and commit

## Current request: Historical Data verification — 2026-12-07
- [ ] Add Part 2 correction/archive/access/isolation/calendar regressions and pass the full suite
- [ ] Inspect automatic TypeScript and production compilation results; fix any errors
- [ ] Verify signed-in history pages and mutation dialogs at 390/768/1440px, offline persistence and school isolation
- [ ] Record exact results, remaining year-closing/report/timeline scope, and commit

## Current request: complete Historical Data Part 1
- [x] Fix HistoryDetail close translation and verify shared filters/calendar behavior
- [x] Build the dashboard and student, education, leadership and department history pages with scoped detail views
- [x] Wire tenant/legacy routes, role-aware navigation and direct-route guards without changing existing role rules
- [x] Add rule/navigation/component regressions and run full Vitest (421/421); automatic compilation is build OK
- [x] Independent typecheck and production build both succeeded (2026-12-05)
- [x] Signed-in views verified at 390/768/1440px with zero horizontal overflow; committed

## Current request: editable external teacher username
- [ ] Show the current external teacher login in the row editor and save sanitized, tenant-unique changes or generated blank replacements
- [ ] Preserve student identities and appointment/menu rules; add regressions and run the full suite
- [ ] Verify signed-in save/reload/login at 390/768/1440px, inspect automatic compilation and commit

## Current request: external teacher routes and appointment lifecycle
- [ ] Authorize the full external-teacher workspace while hiding and blocking events and Mezmur
- [ ] Add end/re-appointment actions for student and external teachers without deleting teaching history
- [ ] Add route, menu, login and history regressions; run the full Vitest suite and inspect typecheck/build
- [ ] Verify signed-in flows and overflow at 390/768/1440px, then commit

## Current request: complete live login and workflow verification
- [ ] Verify external teacher create/login/reset/edit/suspend/reactivate and student-teacher navigation from fresh login
- [ ] Verify targeted department announcement delivery, offline reload and school isolation
- [ ] Inspect populated pages and dialogs at 390/768/1440px; run full tests and inspect automatic compilation
- [ ] Record exact verification results and limitations, then create a clean commit

## Current request: student teaching access, external teachers and department announcements
- [ ] Show የመምህርነቴ ገጽ for active student-teachers and open the scoped teaching workspace
- [ ] Auto-provision unique external teacher credentials; add reset, edit and suspend while protecting student-linked profiles
- [ ] Add Chairperson-to-department-head delivery and teacher regressions
- [ ] Run full Vitest/typecheck/build, verify 390/768/1440px flows and overflow, inspect automatic checks and commit

## Current request: spacious leadership row dialogs
- [ ] Widen the leader detail and follow-up action dialogs and refine spacing without changing workflows
- [ ] Update leadership dialog regressions and run the full Vitest suite
- [ ] Verify signed-in leader detail/edit dialogs at 390/768/1440px with no overflow, inspect automatic checks, and commit

## Current request: no category groupings on the desktop sidebar
- [x] Render the desktop sidebar as one flat menu without category headers or divisions
- [x] Leave the phone and tablet categorized layouts untouched
- [x] Add regressions, run typecheck and the full suite, verify 390/768/1440px and commit

## Current request: shared cards, headers, buttons, dialogs and filters polish
- [ ] Refine shared presentation only, retaining Amharic/calendar, permissions, school scope and offline workflows
- [ ] Verify populated signed-in views and dialogs at 390/768/1440px; run full Vitest and inspect automatic compilation
- [ ] Record verification limits and commit focused presentation changes

## Current request: student chart, readable reports and dual teacher registration
- [ ] Remove the student attendance trend without changing other dashboards
- [ ] Fix shared report filter sizing and verify 390/768/1440px views
- [ ] Link existing students to teacher responsibilities without duplicate accounts; limit external teachers to their workspace
- [ ] Run regressions and full tests, inspect automatic checks, verify signed-in flows and commit

## Current request: hide department menus in student view
- [ ] Show only student navigation until an active leader explicitly opens the department dashboard
- [ ] Restore department navigation in department mode and hide it again after returning to the student dashboard
- [ ] Add regressions, run the full suite, verify signed-in 390px/1440px navigation and overflow, and commit

## Current request: separate Development dashboard and projects selection
- [ ] Give Development projects a distinct URL tab and exclusive navigation selection
- [ ] Render the existing Development dashboard at department home, retaining scoped operational actions
- [ ] Run regressions and full tests, inspect automatic checks, verify signed-in 390px/1440px navigation and commit

## Current request: department-head announcement workspaces
- [ ] Grant announcement publishing to active Communication, Arts, Mezmur and Development student leaders
- [ ] Separate student-targeted messages from sent and leadership-scoped department messages
- [ ] Add read/unread controls, preserve tenant isolation and ended-assignment revocation
- [ ] Add regressions, run the full suite, verify 390px/1440px layouts and commit

## Current request: rerun fixed tests and viewport verification
- [x] Rerun focused legacy-student/selector regressions (54/54), fix remaining failure, then run full Vitest (327/327)
- [x] Verify student, department, leadership and announcement pages/forms at 390px/1440px; complete offline recipient save/reload/student readback and mismatched-school rejection
- [x] Inspect automatic compilation (build OK); record results and Laravel limitations; prepare intended changes for commit
- [ ] Confirm independent TypeScript/production build results (platform checks only; manual commands prohibited)

## Current request: leadership-aware announcements and department tasks
- [ ] Wire tenant-scoped student recipient selection into the announcement composer
- [ ] Include active leadership announcements/tasks and exclude ended assignments
- [ ] Gate department announcement navigation/composer by active sending permission
- [ ] Add regressions, run full checks, verify 390px/1440px layouts and dialogs, and commit

## Current request: department-specific sidebar and operational access
- [ ] Replace generic leadership links with all assigned-department operational sections
- [ ] Preserve student identity and enforce active assignment plus tenant scope
- [ ] Add navigation/access regressions and run the full suite
- [ ] Verify department navigation/actions at 390/768/1440px, inspect automatic compilation and commit

## Current request: final verification, responsive checks and clean commit
- [x] Inspect Git status and diff for unintended changes (clean starting tree)
- [x] Run the complete regression suite (306/306) and inspect automatic compilation (build OK)
- [x] Verify signed-in dashboards, dialogs and Ethiopian date input at 390/768/1440px
- [x] Record verification results and existing Laravel adapter readiness in VERIFICATION.md
- [ ] Confirm separate TypeScript/production-build success (awaiting platform automatic results; manual commands prohibited)
- [x] Commit the focused verification changes (349dad3)

## Current request: finalization after 297 passing tests
- [x] Establish clean Git and 297-test baseline; inspect automatic checks
- [ ] Close scoped queue race/replay gaps and add regression tests
- [ ] Finish shared Ethiopian date-picker localization and responsive sizing
- [ ] Verify real signed-in flows at 390/768/1440px, run full tests, inspect automatic checks and commit

## Current request: resume exact state and complete SSMS verification
- [ ] Fix the reported department-workspace import error and inspect automatic compilation
- [ ] Audit and finish student leadership operational access, five lifecycle cases, and stacked leader action dialogs
- [ ] Audit Amharic/calendar, documents/exports, tenant isolation and offline regressions
- [ ] Run all tests and signed-in 390/768/1440px flows; record verified outcomes and commit

## Current request: student dashboard cleanup and operational department access
- [ ] Remove student summary card without changing profile access
- [ ] Open existing operational tools for active, tenant-scoped department assignments without changing student identity
- [ ] Add access regressions, run full tests, inspect automatic checks, verify signed-in desktop/phone flows, and commit

## Current request: teacher row-click score editing
- [x] Remove row actions and open the existing Amharic score editor directly from score rows/cards
- [ ] Verify dialog corrections, cancellation, offline persistence, isolation, full tests and automatic checks; commit

## Current request: student hero button polish
- [x] Align published-results action with the hero actions and verify desktop/mobile wrapping and dialog (1440, 768, 390, 320px; reload/reopen)
- [x] Run full Vitest, inspect automatic typecheck/build checks, and commit the focused changes

## Current request: multi-subject results and batch publication
- [ ] Add additional multi-subject averages/ranks without changing per-subject scores
- [ ] Publish verified class/level snapshots through the tenant-owned offline pipeline
- [ ] Show only published personal results in a viewport-safe student dashboard dialog
- [ ] Add regressions, run full tests, inspect automatic checks, and verify the signed-in flow

## Current request: five-point teacher, education and credentials workflow
- [ ] Remove teacher timetable view and verify schedules inside assigned-class details
- [ ] Verify editable offline scores, student search, and flexible assessment points
- [ ] Restrict teacher/class/schedule assignments to education heads
- [ ] Verify pending teacher accounts and chairperson-only tenant-scoped credentials
- [ ] Add rule regressions, run full tests, inspect automatic checks, and verify desktop/phone flows

## Current request: SSMS v1.2 completion directive
- [ ] Add teacher-only assigned-schedule and offline score-entry workspace; make education-head scores read-only
- [ ] Remove teacher student-list navigation and direct page access
- [ ] Replace fixed attendance/settings slots with tenant-owned dynamic lesson schedules and offline updates
- [ ] Add regressions; run full Vitest, typecheck, production build, and signed-in viewport checks

## Current request: local report initialization and filters
- [ ] Complete deterministic demo report samples without changing real-school records
- [ ] Normalize date filters and add safe empty-state recovery
- [ ] Run full regression suite, inspect automatic checks, and verify fresh local sign-in/reports/reload

## Current request: Phase 4 reports and exports
- [x] Implement tenant/role-scoped department reports and accurate period/class/level/status filters
- [x] Add genuine XLSX and Amharic print-to-PDF exports with department workspace actions
- [x] Add regressions, run full tests, inspect automatic build/typecheck and verify signed-in desktop/mobile offline exports

## Current request: architectural and domain workflows
- [ ] Resume completion directive: finish remaining modal/dynamic form gaps and add regression coverage
- [ ] Standardize dashboard navigation labels across roles
- [ ] Membership attendance recording and source-isolated history
- [ ] Open every dashboard quick action in place
- [ ] Chairperson oversight of both attendance streams
- [ ] Custom divisions with optional levels and dynamic assignments
- [ ] Offline mutation regressions, full tests and signed-in viewport verification

## v1.2 Phase 3
- [ ] Independent Mezmur and Arts dashboards, records, practices and media
- [ ] Targeted and scheduled communication workspace
- [ ] Secretary meetings, minutes, document versions, member files and printable ID cards
- [ ] Tenant-aware mutations, offline persistence, isolated navigation and sign-in destinations
- [ ] Regression suite and signed-in desktop/phone verification

## v1.2 Phase 1
- [ ] Tenant department configuration and independent Mezmur/Arts units
- [ ] Tenant educational divisions/levels and historical class/student links
- [ ] Expanded organizational roles and grouped navigation
- [ ] Versioned migration, regression tests, and desktop/tablet/phone verification


- [ ] Audit every app modal for viewport-safe fields/actions and fix any remaining overflow without changing settled records or permissions

- [x] Make Register/Edit School modals viewport-safe with fixed actions, scrollable fields, responsive columns, and device verification

- [x] Unify every tenant login into the Woliso two-column layout with isolated logo/background rendering and regression verification

- [ ] Add compressed per-school logo/background uploads, isolated IndexedDB persistence, login/header display, and regression verification

- [ ] Fix school-root redirects and verify registered/updated schools and assigned managers survive direct navigation and reload

- [ ] Apply six Sunday School domain updates and verify saved-data upgrades and regression tests

- [x] Design system, fonts (ported from archive)
- [x] Core libs: Ethiopian calendar, Amharic search, ETB format, permissions, i18n
- [x] Data types, mock data, store + business rules
- [x] Logo, favicon/manifest
- [x] App shell: sidebar, bottom nav, topbar, role switcher, online/offline + sync queue drawer
- [x] `/api/v1` service (src/services/api.ts) with local mock adapter + IndexedDB sync queue
- [x] Login page (/) and role dashboards
- [x] Students & classes (registration, import preview, promotion)
- [x] Attendance
- [x] Finance (ledger, reversal/adjustment, transfers, contributions, reconciliation)
- [x] Assets & inventory
- [x] Departments, development, mezmur & arts
- [x] Events, tasks, announcements, notifications
- [x] Reports & administration (users, academic years, settings, audit, backup)
- [x] Tests for business rules
- [x] Use school name ቅዱስ ሚካአል ሰንበት ትምህርት ቤት
- [x] Data stays on-device sample data; PHP backend later
- [x] Blend the supplied church photo into the login page with subtle motion and accessible mobile controls
- [x] Verify the photo, login controls, and layout on phone, tablet, and desktop
- [x] Option 4 palette: white cards on off-white canvas, obsidian sidebar/top bar/table headers, amber-orange accents
- [x] Modal-first: forms, student profile and filters open as modals (desktop) / bottom sheets (phone)
- [x] Android-style phone shell (bottom nav, More sheet, FAB, 48px taps) + tablet icon rail + desktop sidebar
- [x] Merge System Administrator role into School Manager (remove admin role)
- [x] Students: whole row/card clickable → detail modal with suspend/reactivate + reset password
- [x] Admin: hide student accounts & student role from Users; clickable rows → detail modals for users, academic years, settings
- [x] Attendance history: 2-column grid, clickable session cards → detail modal
- [x] Global audit: clickable rows/cards → detail modals on remaining pages
- [ ] Dashboard quick actions open their forms in modals on top of the dashboard (all roles)
- [ ] Compact rows (3–4 columns) everywhere; full details + actions move into the row's detail modal

## Current request: Phase 3 layout stabilization
- [x] Separate all four executive dashboards from single-purpose subviews and compact records
- [x] Verify in-place creation/detail dialogs at desktop, 375px and 320px
- [x] Run full regression suite and inspect automatic build/typecheck results

## Current request: full student-teacher experience
- [ ] Reuse full teacher dashboard, classes, attendance, score entry and shared menus without changing student identity
- [ ] Revalidate active school/assignment, revoke ended access and provide a clean return to student dashboard
- [ ] Add regressions, run full tests, inspect automatic checks and verify signed-in 390px/1440px flows

## Current request: shared navigation and role-menu alignment
- [x] Separate the shared Mezmur reading library from department management
- [x] Add Mezmur, Announcements, Events and Tasks to every school role and workspace guard
- [x] Remove the four standalone department management links from the Chairperson menu
- [x] Run navigation regressions, full Vitest, automatic typecheck/build and signed-in browser checks

## Current request: clean non-student department heads
- [x] Remove unlinked sample heads, reassign their tasks/announcements to the chairperson, drop their activity rows
- [x] Store v15 migration preserving scores, finance, assets and teachers
- [x] Department editor accepts only registered students as head
- [x] Tests (360 pass), build OK, 390/1440px login checks; signed-in editor not browser-checked

## Current request: Historical Data Part 2
- [ ] Add scoped financial, attendance, asset and document history contracts, samples, rules and pages
- [ ] Protect posted finance with append-only correction requests; persist local archives and versions through the offline pipeline
- [ ] Wire category routes and guards without changing desktop/mobile navigation rules
- [ ] Run regression suite, inspect automatic checks, verify signed-in 390/768/1440px flows and commit
