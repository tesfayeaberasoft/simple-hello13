# SSMS final verification

## Bell preview and receive-only department-head announcements — 2026-12-09
- The bell now combines general notifications with real announcement records visible to the signed-in user. Announcement visibility uses tenant/school, student/class and active leadership scope; cross-school records are excluded. Both sources sort together by creation time and only the newest three render.
- Reading an announcement updates its own `readBy` state; general notifications retain their existing read state. Mark-all handles both sources. A newly published fourth item becomes first and evicts the previously third visible item without deleting any stored record.
- `ሁሉንም ተመልከት` explicitly opens the active school's canonical `/announcements` route with empty search state, closes the dropdown and activates the existing Announcements navigation item. No duplicate announcement route was introduced.
- Active student department heads without announcement publishing permission receive department, leadership-role and published Phase 3 department messages on their student Announcements page. Unrelated departments, other schools and the publishing action remain excluded; the saved account stays a student.
- Full Vitest after the final changes: **68 files, 606/606 passed** with two workers. Existing unrelated React `act(...)` warnings remain. Automatic compilation reports **build OK**, latest entry `2026-12-09T10:34:57Z`; independent manual TypeScript/production commands remain prohibited by this environment.
- Fresh live Chairperson sessions at **390×844, 768×1024 and 1440×1000**: the bell showed three records before and after publishing a fourth, the new record was first, the former third was evicted, the canonical route and active menu were confirmed, dropdowns stayed within the viewport, document/body widths exactly matched each viewport and no uncaught page errors occurred.
- A separate live same-device flow published a Finance-department announcement as Chairperson, signed out, signed in as the Finance student head at 390×844, opened Announcements through the bell and confirmed the incoming message with no publish button, no overflow and no page errors. Browser artifacts remain under `/tmp/browser/announcements-cap/`; no credentials or browser storage were copied into the project.

## Budget-year indicators and write guards — 2026-12-09
- Operational notices display all explicitly school-managed open financial periods. Current closure timestamps follow validated append-only events, clear on reopen and refresh on re-close. Legacy timestamps derive from closing events; notices expire after 28 days without unlocking the year. Untouched demonstration years do not authorize real finance writes or receive live open badges.
- Income/expense, transfer and correction creation require an owned defined open financial period. Project/event budget allocations use their start date; edits recheck original and proposed start dates. Callers keep editors open on rejection. The payment mock adapter independently revalidates the period when queued payments replay.
- Transaction projection no longer creates financial-year definitions; unmatched legacy transactions remain in historical records. Academic-year rules, stored ledger amounts and historical locks are preserved.
- Full Vitest: **64 files, 587/587 passed** with two workers. Fifteen new regressions cover multiple years, 28-day boundary, immutable timestamps, reopen/re-close, legacy fallback, sample eligibility, owned date boundaries, income/expense rejection, no automatic years, budget edit guards, persisted timestamps, queued-payment rejection and stale sessions. Existing React act warnings remain.
- Latest automatic compilation: **build OK**, 2026-12-09T07:36:55Z; git diff --check passed. Separate manual TypeScript/production builds were not run because environment instructions prohibit them.
- Fresh signed-in chairperson browser flows opened 2019 and 2020 and closed 2020 through actual administration forms at 390×844, 768×1024 and 1440×1000. Finance reflected both years and the closure with zero horizontal overflow and zero page errors. Subsequent sample-eligibility refinement is covered by regression tests; a repeat browser pass after that refinement remains incomplete.
- Remaining: finance-actor form submission, browser reopen/re-close and offline readback. The attempted finance login did not expose recording controls; that browser flow was not verified. Credits ran out before investigation could continue. Rule/store persistence and queued-payment closure rejection are verified by tests, not claimed as browser results. No cross-device/server enforcement is claimed.
- Browser scripts/screenshots are temporary under /tmp/browser/budget. No credentials or browser storage were added to the project; existing content-route metadata was inspected and no new content route or image was introduced.

