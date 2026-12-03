import { createFileRoute } from '@tanstack/react-router';
import { DepartmentPage } from '@/components/phase3/DepartmentPage';
import { phase3Head } from '@/components/phase3/config';
export const Route=createFileRoute('/_authenticated/communication')({head:()=>phase3Head('communication'),component:Page});
function Page() {return <DepartmentPage module="communication"/>;}
