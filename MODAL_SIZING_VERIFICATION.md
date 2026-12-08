# Desktop modal sizing verification

## Presentation changes
- Shared AdaptiveDialog windows use desktop-only sizing at 1024px and above.
- Forms containing editable controls or a form element match the Attendance reference: 56rem / 896px, capped to the viewport.
- Explicit form intent covers action-only editors, asset-return selection, leadership actions, and the specifically requested personal-attendance/classes dashboard windows.
- Inspection windows use intrinsic content width, capped at 56rem; built-in Records details declare detail intent independently of their action buttons.
- No tenant, permission, calendar, navigation, history, persistence, or mutation rules were changed.

## Checks performed
- Full Vitest: 56 files, 525/525 passing, including two new edit/save/close interaction regressions.
- Automatic compilation: build OK, latest observed 2026-12-08 07:45:30 UTC.
- No independent TypeScript or production-build command was run: this environment explicitly prohibits these commands. Automatic compilation is not represented as a separately executed production build or tsgo check.
- Signed in through the app's Baja Chairperson login, opened actual registration, event, announcement, and task windows at 390, 768, and 1440px, then read real finance account details through their visible record rows/cards.
- Registration width before/after: phone 390/390px; tablet 672/672px; desktop 672/896px.
- Other checked tablet forms retained their 576px widths; all four checked desktop forms measured 896px.
- Finance inspection measured 284.66px on desktop rather than stretching to 896px; phone/tablet measured 390/576px.
- Checked dialogs and pages had no horizontal overflow and no browser page errors; long forms retained scrollable bodies and visible fixed actions.
- Teacher recording window and student personal-attendance window both measured 896px on desktop through their real permitted accounts.
- Reviewed desktop, phone, finance detail, teacher attendance and student attendance screenshots.
- Leaf route metadata was inspected; no content route was added or changed.

## Repeatable checks
- Interaction regressions: `src/test/adaptive-dialog-interactions.test.tsx`.
- Live viewport checks: `python3 tests/browser/modal-sizing.py` (requires running local preview and supplied demo accounts; browser output/screenshots remain under `/tmp/browser/modal-sizing`).
- Every individual system form was not separately browser-opened; shared sizing applies across AdaptiveDialog callers, with representative forms tested live.