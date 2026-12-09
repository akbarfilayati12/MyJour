import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createLocalRepo } from "./localRepo";
import type { Entity } from "./schema";

const task = (id: string, title = id): Entity<"task"> => ({ id, title, due: "", status: "todo", priority: "low", note: "", createdAt: 1, updatedAt: 1 });
const KEY = "myjour:v1:task";

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe("localRepo", () => {
  it("starts empty and tells a new subscriber straight away", () => {
    const repo = createLocalRepo();
    const onData = vi.fn();
    repo.subscribe("task", onData, vi.fn());
    expect(onData).toHaveBeenCalledWith([]);
  });

  it("stores under a versioned key, one JSON map per collection", async () => {
    const repo = createLocalRepo();
    await repo.put("task", task("a"));
    expect(Object.keys(JSON.parse(localStorage.getItem(KEY)!))).toEqual(["a"]);
    expect(localStorage.getItem("myjour:v1:finance")).toBeNull();
  });

  it("put replaces a record with the same id and notifies subscribers", async () => {
    const repo = createLocalRepo();
    const onData = vi.fn();
    repo.subscribe("task", onData, vi.fn());
    await repo.put("task", task("a", "first"));
    await repo.put("task", task("a", "second"));
    expect(onData).toHaveBeenLastCalledWith([expect.objectContaining({ id: "a", title: "second" })]);
    expect(onData.mock.lastCall![0]).toHaveLength(1);
  });

  it("putMany and remove", async () => {
    const repo = createLocalRepo();
    await repo.putMany("task", [task("a"), task("b"), task("c")]);
    await repo.remove("task", "b");
    expect(Object.keys(JSON.parse(localStorage.getItem(KEY)!)).sort()).toEqual(["a", "c"]);
    await repo.remove("task", "missing"); // harmless
  });

  it("subscribers of other collections are not notified", async () => {
    const repo = createLocalRepo();
    const other = vi.fn();
    repo.subscribe("book", other, vi.fn());
    other.mockClear();
    await repo.put("task", task("a"));
    expect(other).not.toHaveBeenCalled();
  });

  it("stops notifying after unsubscribe", async () => {
    const repo = createLocalRepo();
    const onData = vi.fn();
    const stop = repo.subscribe("task", onData, vi.fn());
    stop();
    onData.mockClear();
    await repo.put("task", task("a"));
    expect(onData).not.toHaveBeenCalled();
  });

  it("supports several subscribers on one collection", async () => {
    const repo = createLocalRepo();
    const a = vi.fn();
    const b = vi.fn();
    repo.subscribe("task", a, vi.fn());
    repo.subscribe("task", b, vi.fn());
    await repo.put("task", task("x"));
    expect(a).toHaveBeenLastCalledWith([expect.objectContaining({ id: "x" })]);
    expect(b).toHaveBeenLastCalledWith([expect.objectContaining({ id: "x" })]);
  });

  it("treats corrupt stored JSON as empty instead of crashing", () => {
    localStorage.setItem(KEY, "{not json");
    const onData = vi.fn();
    createLocalRepo().subscribe("task", onData, vi.fn());
    expect(onData).toHaveBeenCalledWith([]);
  });

  it("reports an error if the subscriber's own callback throws on the first delivery", () => {
    const onError = vi.fn();
    const stop = createLocalRepo().subscribe("task", () => {
      throw new Error("render failed");
    }, onError);
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ message: "render failed" }));
    stop(); // otherwise later tests' storage events would call this throwing callback again
  });

  it("follows changes made in another browser tab (storage event)", async () => {
    const repo = createLocalRepo();
    const onData = vi.fn();
    repo.subscribe("task", onData, vi.fn());
    onData.mockClear();
    localStorage.setItem(KEY, JSON.stringify({ z: task("z") }));
    window.dispatchEvent(new StorageEvent("storage", { key: KEY }));
    expect(onData).toHaveBeenCalledWith([expect.objectContaining({ id: "z" })]);
  });

  it("ignores storage events for keys that are not ours", () => {
    const repo = createLocalRepo();
    const onData = vi.fn();
    repo.subscribe("task", onData, vi.fn());
    onData.mockClear();
    window.dispatchEvent(new StorageEvent("storage", { key: "something-else" }));
    window.dispatchEvent(new StorageEvent("storage", { key: null }));
    expect(onData).not.toHaveBeenCalled();
  });

  it("clearAll wipes every collection and notifies", async () => {
    const repo = createLocalRepo();
    await repo.put("task", task("a"));
    localStorage.setItem("myjour:v1:book", "{}");
    const onData = vi.fn();
    repo.subscribe("task", onData, vi.fn());
    onData.mockClear();
    await repo.clearAll!();
    expect(localStorage.getItem(KEY)).toBeNull();
    expect(localStorage.getItem("myjour:v1:book")).toBeNull();
    expect(onData).toHaveBeenCalledWith([]);
  });

  it("does not touch unrelated localStorage keys", async () => {
    localStorage.setItem("other-app", "keep me");
    const repo = createLocalRepo();
    await repo.put("task", task("a"));
    await repo.clearAll!();
    expect(localStorage.getItem("other-app")).toBe("keep me");
  });

  it("surfaces a full or blocked storage as a rejected write", async () => {
    const repo = createLocalRepo();
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("quota", "QuotaExceededError");
    });
    await expect(repo.put("task", task("a"))).rejects.toThrow();
  });
});
