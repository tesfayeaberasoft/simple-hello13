# Historical data boundaries

- History parent routes render Outlet; index routes render the dashboard, so category pages cannot be hidden by their parent.
- Scope historical rows and aggregate ownership before filtering; missing or mismatched tenant ID/slug denies access to prevent cross-school totals.
- Keep canonical filter dates Gregorian while switching their visible controls between the shared Ethiopian picker and Gregorian input, avoiding year-offset approximations.
- Do not remap history links into student operational department tabs. Ordinary students have no historical-data permission; active student department heads receive a separate `/history` route scoped by validated `ownDepartments`, and revocation removes both menu and direct-route access.
- Part 2 uses optional scoped DTO arrays for backward-compatible history responses; archive versions and pending finance corrections persist as validated, idempotent overlays in the existing tenant store/REST/IndexedDB queue, never altering posted ledger rows.
- Financial history is finance/chairperson-only; secretary has no finance-document access. Archive authorization applies to both existing and proposed records before an append or archive.
- Part 3 projects active-tenant operational sources through pure history rules; independent period definitions, reviewed report snapshots and append-only closing events use the same validated history queue. Store writes recheck both old and proposed periods so date/year reassignment cannot bypass locks.
- Part 4 caches authorized history snapshots under tenant/slug/user/role keys only after online reads with no pending queue changes; offline views and exports re-scope these snapshots, never regenerating undownloaded records. Report periods follow the selected calendar and canonical ISO boundaries; PDF uses the shared print portal and XLSX uses a genuine workbook.
- Project live attendance and Secretary documents/minutes with stable source IDs and validated tenant-owned people; derive missing selectable years from recorded dates. Secretary projections remain read-only in history because operational revisions and files belong to the Secretary editor, not archive mutation storage.

- Financial entries and dated project/event budget allocations require an explicitly defined tenant-owned open period at the allocation start date; edits recheck old and proposed dates. Live transactions never synthesize financial year definitions. Closure timestamps follow validated append-only events; only operational closed notices expire after 28 days, never the lock.
