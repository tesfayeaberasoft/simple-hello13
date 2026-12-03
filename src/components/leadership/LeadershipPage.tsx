import { PageHeader } from "@/components/common/PageHeader";
import { RequirePerm } from "@/components/common/RequirePerm";
import { MembershipLifecycle } from "@/components/membership/MembershipLifecycle";
import { t } from "@/i18n";
import { UsersRound } from "lucide-react";

export function LeadershipPage() {
  return (
    <RequirePerm perm="leadership.view">
      <div className="min-w-0 space-y-4 pb-24 md:pb-6">
        <PageHeader
          title={t.membershipLeadership.tabs.leaders}
          description={t.membershipLeadership.leadershipDescription}
          icon={UsersRound}
        />
        <MembershipLifecycle mode="leadership" />
      </div>
    </RequirePerm>
  );
}
