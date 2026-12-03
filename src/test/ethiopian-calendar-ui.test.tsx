import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DateField } from "@/components/common/DateField";
import { DateText } from "@/components/common/DateText";
import { useUi } from "@/stores/ui";
import { ethToIso } from "@/lib/ethiopian-calendar";

afterEach(() => {
  cleanup();
  act(() => useUi.getState().setCalendar("et"));
});

describe("Ethiopian date controls", () => {
  it("clears an optional expected end date instead of silently submitting today's date", () => {
    const onChange = vi.fn();
    render(<DateField value="2026-09-11" onChange={onChange} optional />);
    fireEvent.click(screen.getByRole('button', { name: 'አጽዳ' }));
    expect(onChange).toHaveBeenCalledExactlyOnceWith('');
  });
  it("always displays Ethiopian dates even if a stale Gregorian preference is stored", () => {
    act(() => useUi.getState().setCalendar("gc"));
    const { container } = render(<><DateText iso="2026-09-11" /><DateField value="2026-09-11" onChange={() => undefined} /></>);
    expect(screen.getByText("መስከረም 1 ቀን 2019 ዓ.ም")).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "ወር" })).toHaveTextContent("መስከረም");
    expect(container.querySelector('input[type="date"]')).toBeNull();
    expect(container.textContent).not.toContain("2026-09-11");
  });

  it("exposes the Ethiopian year, month and day controls with an ISO conversion for leap Pagume", () => {
    render(<DateField value="2026-09-11" onChange={vi.fn()} />);
    expect(screen.getByRole("group", { name: "ቀን" })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "ቀን" })).toHaveTextContent("1");
    expect(screen.getByRole("combobox", { name: "ወር" })).toHaveTextContent("መስከረም");
    expect(screen.getByRole("combobox", { name: "ዓመት" })).toHaveTextContent("2019");
    expect(ethToIso({ year: 2019, month: 13, day: 6 })).toBe("2027-09-11");
  });
});
