/**
 * The login gate and Firebase-mode UI, with the auth and data providers replaced by controllable fakes
 * (the real Firebase SDK is never loaded).
 */
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import { SettingsPage } from "./features/SettingsPage";

const fake = vi.hoisted(() => ({
  auth: { mode: "firebase", status: "loading", email: null as string | null, error: null as string | null, signIn: vi.fn(), signOut: vi.fn() },
  data: {
    error: null as string | null,
    ready: false,
    data: { daily: [], ibadah: [], monthly: [], finance: [], book: [], wishlist: [], task: [] },
    exportBackup: vi.fn(),
    importBackup: vi.fn(),
    clearAll: null as (() => Promise<void>) | null,
  },
}));
vi.mock("./lib/auth", () => ({ AuthProvider: ({ children }: { children: unknown }) => children, useAuth: () => fake.auth }));
vi.mock("./lib/store", () => ({ DataProvider: ({ children }: { children: unknown }) => children, useData: () => fake.data }));

beforeEach(() => {
  window.location.hash = "";
  fake.auth = { mode: "firebase", status: "loading", email: null, error: null, signIn: vi.fn(), signOut: vi.fn() };
  fake.data.error = null;
  fake.data.ready = false;
  fake.data.clearAll = null;
});

describe("login gate", () => {
  it("shows a loading state while the sign-in state is unknown, and no pages", () => {
    render(<App />);
    expect(screen.getByRole("status")).toHaveTextContent("Signing in…");
    expect(screen.queryByRole("navigation")).toBeNull();
  });

  it("shows the sign-in screen when signed out, and starts sign-in on request", async () => {
    fake.auth.status = "signed-out";
    render(<App />);
    expect(screen.getByRole("heading", { name: "MyJour" })).toBeInTheDocument();
    expect(screen.queryByRole("navigation")).toBeNull();
    await userEvent.setup().click(screen.getByRole("button", { name: "Sign in with Google" }));
    expect(fake.auth.signIn).toHaveBeenCalledOnce();
  });

  it("keeps a rejected account out and says which account was refused", () => {
    fake.auth.status = "denied";
    fake.auth.email = "stranger@example.com";
    render(<App />);
    expect(screen.getByRole("alert")).toHaveTextContent("stranger@example.com is not allowed to use this app.");
    expect(screen.queryByRole("navigation")).toBeNull();
    expect(screen.queryByRole("heading", { name: "Dashboard" })).toBeNull();
  });

  it("lets the signed-in user in; no 'local mode' notice in Firebase mode", () => {
    fake.auth.status = "signed-in";
    render(<App />);
    expect(screen.getAllByRole("navigation", { name: "Main" })).toHaveLength(2);
    expect(screen.queryByText(/Local mode/)).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows a sync error above the page without hiding the app", () => {
    fake.auth.status = "signed-in";
    fake.data.error = "Missing or insufficient permissions";
    render(<App />);
    expect(screen.getByRole("alert")).toHaveTextContent("Could not sync data: Missing or insufficient permissions");
    expect(screen.getAllByRole("navigation", { name: "Main" })).toHaveLength(2);
  });
});

describe("SettingsPage in Firebase mode", () => {
  it("shows the signed-in account, a sign-out button and no 'erase local data'", async () => {
    fake.auth.status = "signed-in";
    fake.auth.email = "me@example.com";
    render(<SettingsPage />);
    expect(screen.getByText("Synced with Firebase.")).toBeInTheDocument();
    expect(screen.getByText("me@example.com")).toBeInTheDocument();
    expect(screen.queryByText("Danger zone")).toBeNull();
    await userEvent.setup().click(screen.getByRole("button", { name: "Sign out" }));
    expect(fake.auth.signOut).toHaveBeenCalledOnce();
  });
});