## Final year-isolation and viewport sign-off — 2026-12-09
- Starting tree was clean. The preceding attendance, dashboard-count, responsibility-label and Membership contribution fixes were already committed as `82dc953`; this request changes verification documentation only.
- Full Vitest: **63 files, 572/572 passed, zero failures**, with two workers. Existing React `act(...)` warnings remain; this is not a warning-free run. `git diff --check` passed.
- Latest available automatic compilation: **build OK**, `2026-12-09T05:54:57Z`. Independent manual TypeScript/production-build commands are prohibited by the environment and were not run; no separate success is claimed.
- Fresh signed-in chairperson and registered student Membership-head sessions at **390×844, 768×1024, 1440×1000** passed **167 checks**. All 99 captured page/dialog states had document/body widths within the viewport and no uncaught page errors. Populated pages included dashboards, students, attendance, leadership, administration, finance, assets, reports and student/attendance/document/department/leadership history.
- Actual navigation clicks confirmed flat desktop sidebar navigation without category headings, grouped tablet navigation and categorized phone More-sheet links. Overflowing strips passed both chevrons, mouse dragging and horizontal wheel scrolling at each width; native phone touch swipes also passed. Fitting strips correctly omit helpers.
- Fifteen dialogs per width were checked: registration, events, announcements, tasks, chairperson student profile, finance/assets details, student/attendance/document history, Membership profile/import/promotion/offline profile and attendance entry. Each remained within the viewport and 90% height, without internal horizontal overflow. Screenshots confirmed fixed actions and scrolling fields. Registration used flex-column/hidden-overflow framing and an auto-scrolling body. Desktop dialogs fit their contents: registration/profile 768px, import/promotion 672px, task/attendance entry 896px; no obsolete universal 896px-width assumption was imposed.
- Student year selector defaults to the open 2019 year and has no All-year option. Membership profile hides the Contributions block while the chairperson profile retains it. Membership import/promotion forms open safely through the actual student-head workspace; attendance entry shows the 2019 year. With networking disabled the populated profile reopened; after reconnect/reload the signed-in list remained populated.
- Passing regressions cover year-specific attendance/save rejection, source-preserving promotion, closed-year locks, active-year counts, responsibility labels, tenant isolation and preserved amounts. This browser pass did not perform a new promotion save, closing/reopening cycle or server synchronization; those are not claimed as newly verified end-to-end.
- Content-route metadata, including `/`, was inspected; leaf routes carry direct metadata or the existing history/department/Phase 3 helpers. Redirect-only routes and shared layouts are not content pages. No meaningful absolute HTTPS cover image was introduced.
- Repeatable script, results and screenshots are under `/tmp/browser/ssms-final-20261209/`; no browser storage or credentials were copied into the project. Uncached offline document reload and cross-device Laravel delivery remain outside the verified scope. Older unchecked roadmap sections are historical requests, not newly verified work.

## Horizontal navigation strips — 2026-12-08
- Shared ScrollableStrip now supplies measured left/right chevrons, smooth incremental scrolling, reduced-motion support, native touch/trackpad scrolling, mouse dragging with click suppression, focused/selected item visibility and resize measurement.
- Applied to all existing horizontally scrollable navigation strips: History, Leadership/Membership, Administration, Finance/Assets and Education day tabs (shared TabPills), student-profile tabs, Development and Departments helpers. Existing selection handlers and domain data remain unchanged; no sidebar grouping, permission, calendar, storage or appointment rules were modified.
- Full Vitest: **55 files, 523/523 passed**; six new interaction tests cover edges, arrow movement, native scroll state, resizing, mouse drag versus clicks, touch delegation and reduced motion. `git diff --check` passed.
- Automatic compilation: **build OK**, latest entry `2026-12-08T06:52:59Z`, after fixing the scrollBy mock's overloaded TypeScript signature. Separate manual typecheck and production-build commands are prohibited by this environment; no independent result is claimed.
- Browser: fresh chairperson login; History, Leadership, Administration, Finance and Assets at **390×844, 768×1024, 1440×1000**. All 15 page/viewport combinations had zero document horizontal overflow and no uncaught browser errors. Overflowing strips passed arrow navigation, mouse drag, horizontal wheel and last-item activation; actual touch swipes passed on the overflowing 390px strips. Bars whose items fit correctly omit arrows.
- Offline: arrows on an already loaded History page still scroll with networking disabled. Uncached/full document navigation in the development preview fails offline (no service-worker document cache); this existing limitation was not changed by a presentation-only task.
- Leaf metadata was inspected, including index; historical and Phase 3 leaf routes delegate their metadata to existing historyHead/phase3Head helpers. Screenshots and browser scripts remain under `/tmp/browser/ssms-scroll/`, not the repository.

