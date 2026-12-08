import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import { cn } from "@/lib/utils";

/** Presentation-only navigation: native touch scrolling, mouse drag and edge controls. */
export function ScrollableStrip({ children, label, className, role }: {
  children: ReactNode; label: string; className?: string; role?: "tablist";
}) {
  const id = useId();
  const viewport = useRef<HTMLElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; left: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);
  const [edges, setEdges] = useState({ overflow: false, left: false, right: false });
  const measure = useCallback(() => {
    const el = viewport.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    const next = { overflow: max > 1, left: el.scrollLeft > 1, right: el.scrollLeft < max - 1 };
    setEdges(old => old.overflow === next.overflow && old.left === next.left && old.right === next.right ? old : next);
  }, []);
  const reveal = useCallback((target: Element | null) => {
    const el = viewport.current;
    if (!el || !target) return;
    const bounds = el.getBoundingClientRect();
    const item = target.getBoundingClientRect();
    if (item.left < bounds.left) el.scrollLeft += item.left - bounds.left;
    else if (item.right > bounds.right) el.scrollLeft += item.right - bounds.right;
    measure();
  }, [measure]);
  useEffect(() => {
    measure();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    if (viewport.current) observer?.observe(viewport.current);
    if (content.current) observer?.observe(content.current);
    window.addEventListener("resize", measure);
    return () => { observer?.disconnect(); window.removeEventListener("resize", measure); };
  }, [measure]);
  useEffect(() => {
    measure();
    reveal(content.current?.querySelector('[aria-current="page"], [aria-selected="true"], [aria-pressed="true"]') ?? null);
  }, [children, measure, reveal]);
  const scroll = (direction: number) => {
    const el = viewport.current;
    if (!el) return;
    el.scrollBy({ left: direction * Math.max(44, el.clientWidth * 0.8), behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };
  return <div className={cn("grid w-full min-w-0 max-w-full items-center gap-1", edges.overflow ? "grid-cols-[44px_minmax(0,1fr)_44px]" : "grid-cols-[minmax(0,1fr)]", className)} data-scrollable-strip>
    {edges.overflow && <Button type="button" variant="outline" size="icon" className={cn("shadow-none", !edges.left && "invisible")} disabled={!edges.left} aria-hidden={!edges.left} aria-label={t.accessibility.scrollLeft} title={t.accessibility.scrollLeft} aria-controls={id} onClick={() => scroll(-1)}><ChevronLeft aria-hidden /></Button>}
    <nav ref={viewport} id={id} aria-label={label} {...(role ? { role } : {})}
      className="min-w-0 max-w-full overflow-x-auto overscroll-x-contain no-scrollbar py-1"
      onScroll={measure} onFocusCapture={event => reveal(event.target)}
      onPointerDown={event => {
        if (event.pointerType !== "mouse" || event.button !== 0) return;
        suppressClick.current = false;
        drag.current = { id: event.pointerId, x: event.clientX, left: event.currentTarget.scrollLeft, moved: false };
      }}
      onPointerMove={event => {
        const start = drag.current;
        if (!start || start.id !== event.pointerId) return;
        const delta = event.clientX - start.x;
        if (!start.moved && Math.abs(delta) < 6) return;
        if (!start.moved) event.currentTarget.setPointerCapture?.(event.pointerId);
        start.moved = true;
        suppressClick.current = true;
        event.preventDefault();
        event.currentTarget.scrollLeft = start.left - delta;
        measure();
      }}
      onPointerUp={() => { drag.current = null; }}
      onPointerCancel={() => { drag.current = null; suppressClick.current = false; }}
      onLostPointerCapture={() => { drag.current = null; }}
      onClickCapture={event => {
        if (suppressClick.current) { event.preventDefault(); event.stopPropagation(); suppressClick.current = false; }
      }}>
      <div ref={content} className="flex w-max min-w-full items-center gap-2 [&>*]:shrink-0 [&>*]:whitespace-nowrap">{children}</div>
    </nav>
    {edges.overflow && <Button type="button" variant="outline" size="icon" className={cn("shadow-none", !edges.right && "invisible")} disabled={!edges.right} aria-hidden={!edges.right} aria-label={t.accessibility.scrollRight} title={t.accessibility.scrollRight} aria-controls={id} onClick={() => scroll(1)}><ChevronRight aria-hidden /></Button>}
  </div>;
}