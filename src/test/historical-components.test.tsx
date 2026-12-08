import { fireEvent, render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CalendarSelector } from "@/features/historical-data/components/CalendarSelector";
import { t } from "@/i18n";
import { HistoricalFilters } from "@/features/historical-data/components/HistoricalFilters";
import { HistoryDetail } from "@/features/historical-data/components/HistoryDetail";

 describe("historical shared controls", () => {
  it("emits search changes without discarding the selected calendar", () => {
    const onChange = vi.fn();
    const { getByRole } = render(<HistoricalFilters value={{ calendar: "gregorian" }} onChange={onChange} calendar="gregorian" years={[2017, 2018]} fields={["academicYear"]} />);
    fireEvent.change(getByRole("textbox"), { target: { value: "ST-2018" } });
    expect(onChange).toHaveBeenCalledWith({ calendar: "gregorian", query: "ST-2018" });
  });

  it("clears filters but retains the Gregorian selection", () => {
    const onChange = vi.fn();
    const { getByRole } = render(<HistoricalFilters value={{ calendar: "gregorian", query: "student", academicYear: 2018 }} onChange={onChange} calendar="gregorian" years={[2018]} fields={["academicYear"]} />);
    fireEvent.click(getByRole("button", { name: t.history.filters.clear }));
    expect(onChange).toHaveBeenCalledWith({ calendar: "gregorian" });
  });

  it("switches calendar using the selected radio control", () => {
    const onChange = vi.fn();
    const { getAllByRole } = render(<CalendarSelector value="ethiopian" onChange={onChange} />);
    const gregorian = getAllByRole("radio")[1];
    if (!gregorian) throw new Error("Missing calendar control");
    fireEvent.click(gregorian);
    expect(onChange).toHaveBeenCalledWith("gregorian");
  });

  it("closes a historical detail through its footer action", () => {
    const onClose = vi.fn();
    const { getAllByRole } = render(<HistoryDetail open title="Detail" onClose={onClose}><p>Body</p></HistoryDetail>);
    const buttons = getAllByRole("button");
    const close = buttons.at(-1);
    if (!close) throw new Error("Missing close action");
    fireEvent.click(close);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
