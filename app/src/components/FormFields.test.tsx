import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { emptySlots } from "../lib/schema";
import { FieldInput, type FieldDef } from "./FormFields";

const field = (over: Partial<FieldDef>): FieldDef => ({ key: "k", label: "Label", type: "text", ...over });
const setup = (f: Partial<FieldDef>, value: unknown, extra: Partial<Parameters<typeof FieldInput>[0]> = {}) => {
  const onChange = vi.fn();
  const view = render(<FieldInput field={field(f)} value={value} onChange={onChange} {...extra} />);
  return { onChange, ...view };
};

describe("text, textarea, date, month", () => {
  it("text: labelled input that reports typing", async () => {
    const { onChange } = setup({ type: "text", placeholder: "hint" }, "");
    await userEvent.setup().type(screen.getByLabelText("Label"), "a");
    expect(onChange).toHaveBeenLastCalledWith("a");
    expect(screen.getByPlaceholderText("hint")).toBeInTheDocument();
  });
  it("text: null and undefined render as empty", () => {
    setup({ type: "text" }, null);
    expect(screen.getByLabelText("Label")).toHaveValue("");
  });
  it("textarea", async () => {
    const { onChange } = setup({ type: "textarea" }, "x");
    await userEvent.setup().type(screen.getByLabelText("Label"), "y");
    expect(onChange).toHaveBeenLastCalledWith("xy");
    expect(screen.getByLabelText("Label").tagName).toBe("TEXTAREA");
  });
  it("date and month use native pickers and pass the ISO string through", () => {
    const d = setup({ type: "date" }, "2026-03-05");
    expect(screen.getByLabelText("Label")).toHaveAttribute("type", "date");
    fireEvent.change(screen.getByLabelText("Label"), { target: { value: "2026-04-01" } });
    expect(d.onChange).toHaveBeenCalledWith("2026-04-01");
    d.unmount();
    const m = setup({ type: "month" }, "2026-03");
    expect(screen.getByLabelText("Label")).toHaveAttribute("type", "month");
    fireEvent.change(screen.getByLabelText("Label"), { target: { value: "2026-05" } });
    expect(m.onChange).toHaveBeenCalledWith("2026-05");
  });
});

describe("number", () => {
  it("reports a number, and null when cleared", () => {
    const { onChange } = setup({ type: "number" }, 5);
    const input = screen.getByLabelText("Label");
    expect(input).toHaveValue(5);
    fireEvent.change(input, { target: { value: "12.5" } });
    expect(onChange).toHaveBeenLastCalledWith(12.5);
    fireEvent.change(input, { target: { value: "" } });
    expect(onChange).toHaveBeenLastCalledWith(null);
  });
  it("shows null and undefined as empty", () => {
    setup({ type: "number" }, null);
    expect(screen.getByLabelText("Label")).toHaveValue(null);
  });
});

describe("select", () => {
  const options = ["a", { value: "b", label: "Option B" }];
  it("offers a blank choice when optional and uses labels for object options", async () => {
    const { onChange } = setup({ type: "select", options }, "");
    expect(within(screen.getByLabelText("Label")).getAllByRole("option").map((o) => o.textContent)).toEqual(["–", "a", "Option B"]);
    await userEvent.setup().selectOptions(screen.getByLabelText("Label"), "b");
    expect(onChange).toHaveBeenCalledWith("b");
  });
  it("has no blank choice when required", () => {
    setup({ type: "select", options, required: true }, "a");
    expect(within(screen.getByLabelText(/Label/)).getAllByRole("option")).toHaveLength(2);
    expect(screen.getByText("*")).toBeInTheDocument();
  });
  it("copes with missing options", () => {
    setup({ type: "select", required: true }, "");
    expect(within(screen.getByLabelText(/Label/)).queryAllByRole("option")).toHaveLength(0);
  });
});

describe("suggest", () => {
  it("is free text with a datalist of suggestions", async () => {
    const { onChange, container } = setup({ type: "suggest" }, "", { suggestions: ["Food", "Fuel"] });
    const input = screen.getByLabelText("Label");
    expect(input).toHaveAttribute("list");
    expect(container.querySelectorAll("datalist option")).toHaveLength(2);
    await userEvent.setup().type(input, "Z");
    expect(onChange).toHaveBeenCalledWith("Z");
  });
  it("works with no suggestions", () => {
    const { container } = setup({ type: "suggest" }, "x");
    expect(container.querySelectorAll("datalist option")).toHaveLength(0);
  });
});

