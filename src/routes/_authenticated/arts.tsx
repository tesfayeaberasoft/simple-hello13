import { createFileRoute } from '@tanstack/react-router';
import { DepartmentPage } from '@/components/phase3/DepartmentPage';
import { phase3Head } from '@/components/phase3/config';
export const Route=createFileRoute('/_authenticated/arts')({head:()=>phase3Head('arts'),component:Page});
function Page() {return <DepartmentPage module="arts"/>;}
