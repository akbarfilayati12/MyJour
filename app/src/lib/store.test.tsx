/** Integration tests for the data store in local mode (no Firebase configured in tests). */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider, useAuth } from "./auth";
import { emptySlots, type Draft } from "./schema";
import { DataProvider, useData } from "./store";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let store!: ReturnType<typeof useData>;
let root: Root | null = null;

function Probe() {
  store = useData();
  return null;
}

async function mount() {
  root = createRoot(document.createElement("div"));
  await act(async () => {
    root!.render(
      <AuthProvider>
        <DataProvider>
          <Probe />
        </DataProvider>
      </AuthProvider>,
    );
  });
}

const tx = (over: Partial<Draft<"finance">> = {}): Draft<"finance"> => ({
  date: "2026-12-09", type: "outcome", amount: 25000, platform: "Gopay", category: "Transportasi", note: "gojek", ...over,
});

beforeEach(() => localStorage.clear());
afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  vi.restoreAllMocks();
});

describe("empty store", () => {
  it("becomes ready with every collection empty", async () => {
    await mount();
    expect(store.ready).toBe(true);
    expect(store.error).toBeNull();
    expect(Object.values(store.data).every((rows) => rows.length === 0)).toBe(true);
  });
  it("exports an empty but valid backup", async () => {
    await mount();
    const b = store.exportBackup();
    expect(b).toMatchObject({ app: "myjour", version: 1 });
    expect(Object.values(b.data).every((rows) => Array.isArray(rows) && rows.length === 0)).toBe(true);
    expect(Number.isNaN(Date.parse(b.exportedAt))).toBe(false);
  });
});

describe("save / update / remove", () => {
  it("creates a record with a generated id and equal timestamps", async () => {
    await mount();
    let id = "";
    await act(async () => {
      id = await store.save("finance", null, tx());
    });
    expect(id).toMatch(/[0-9a-f-]{36}/);
    expect(store.data.finance).toHaveLength(1);
    expect(store.data.finance[0]).toMatchObject({ id, amount: 25000, category: "Transportasi" });
    expect(store.data.finance[0].createdAt).toBe(store.data.finance[0].updatedAt);
  });

  it("update keeps createdAt and refreshes updatedAt", async () => {
    await mount();
    const now = vi.spyOn(Date, "now");
    now.mockReturnValue(1_000);
    let id = "";
    await act(async () => {
      id = await store.save("finance", null, tx());
    });
    now.mockReturnValue(5_000);
    await act(async () => {
      await store.save("finance", id, tx({ amount: 30000 }));
    });
    expect(store.data.finance).toHaveLength(1);
    expect(store.data.finance[0]).toMatchObject({ amount: 30000, createdAt: 1_000, updatedAt: 5_000 });
  });

  it("uses the supplied id so a date or month can only hold one record", async () => {
    await mount();
    const draft: Draft<"daily"> = { date: "2026-12-09", plan: emptySlots(), planNote: "", real: emptySlots(), realNote: "first" };
    await act(async () => {
      await store.save("daily", "2026-12-09", draft);
      await store.save("daily", "2026-12-09", { ...draft, realNote: "second" });
    });
    expect(store.data.daily).toHaveLength(1);
    expect(store.data.daily[0].realNote).toBe("second");
  });

  it("rejects invalid drafts and stores nothing", async () => {
    await mount();
    await expect(store.save("finance", null, tx({ amount: 0 }))).rejects.toThrow();
    await expect(store.save("finance", null, tx({ date: "09/12/2026" }))).rejects.toThrow();
    expect(store.data.finance).toHaveLength(0);
  });

  it("trims text through the schema before storing", async () => {
    await mount();
    await act(async () => {
      await store.save("finance", null, tx({ platform: "  Dana  " }));
    });
    expect(store.data.finance[0].platform).toBe("Dana");
  });

  it("removes a record and tolerates removing a missing id", async () => {
    await mount();
    let id = "";
    await act(async () => {
      id = await store.save("finance", null, tx());
    });
    await act(async () => {
      await store.remove("finance", id);
      await store.remove("finance", "does-not-exist");
    });
    expect(store.data.finance).toHaveLength(0);
  });

  it("persists across a remount (same browser storage)", async () => {
    await mount();
    await act(async () => {
      await store.save("finance", null, tx());
    });
    await act(async () => root?.unmount());
    await mount();
    expect(store.data.finance).toHaveLength(1);
  });
});

