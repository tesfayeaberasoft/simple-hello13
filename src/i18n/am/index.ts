import { phase3 } from "./phase3";
import { reports } from "./reports";
import { organization } from "./organization";
import { phase2 } from "./phase2";
import { common } from "./common";
import { dashboard } from "./dashboard";
import { students } from "./students";
import { attendance } from "./attendance";
import { finance } from "./finance";
import { assets } from "./assets";
import { community } from "./community";
import { events } from "./events";
import { admin } from "./admin";
import { domain } from "./domain";
import { tenant } from "./tenant";
import { systemAdmin } from "./tenant";
import { membershipLeadership } from "./membership-leadership";
import { studentLeadership } from "./student-leadership";
import { history } from "./history";

export const am = {
  reports,
  ...common,
  organization,
  phase2,
  phase3,
  dashboard,
  students: { ...students, archived: "በማህደር የተቀመጠ", withdrawn: "የወጣ" },
  attendance,
  finance,
  assets,
  community,
  events,
  admin,
  domain,
  tenant,
  systemAdmin,
  membershipLeadership,
  studentLeadership,
  history,
};
