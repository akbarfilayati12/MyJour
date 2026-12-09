import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LoginScreen } from "./LoginScreen";

const auth = vi.hoisted(() => ({
  value: { status: "signed-out", error: null as string | null, email: null as string | null, signIn: vi.fn() },
}));
vi.mock("../lib/auth", () => ({ useAuth: () => auth.value }));

beforeEach(() => {
  auth.value = { status: "signed-out", error: null, email: null, signIn: vi.fn() };
});

describe("LoginScreen", () => {
  it("invites the user to sign in with Google and shows no error", () => {
    render(<LoginScreen />);
    expect(screen.getByRole("heading", { name: "MyJour" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sign in with Google" })).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("starts sign-in when the button is pressed", async () => {
    render(<LoginScreen />);
    await userEvent.setup().click(screen.getByRole("button", { name: "Sign in with Google" }));
    expect(auth.value.signIn).toHaveBeenCalledOnce();
  });

  it("names the rejected account when access is denied", () => {
    auth.value = { ...auth.value, status: "denied", email: "stranger@example.com" };
    render(<LoginScreen />);
    expect(screen.getByRole("alert")).toHaveTextContent("stranger@example.com is not allowed to use this app.");
  });

  it("denies generically when no email is known", () => {
    auth.value = { ...auth.value, status: "denied" };
    render(<LoginScreen />);
    expect(screen.getByRole("alert")).toHaveTextContent("This account is not allowed to use this app.");
  });

  it("shows a sign-in error", () => {
    auth.value = { ...auth.value, error: "popup failed" };
    render(<LoginScreen />);
    expect(screen.getByRole("alert")).toHaveTextContent("popup failed");
  });

  it("can show a denial and an error together", () => {
    auth.value = { ...auth.value, status: "denied", email: "x@y.z", error: "boom" };
    render(<LoginScreen />);
    expect(screen.getAllByRole("alert")).toHaveLength(2);
  });
});
