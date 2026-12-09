import { screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderPage, seed, stored } from "../test/render";
import { SettingsPage } from "./SettingsPage";

const { download } = vi.hoisted(() => ({ download: vi.fn() }));
vi.mock("../lib/csv", async (orig) => ({ ...(await orig<typeof import("../lib/csv")>()), download }));

beforeEach(() => download.mockClear());
afterEach(() => vi.restoreAllMocks());

const tx = { id: "t1", date: "2026-03-05", type: "outcome", amount: 25000, platform: "Gopay", category: "Transportasi", note: "gojek" };
const backupFile = (data: unknown, name = "backup.json") => new File([typeof data === "string" ? data : JSON.stringify(data)], name, { type: "application/json" });
const fileInput = () => screen.getByLabelText("Backup file") as HTMLInputElement;

describe("storage section", () => {
  it("explains local mode and counts stored records", async () => {
    seed("finance", [tx]);
    seed("task", [{ id: "k", title: "t", due: "", status: "todo", priority: "low", note: "" }]);
    await renderPage(<SettingsPage />);
    expect(screen.getByText("Local mode.")).toBeInTheDocument();
    expect(screen.getByText("2 records stored.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Sign out" })).toBeNull();
  });
  it("counts zero records when empty", async () => {
    await renderPage(<SettingsPage />);
    expect(screen.getByText("0 records stored.")).toBeInTheDocument();
  });
});

describe("CSV export", () => {
  it("disables collections with no rows and exports the others", async () => {
    seed("finance", [tx]);
    const { user } = await renderPage(<SettingsPage />);
    expect(screen.getByRole("button", { name: "book (0)" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "finance (1)" }));
    expect(download).toHaveBeenCalledOnce();
    const [name, content, type] = download.mock.calls[0];
    expect(name).toBe("myjour-finance.csv");
    expect(type).toBe("text/csv");
    const [header, row] = (content as string).split("\r\n");
    expect(header.split(",")).toEqual(expect.arrayContaining(["id", "date", "type", "amount", "category"]));
    expect(row).toContain("Transportasi");
  });
});

describe("backup", () => {
  it("downloads a dated JSON backup containing every collection", async () => {
    seed("finance", [tx]);
    const { user } = await renderPage(<SettingsPage />);
    await user.click(screen.getByRole("button", { name: "Download backup (JSON)" }));
    const [name, content, type] = download.mock.calls[0];
    expect(name).toMatch(/^myjour-backup-\d{8}\.json$/);
    expect(type).toBe("application/json");
    const parsed = JSON.parse(content);
    expect(parsed).toMatchObject({ app: "myjour", version: 1 });
    expect(Object.keys(parsed.data).sort()).toEqual(["book", "daily", "finance", "ibadah", "monthly", "task", "wishlist"]);
    expect(parsed.data.finance).toHaveLength(1);
  });

  it("'Restore from backup…' opens the hidden file picker", async () => {
    const click = vi.spyOn(HTMLInputElement.prototype, "click").mockImplementation(() => {});
    const { user } = await renderPage(<SettingsPage />);
    await user.click(screen.getByRole("button", { name: "Restore from backup…" }));
    expect(click).toHaveBeenCalled();
  });

  it("restores a valid backup and reports what was imported", async () => {
    const { user } = await renderPage(<SettingsPage />);
    await user.upload(fileInput(), backupFile({ app: "myjour", version: 1, data: { finance: [{ ...tx, createdAt: 1, updatedAt: 1 }] } }));
    expect(await screen.findByRole("status")).toHaveTextContent("Imported 1 records.");
    expect(stored("finance")).toHaveLength(1);
    expect(screen.getByText("1 records stored.")).toBeInTheDocument();
    expect(fileInput().value).toBe(""); // can pick the same file again
  });

  it("skips invalid rows, including inconsistent date formats, and says so", async () => {
    const { user } = await renderPage(<SettingsPage />);
    const good = { ...tx, createdAt: 1, updatedAt: 1 };
    await user.upload(
      fileInput(),
      backupFile({ app: "myjour", version: 1, data: { finance: [good, { ...good, id: "a", date: "5/3/26" }, { ...good, id: "b", date: "Pinjam" }] } }),
    );
    expect(await screen.findByRole("status")).toHaveTextContent("Imported 1 records, skipped 2 invalid ones.");
    expect(stored("finance")).toHaveLength(1);
  });

  it("rejects a JSON file that is not a MyJour backup", async () => {
    const { user } = await renderPage(<SettingsPage />);
    await user.upload(fileInput(), backupFile({ hello: "world" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("This is not a MyJour backup file");
  });

  it("rejects a file that is not JSON at all", async () => {
    const { user } = await renderPage(<SettingsPage />);
    await user.upload(fileInput(), backupFile("this is not json"));
    expect(await screen.findByRole("alert")).toHaveTextContent(/JSON/i);
    expect(stored("finance")).toHaveLength(0);
  });

  it("clears an earlier message when a new restore starts", async () => {
    const { user } = await renderPage(<SettingsPage />);
    await user.upload(fileInput(), backupFile({ nope: true }));
    await screen.findByRole("alert");
    await user.upload(fileInput(), backupFile({ app: "myjour", version: 1, data: {} }));
    expect(await screen.findByRole("status")).toHaveTextContent("Imported 0 records.");
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("danger zone", () => {
  it("erases local data only after confirmation", async () => {
    seed("finance", [tx]);
    const { user } = await renderPage(<SettingsPage />);
    const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
    await user.click(screen.getByRole("button", { name: "Erase all local data" }));
    expect(confirm).toHaveBeenCalledWith("Erase ALL local data? This cannot be undone.");
    expect(stored("finance")).toHaveLength(1);
    await user.click(screen.getByRole("button", { name: "Erase all local data" }));
    await waitFor(() => expect(stored("finance")).toHaveLength(0));
    expect(screen.getByText("0 records stored.")).toBeInTheDocument();
  });
});