describe("backup and restore", () => {
  it("round-trips: export, wipe, import restores identical records", async () => {
    await mount();
    await act(async () => {
      await store.save("finance", null, tx());
      await store.save("task", null, { title: "t", due: "2026-12-31", status: "todo", priority: "high", note: "" });
    });
    const backup = JSON.parse(JSON.stringify(store.exportBackup()));
    await act(async () => store.clearAll!());
    expect(store.data.finance).toHaveLength(0);
    let result = { imported: 0, skipped: 0 };
    await act(async () => {
      result = await store.importBackup(backup);
    });
    expect(result).toEqual({ imported: 2, skipped: 0 });
    expect(store.data.finance).toEqual(backup.data.finance);
    expect(store.data.task).toEqual(backup.data.task);
  });

  it("skips rows with inconsistent date formats or bad values and reports how many", async () => {
    await mount();
    const good = { id: "ok", createdAt: 1, updatedAt: 1, ...tx() };
    const backup = {
      app: "myjour",
      version: 1,
      exportedAt: new Date().toISOString(),
      data: {
        finance: [
          good,
          { ...good, id: "dmy", date: "9/12/26" },
          { ...good, id: "slashes", date: "09/12/2026" },
          { ...good, id: "text", date: "Pinjam" },
          { ...good, id: "neg", amount: -5 },
          { ...good, id: "", date: "2026-12-10" },
          "garbage",
          null,
        ],
        book: "not-an-array",
      },
    };
    let result = { imported: 0, skipped: 0 };
    await act(async () => {
      result = await store.importBackup(backup);
    });
    expect(result).toEqual({ imported: 1, skipped: 7 });
    expect(store.data.finance.map((r) => r.id)).toEqual(["ok"]);
    expect(store.data.book).toHaveLength(0);
  });

  it("merges into existing data and overwrites records with the same id", async () => {
    await mount();
    const rec = { id: "same", createdAt: 1, updatedAt: 1, ...tx() };
    await act(async () => {
      await store.importBackup({ app: "myjour", version: 1, data: { finance: [rec] } });
      await store.importBackup({ app: "myjour", version: 1, data: { finance: [{ ...rec, amount: 99 }, { ...rec, id: "other" }] } });
    });
    expect(store.data.finance).toHaveLength(2);
    expect(store.data.finance.find((r) => r.id === "same")!.amount).toBe(99);
  });

  it.each([[null], [undefined], ["text"], [42], [{}], [{ app: "other", data: {} }], [{ app: "myjour" }], [{ app: "myjour", data: "x" }]])(
    "rejects a file that is not a MyJour backup: %j",
    async (raw) => {
      await mount();
      await expect(store.importBackup(raw)).rejects.toThrow("not a MyJour backup");
    },
  );

  it("imports an empty backup without error", async () => {
    await mount();
    await expect(store.importBackup({ app: "myjour", version: 1, data: {} })).resolves.toEqual({ imported: 0, skipped: 0 });
  });
});

describe("providers", () => {
  it("local mode is signed in at once, without Firebase", async () => {
    let auth!: ReturnType<typeof useAuth>;
    function A() {
      auth = useAuth();
      return null;
    }
    root = createRoot(document.createElement("div"));
    await act(async () => root!.render(<AuthProvider><A /></AuthProvider>));
    expect(auth).toMatchObject({ mode: "local", status: "signed-in", email: null, error: null });
    await act(async () => auth.signOut()); // no-op in local mode
    await act(async () => auth.signIn());
    expect(auth.status).toBe("signed-in");
  });

  it("hooks fail loudly when used outside their provider", async () => {
    const errors: string[] = [];
    function Bad() {
      try { useData(); } catch (e) { errors.push((e as Error).message); }
      try { useAuth(); } catch (e) { errors.push((e as Error).message); }
      return null;
    }
    root = createRoot(document.createElement("div"));
    await act(async () => root!.render(<Bad />));
    expect(errors).toEqual(["useData must be used inside DataProvider", "useAuth must be used inside AuthProvider"]);
  });
});
