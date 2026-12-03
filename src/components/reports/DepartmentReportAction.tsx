import { useState } from 'react';
import { BarChart3 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useCurrentUser } from '@/hooks/use-session';
import { reportDepartments, type ReportDepartment } from '@/lib/rules/reports';
import { Dialog, SafeDialogContent, DialogBody, DialogHeader, DialogTitle, DialogDescription, safeDialog } from '@/components/common/AdaptiveDialog';
import { ReportsPage } from './ReportsPage';
import { t } from '@/i18n';

export function DepartmentReportAction({department}:{department:ReportDepartment}) {
  const user=useCurrentUser(),[open,setOpen]=useState(false);
  if(!reportDepartments(user?.role).includes(department))return null;
  return <div className="flex justify-end"><Button variant="outline" className="tap h-auto whitespace-normal" onClick={()=>setOpen(true)}><BarChart3 className="h-4 w-4 shrink-0"/>{t.reports.workspace}</Button><Dialog open={open} onOpenChange={setOpen}><SafeDialogContent className="sm:max-w-6xl" sheetClassName="sm:max-w-6xl"><DialogHeader className={safeDialog.header}><DialogTitle>{t.reports.departments[department]}</DialogTitle><DialogDescription>{t.reports.title}</DialogDescription></DialogHeader><DialogBody>{open&&<ReportsPage department={department}/>}</DialogBody></SafeDialogContent></Dialog></div>;
}
