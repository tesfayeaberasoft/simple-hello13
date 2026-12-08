import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ScrollableStrip } from "@/components/common/ScrollableStrip";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";

let width = 300;
let total = 900;
Object.defineProperty(HTMLElement.prototype, "scrollBy", { configurable: true, writable: true, value: () => {} });
const scrollBy = vi.fn(function (this: HTMLElement, options: ScrollToOptions | number, _y?: number) {
  const left = typeof options === "number" ? options : options.left ?? 0;
  this.scrollLeft = Math.max(0, Math.min(total - width, this.scrollLeft + left));
  fireEvent.scroll(this);
});

beforeEach(() => {
  width = 300; total = 900;
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(() => width);
  vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockImplementation(() => total);
  vi.stubGlobal("PointerEvent", class extends MouseEvent {
    pointerId: number; pointerType: string;
    constructor(type: string, options: PointerEventInit = {}) {
      super(type, options); this.pointerId = options.pointerId ?? 1; this.pointerType = options.pointerType ?? "mouse";
    }
  });
  vi.spyOn(HTMLElement.prototype, "scrollBy").mockImplementation(scrollBy);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); scrollBy.mockClear(); });

function setup() {
  const select = vi.fn();
  const view = render(<ScrollableStrip label={t.history.categories}><Button onClick={select}>{t.history.tabs.students}</Button></ScrollableStrip>);
  return { ...view, select, strip: view.getByRole("navigation", { name: t.history.categories }) };
}

describe("horizontal strip interaction", () => {
  it("offers only the forward control initially and scrolls in both directions", () => {
    const view = setup();
    expect(view.queryByRole("button", { name: t.accessibility.scrollLeft })).toBeNull();
    fireEvent.click(view.getByRole("button", { name: t.accessibility.scrollRight }));
    expect(scrollBy).toHaveBeenLastCalledWith({ left: 240, behavior: "smooth" });
    expect(view.strip.scrollLeft).toBe(240);
    fireEvent.click(view.getByRole("button", { name: t.accessibility.scrollLeft }));
    expect(view.strip.scrollLeft).toBe(0);
  });
  it("updates edge controls after native manual scrolling to the end and back", () => {
    const view = setup();
    view.strip.scrollLeft = 600; fireEvent.scroll(view.strip);
    expect(view.queryByRole("button", { name: t.accessibility.scrollRight })).toBeNull();
    expect(view.getByRole("button", { name: t.accessibility.scrollLeft })).toBeEnabled();
    view.strip.scrollLeft = 0; fireEvent.scroll(view.strip);
    expect(view.queryByRole("button", { name: t.accessibility.scrollLeft })).toBeNull();
    expect(view.getByRole("button", { name: t.accessibility.scrollRight })).toBeEnabled();
  });
  it("removes controls when resizing makes all tabs fit", () => {
    const view = setup();
    width = 1000; fireEvent(window, new Event("resize"));
    expect(view.queryByRole("button", { name: t.accessibility.scrollRight })).toBeNull();
    width = 300; fireEvent(window, new Event("resize"));
    expect(view.getByRole("button", { name: t.accessibility.scrollRight })).toBeEnabled();
  });
  it("drags with a mouse without selecting the tab, but preserves ordinary clicks", () => {
    const view = setup();
    fireEvent.pointerDown(view.strip, { pointerId: 1, pointerType: "mouse", button: 0, clientX: 250 });
    fireEvent.pointerMove(view.strip, { pointerId: 1, pointerType: "mouse", clientX: 100 });
    fireEvent.pointerUp(view.strip, { pointerId: 1, pointerType: "mouse" });
    fireEvent.click(view.getByRole("button", { name: t.history.tabs.students }));
    expect(view.strip.scrollLeft).toBe(150); expect(view.select).not.toHaveBeenCalled();
    fireEvent.click(view.getByRole("button", { name: t.history.tabs.students }));
    expect(view.select).toHaveBeenCalledTimes(1);
  });
  it("leaves touch gestures to native scrolling instead of capturing them", () => {
    const view = setup();
    fireEvent.pointerDown(view.strip, { pointerType: "touch", clientX: 250 });
    fireEvent.pointerMove(view.strip, { pointerType: "touch", clientX: 100 });
    expect(view.strip.scrollLeft).toBe(0); expect(scrollBy).not.toHaveBeenCalled();
    view.strip.scrollLeft = 150; fireEvent.scroll(view.strip);
    expect(view.getByRole("button", { name: t.accessibility.scrollLeft })).toBeEnabled();
  });
  it("respects reduced motion for arrow scrolling", () => {
    vi.spyOn(window, "matchMedia").mockReturnValue({ matches: true } as MediaQueryList);
    const view = setup();
    fireEvent.click(view.getByRole("button", { name: t.accessibility.scrollRight }));
    expect(scrollBy).toHaveBeenCalledWith({ left: 240, behavior: "auto" });
  });
});