describe("checkbox", () => {
  it("toggles and is labelled by the field label", async () => {
    const { onChange } = setup({ type: "checkbox", label: "Bought" }, false);
    await userEvent.setup().click(screen.getByLabelText("Bought"));
    expect(onChange).toHaveBeenCalledWith(true);
  });
  it("reflects a truthy value and can be disabled", () => {
    setup({ type: "checkbox", label: "Bought" }, true, { disabled: true });
    expect(screen.getByLabelText("Bought")).toBeChecked();
    expect(screen.getByLabelText("Bought")).toBeDisabled();
  });
});

describe("rating", () => {
  it("picks a star, and clicking the current star clears it", async () => {
    const user = userEvent.setup();
    const { onChange, rerender } = setup({ type: "rating" }, 0);
    expect(screen.getByText("Not rated")).toBeInTheDocument();
    await user.click(screen.getByRole("radio", { name: "4 stars" }));
    expect(onChange).toHaveBeenLastCalledWith(4);
    rerender(<FieldInput field={field({ type: "rating" })} value={4} onChange={onChange} />);
    expect(screen.getByRole("radio", { name: "4 stars" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByText("4/5")).toBeInTheDocument();
    await user.click(screen.getByRole("radio", { name: "4 stars" }));
    expect(onChange).toHaveBeenLastCalledWith(0);
    expect(screen.getByRole("radio", { name: "1 star" })).toBeInTheDocument();
  });
  it("treats an unset value as not rated", () => {
    setup({ type: "rating" }, undefined);
    expect(screen.getByText("Not rated")).toBeInTheDocument();
  });
});

describe("targets", () => {
  const value = [{ text: "run", done: false }, { text: "read", done: true }];
  it("edits text, ticks done, removes and adds", async () => {
    const user = userEvent.setup();
    const { onChange } = setup({ type: "targets", label: "Targets" }, value);
    await user.type(screen.getByRole("textbox", { name: "Target 1" }), "!");
    expect(onChange).toHaveBeenLastCalledWith([{ text: "run!", done: false }, value[1]]);
    await user.click(screen.getByRole("checkbox", { name: "Target 1 done" }));
    expect(onChange).toHaveBeenLastCalledWith([{ text: "run", done: true }, value[1]]);
    await user.click(screen.getByRole("button", { name: "Remove target 1" }));
    expect(onChange).toHaveBeenLastCalledWith([value[1]]);
    await user.click(screen.getByRole("button", { name: "+ Add target" }));
    expect(onChange).toHaveBeenLastCalledWith([...value, { text: "", done: false }]);
  });
  it("treats a non-array value as an empty list", async () => {
    const { onChange } = setup({ type: "targets" }, undefined);
    await userEvent.setup().click(screen.getByRole("button", { name: "+ Add target" }));
    expect(onChange).toHaveBeenCalledWith([{ text: "", done: false }]);
  });
});

describe("slots", () => {
  it("shows five time slots and edits a pillar and an activity", async () => {
    const user = userEvent.setup();
    const slots = emptySlots();
    const { onChange } = setup({ type: "slots", label: "Reality" }, slots);
    expect(screen.getAllByRole("combobox")).toHaveLength(5);
    await user.selectOptions(screen.getAllByRole("combobox")[0], "Study");
    expect(onChange.mock.calls.at(-1)![0][0]).toMatchObject({ pillar: "Study" });
    await user.type(screen.getAllByRole("textbox")[1], "x");
    expect(onChange.mock.calls.at(-1)![0][1]).toMatchObject({ activity: "x" });
  });
  it("tolerates a missing or short list", () => {
    setup({ type: "slots", label: "Reality" }, undefined);
    expect(screen.getAllByRole("textbox")).toHaveLength(5);
  });
});

describe("errors, hints and accessibility", () => {
  it("shows a hint, which is replaced by the error when there is one", () => {
    const { rerender } = setup({ hint: "Helpful" }, "");
    expect(screen.getByText("Helpful")).toBeInTheDocument();
    rerender(<FieldInput field={field({ hint: "Helpful" })} value="" onChange={() => {}} error="Required" />);
    expect(screen.queryByText("Helpful")).toBeNull();
    expect(screen.getByRole("alert")).toHaveTextContent("Required");
    // The error text sits inside the <label>, so the accessible name also contains it.
    const input = screen.getByRole("textbox");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription("Required");
  });
  it("disables the control when asked", () => {
    setup({ type: "text" }, "x", { disabled: true });
    expect(screen.getByLabelText("Label")).toBeDisabled();
  });
});
