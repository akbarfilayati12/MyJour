/** The whole app in local mode: routing, navigation and layout. */
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import App from "./App";

beforeEach(() => {
  window.location.hash = "";
});

const open = async (hash = "") => {
  window.location.hash = hash;
  const user = userEvent.setup();
  render(<App />);
  await screen.findByRole("heading", { level: 1 });
  return user;
};
const heading = () => screen.getByRole("heading", { level: 1 }).textContent;

describe("App in local mode", () => {
  it("opens on the dashboard without any login and says data stays in the browser", async () => {
    await open();
    expect(heading()).toBe("Dashboard");
    expect(screen.queryByRole("button", { name: "Sign in with Google" })).toBeNull();
    expect(screen.getAllByText(/Local mode: data stays in this browser/).length).toBeGreaterThan(0);
  });

  it.each([
    ["#/daily", "Daily"],
    ["#/ibadah", "Ibadah"],
    ["#/monthly", "Monthly"],
    ["#/finance", "Finance"],
    ["#/book", "Books"],
    ["#/wishlist", "Wishlist"],
    ["#/task", "Tasks"],
    ["#/settings", "Settings"],
  ])("route %s shows %s", async (hash, title) => {
    await open(hash);
    expect(heading()).toBe(title);
  });

  it("sends unknown addresses back to the dashboard", async () => {
    await open("#/does-not-exist");
    expect(heading()).toBe("Dashboard");
    expect(window.location.hash).toBe("#/");
  });

  it("navigates with the sidebar links and marks the current page", async () => {
    const user = await open();
    const sidebar = screen.getAllByRole("navigation", { name: "Main" })[0];
    await user.click(within(sidebar).getByRole("link", { name: /Finance/ }));
    expect(heading()).toBe("Finance");
    expect(within(sidebar).getByRole("link", { name: /Finance/ })).toHaveAttribute("aria-current", "page");
    expect(within(sidebar).getByRole("link", { name: /Dashboard/ })).not.toHaveAttribute("aria-current");
  });

  it("the Dashboard link is only active on the dashboard itself", async () => {
    await open("#/task");
    const sidebar = screen.getAllByRole("navigation", { name: "Main" })[0];
    expect(within(sidebar).getByRole("link", { name: /Dashboard/ })).not.toHaveAttribute("aria-current");
  });

  describe("mobile bottom navigation", () => {
    const bottom = () => screen.getAllByRole("navigation", { name: "Main" })[1];

    it("shows the four main pages and a More button", async () => {
      await open();
      // Icons are decorative, so compare the letters only.
      expect(within(bottom()).getAllByRole("link").map((l) => l.textContent?.replace(/[^A-Za-z]/g, ""))).toEqual(["Dashboard", "Daily", "Ibadah", "Finance"]);
      expect(within(bottom()).getByRole("button", { name: /More/ })).toHaveAttribute("aria-expanded", "false");
    });

    it("More lists the remaining pages, navigates and then closes", async () => {
      const user = await open();
      const more = within(bottom()).getByRole("button", { name: /More/ });
      await user.click(more);
      expect(more).toHaveAttribute("aria-expanded", "true");
      for (const label of ["Monthly", "Books", "Wishlist", "Tasks", "Settings"]) {
        expect(within(bottom()).getByRole("link", { name: new RegExp(label) })).toBeInTheDocument();
      }
      await user.click(within(bottom()).getByRole("link", { name: /Wishlist/ }));
      expect(heading()).toBe("Wishlist");
      expect(within(bottom()).getByRole("button", { name: /More/ })).toHaveAttribute("aria-expanded", "false");
    });

    it("More toggles closed when pressed again", async () => {
      const user = await open();
      const more = within(bottom()).getByRole("button", { name: /More/ });
      await user.click(more);
      await user.click(more);
      expect(more).toHaveAttribute("aria-expanded", "false");
      expect(within(bottom()).queryByRole("link", { name: /Settings/ })).toBeNull();
    });

    it("a main link closes an open More menu", async () => {
      const user = await open();
      await user.click(within(bottom()).getByRole("button", { name: /More/ }));
      await user.click(within(bottom()).getByRole("link", { name: /Daily/ }));
      expect(heading()).toBe("Daily");
      expect(within(bottom()).queryByRole("link", { name: /Settings/ })).toBeNull();
    });
  });
});
