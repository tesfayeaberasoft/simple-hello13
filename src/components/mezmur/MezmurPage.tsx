import { DepartmentPage } from "@/components/phase3/DepartmentPage";
import { MezmurLibraryPage } from "@/components/mezmur/MezmurLibraryPage";
import type { Quick } from "@/components/quick/quick";

/** Management forms stay in the department workspace; browse opens the shared member library. */
export function MezmurPage({ quick }: { quick?: Quick } = {}) {
  if (quick?.action === "browse") return <MezmurLibraryPage quick={quick} />;
  return <DepartmentPage module="mezmur" {...(quick ? { quick } : {})} />;
}
