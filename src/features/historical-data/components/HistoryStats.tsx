import type { ReactNode } from "react";

export function HistoryStats({ items }: { items: [string, ReactNode][] }) {
  return <dl className="grid min-w-0 grid-cols-2 gap-4 xl:grid-cols-4">{items.map(([title,value])=><div key={title} className="min-w-0 border-b-2 border-border-warm py-4"><dt className="break-words text-xs font-medium text-muted-foreground">{title}</dt><dd className="mt-2 break-words text-xl font-bold text-navy">{value}</dd></div>)}</dl>;
}
