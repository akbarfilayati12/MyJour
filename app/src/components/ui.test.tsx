import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { Badge, EmptyState, Modal, PageHeader, Progress, Spinner, cx } from "./ui";

describe("cx", () => {
  it("joins truthy parts and drops false, null, undefined and empty strings", () => {
    expect(cx("a", false, null, undefined, "", "b")).toBe("a b");
    expect(cx()).toBe("");
  });
});

describe("PageHeader", () => {
  it("shows the title, optional subtitle and actions", () => {
    render(<PageHeader title="Finance" subtitle="Money" actions={<button>Add</button>} />);
    expect(screen.getByRole("heading", { level: 1, name: "Finance" })).toBeInTheDocument();
    expect(screen.getByText("Money")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add" })).toBeInTheDocument();
  });
  it("omits subtitle and actions when not given", () => {
    const { container } = render(<PageHeader title="Only title" />);
    expect(container.querySelectorAll("p")).toHaveLength(0);
    expect(screen.queryByRole("button")).toBeNull();
  });
});

describe("Modal", () => {
  it("is an accessible dialog labelled by its title and focuses the first field", () => {
    render(
      <Modal title="Add thing" onClose={() => {}}>
        <input aria-label="first" />
        <input aria-label="second" />
      </Modal>,
    );
    expect(screen.getByRole("dialog", { name: "Add thing" })).toHaveAttribute("aria-modal", "true");
    expect(screen.getByLabelText("first")).toHaveFocus();
  });

  it("closes with Escape, the ✕ button and a click on the backdrop, but not a click inside", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(
      <Modal title="T" onClose={onClose}>
        <p>body</p>
      </Modal>,
    );
    await user.click(screen.getByText("body"));
    expect(onClose).not.toHaveBeenCalled();
    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalledTimes(2);
    await user.pointer({ keys: "[MouseLeft]", target: screen.getByRole("dialog").parentElement! });
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it("locks page scroll while open and restores it on unmount", () => {
    document.body.style.overflow = "auto";
    const { unmount } = render(<Modal title="T" onClose={() => {}}>x</Modal>);
    expect(document.body.style.overflow).toBe("hidden");
    unmount();
    expect(document.body.style.overflow).toBe("auto");
  });

  it("does not steal focus back while typing (regression: one character per field)", async () => {
    const user = userEvent.setup();
    function Host() {
      const [a, setA] = useState("");
      return (
        <Modal title="T" onClose={() => {}}>
          <input aria-label="a" value={a} onChange={(e) => setA(e.target.value)} />
          <input aria-label="b" />
        </Modal>
      );
    }
    render(<Host />);
    await user.click(screen.getByLabelText("b"));
    await user.type(screen.getByLabelText("b"), "xyz");
    expect(screen.getByLabelText("b")).toHaveValue("xyz");
    expect(screen.getByLabelText("b")).toHaveFocus();
    await user.type(screen.getByLabelText("a"), "123");
    expect(screen.getByLabelText("a")).toHaveValue("123");
  });

  it("calls the latest onClose after a re-render", async () => {
    const user = userEvent.setup();
    const first = vi.fn();
    const second = vi.fn();
    const { rerender } = render(<Modal title="T" onClose={first}>x</Modal>);
    rerender(<Modal title="T" onClose={second}>x</Modal>);
    await user.keyboard("{Escape}");
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });

  it("renders an optional footer", () => {
    render(<Modal title="T" onClose={() => {}} footer={<button>Save</button>}>x</Modal>);
    expect(screen.getByRole("button", { name: "Save" })).toBeInTheDocument();
  });
});

describe("small display components", () => {
  it("Badge renders its text", () => {
    render(<Badge tone="green">Done</Badge>);
    expect(screen.getByText("Done")).toHaveClass("bg-emerald-100");
  });
  it("Badge defaults to the slate tone", () => {
    render(<Badge>Plain</Badge>);
    expect(screen.getByText("Plain")).toHaveClass("bg-slate-100");
  });
  it("EmptyState shows text and an optional action", () => {
    render(<EmptyState text="Nothing" action={<button>Go</button>} />);
    expect(screen.getByText("Nothing")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Go" })).toBeInTheDocument();
  });
  it("Spinner is a status region with a default and a custom label", () => {
    const { rerender } = render(<Spinner />);
    expect(screen.getByRole("status")).toHaveTextContent("Loading…");
    rerender(<Spinner label="Signing in…" />);
    expect(screen.getByRole("status")).toHaveTextContent("Signing in…");
  });
  it.each([
    [0.5, 50, "50%"],
    [0, 0, "0%"],
    [1, 100, "100%"],
    [1.7, 170, "100%"], // value above 1 is clamped visually
    [-0.4, -40, "0%"], // negative is clamped visually
  ])("Progress(%s) reports %s and draws %s", (value, now, width) => {
    render(<Progress value={value} />);
    const bar = screen.getByRole("progressbar");
    expect(bar).toHaveAttribute("aria-valuenow", String(now));
    expect((bar.firstChild as HTMLElement).style.width).toBe(width);
  });
  it("Progress supports tones", () => {
    render(<Progress value={0.2} tone="rose" />);
    expect(screen.getByRole("progressbar").firstChild).toHaveClass("bg-rose-500");
  });
});