## Education-head tasks and teacher delivery — 2026-12-07
- Added the task destination to the student Education-head workspace, routing `department-tasks` to the shared task page without duplicate standalone links or changes to desktop-flat/mobile-grouped navigation.
- The task form now selects multiple recipients through touch-friendly checkboxes. Each recipient receives a separate tenant/slug/department-owned task through `submitOrQueue`; successful recipients are removed from the selection if a later submission fails.
- Full Vitest: **54 files, 517/517 passed**. Updated stale queue fixtures to include real tenant actors and tasks rather than bypassing authorization. Existing unrelated React `act(...)` warnings remain.
- UI regression covers assigning one task to both an external and student-selected teacher, offline readback, persisted rehydration, recipient-only status changes and head queue replay without duplicate assignments. Existing tests cover demo student heads, departmental history, appointment lifecycle, tenant isolation and the multiple-appointment setting.
- Browser: fresh student Education-head login and task-menu click at **390×844, 768×1000, 1440×1000**; created two direct assignments with network disabled, reconnected/reloaded, signed in as each external teacher and confirmed exactly one assignment and persisted Completed status. Page widths exactly matched each viewport; screenshots confirmed safe dialogs and visible actions; no uncaught browser errors.
- Student-selected teacher delivery was verified through the UI regression, not separately through Playwright. Browser artifacts remain under `/tmp/browser/tasks/`.
- Automatic compilation: **build OK**, latest available entry `2026-12-07T18:39:14Z`. Separate manual TypeScript and production-build commands are prohibited in this environment; no independent result is claimed. The existing local REST adapter remains in use, so this verifies same-device delivery, not cross-device server synchronization or uncached offline page reload.

## Historical Data Part 1 sign-off — 2026-12-05
- Full Vitest run after the Gregorian display adjustment: **48 files, 421/421 passed**.
- Independent typecheck (`oj typecheck -b --noEmit`): zero errors. Production build (`vite build`): succeeded.
- Signed in as the Baja chairperson at **390×844**, **768×1024**, **1440×1000** and opened the history dashboard plus the student, education, leadership and department history pages: document/body width equals the viewport on every page, no Latin-script words in the page content, no uncaught browser errors.
- On each category page switched the calendar to Gregorian (እ.ኤ.አ) and opened the first row: the detail dialog stays inside the viewport, at most 90% of its height, with no internal horizontal overflow (bottom sheet at 390px, centered 672px dialog at 768/1440px).
- Offline: with the network disabled, moving between already-opened history pages, listing rows and opening a detail work from on-device data; after reconnecting and reloading, the session and rows persist.
- Limitation: the app registers no service worker, so a reload, or a page not yet opened in the current session, does not load while offline. Laravel remains disconnected.
- Browser artifacts stayed in `/tmp/browser/history-part1/`.

# Earlier verification — 2026-12-03

