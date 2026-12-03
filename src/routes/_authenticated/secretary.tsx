import { createFileRoute } from '@tanstack/react-router';
import { DepartmentPage } from '@/components/phase3/DepartmentPage';
import { phase3Head } from '@/components/phase3/config';
export const Route=createFileRoute('/_authenticated/secretary')({head:()=>phase3Head('secretary'),component:Page});
function Page() {return <DepartmentPage module="secretary"/>;}