## Latest rerun — 11:20 UTC
- Starting working tree was clean. The uploaded historical 49/52 result was not reproducible as that exact test group in this checkout.
- First focused run: 43/44 passed. The remaining failure expected a privately targeted outgoing announcement on the default received tab. Updated the test to select the existing sent tab before checking the saved title; no application behavior or permissions changed.
- Expanded focused rerun: **5 files, 54/54 passed**, including legacy-student migration, recipient selectors, leadership lifecycle and operational navigation.
- Full Vitest rerun: **41 files, 327/327 passed**, zero failed tests. Existing React `act(...)` warnings remain in leadership, branding and teacher tests; this is not a warning-free run.
- Automatic preview compilation: **build OK**, latest available entry 2026-12-03T11:19:58Z. Independent TypeScript and production builds were not run because this environment prohibits manual execution; their separate success remains unverified.
- At **390×844** and **1440×1000**, signed in through the real manager form and checked dashboard, students, departments, leadership and announcements: no horizontal document/body overflow or uncaught browser errors.
- Opened student registration, department creation, leadership assignment and announcement forms at both widths: dialogs fit the viewport, stay within 90% viewport height and have no horizontal internal overflow. Screenshots confirmed scrolling content and visible footer actions. Inspected labels and Ethiopian day/month/year pickers use Amharic with **ዓ.ም**; no claim of an exhaustive every-screen copy audit.
- End-to-end at both widths: selected the existing student by name, published a private announcement offline, verified one tenant-owned pending IndexedDB queue item with a client UUID and one school data snapshot, reopened sent details, reloaded online and confirmed the message persisted. Then signed in through the student form and read the actual saved message in the inbox dialog. Navigation to another school's announcements rejected the mismatched session and redirected to that school's login without showing the private title.
- Browser checks used isolated contexts; screenshots/scripts stay in `/tmp/browser/ssms-rerun/`, not the repository. Laravel remains disconnected: live authentication, tenant authorization, idempotency, CORS and persistence still require real-server integration and verification.

The sections below describe an earlier verification pass, not the latest test totals.

## Changes
- Starting Git tree was clean; there were no uncommitted application changes to recover.
- Replaced a stale date-picker CSS assertion with a behavioral regression: cancelling an assignment end preserves its active status and does not enqueue a write.
- Completed the missing Open Graph/Twitter metadata on both leadership routes. No permissions, data, credentials, calendar logic or layout changed.

## Regression results
- Full suite: **39 files, 306 tests passed**, zero failures (`bunx vitest run --maxWorkers=2`). The uploaded brief's historical 297 + 20 total is not the current checkout's test count.
- Existing coverage includes cross-school/session queue races, idempotency-key preservation, delayed mock-request rejection, pending-write recovery, Ethiopian dates and leap Pagume conversion.
- `git diff --check` passed.
- Automatic preview compilation reported `build OK`. Manual TypeScript and production-build commands are prohibited in this environment; no separate successful production build or typecheck is claimed. Deployment checks remain to be confirmed from the platform's automatic results.

## Browser verification
Fresh isolated browser contexts at **390×844**, **768×1024**, **1440×1000**:
- Signed-in chairperson, teacher and student dashboards: document/body widths equal viewport widths, no horizontal page overflow, no uncaught browser errors.
- Student registration, event creation/detail, teacher score-entry and student results dialogs: within viewport bounds at all three widths. Registration and event forms capped at 90% viewport height; fixed actions and scrolling fields visually checked.
- Chairperson sign-in exercised through the username/password form. Ethiopian event start/end selectors changed to Meskerem 1, 2019; event saved, page reloaded and saved detail reopened at each width. UI readback: **መስከረም 1 ቀን 2019 ዓ.ም**.
- Student result dialog was verified in its actual unpublished/empty state, not as proof of a populated publication flow. Publication and teacher saves are covered by the passing regression suite.
- Browser artifacts stayed under `/tmp/browser/ssms-final/`, outside the repository. Demo writes were isolated to these browser contexts and did not affect the user's browser data.

## Laravel readiness and limits
- Existing configurable `VITE_API_BASE_URL`, `/api/v1` REST client, bearer authorization, `X-Tenant-Slug`, tenant paths and `X-Client-UUID` headers remain intact.
- IndexedDB queue partitions and captured-session checks remain intact; pure domain rules can be mirrored in the future server.
- Laravel is **not connected**. Live server authentication, tenant authorization, idempotency, CORS and persistence are not verified. Confirm the composed base URL/path against the real server's route prefix before enabling it.
- This request verifies the current checkout; older unchecked roadmap items are historical requests, not assertions that their implementation is missing or newly verified.