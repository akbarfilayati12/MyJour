import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { csvCell, download, toCSV } from "./csv";

describe("csvCell", () => {
  it.each([
    [null, ""],
    [undefined, ""],
    ["plain", "plain"],
    [0, "0"],
    [-5, "-5"],
    [true, "true"],
    ["a,b", '"a,b"'],
    ['say "hi"', '"say ""hi"""'],
    ["line1\nline2", '"line1\nline2"'],
    ["=SUM(A1)", "'=SUM(A1)"],
    ["+1+1", "'+1+1"],
    ["-cmd", "'-cmd"],
    ["@user", "'@user"],
    ["\tTabbed", "'\tTabbed"],
    [{ a: 1 }, '"{""a"":1}"'],
    [[1, 2], '"[1,2]"'],
  ])("escapes %j", (value, expected) => expect(csvCell(value)).toBe(expected));
});

describe("toCSV", () => {
  it("returns an empty string for no rows", () => expect(toCSV([])).toBe(""));
  it("writes a header and CRLF-separated rows", () => {
    expect(toCSV([{ a: 1, b: "x" }, { a: 2, b: "y" }])).toBe("a,b\r\n1,x\r\n2,y");
  });
  it("unions the keys of ragged rows and leaves gaps blank", () => {
    expect(toCSV([{ a: 1 }, { b: 2 }])).toBe("a,b\r\n1,\r\n,2");
  });
  it("keeps Unicode intact", () => expect(toCSV([{ t: "★★★ Pulang" }])).toBe("t\r\n★★★ Pulang"));
});

describe("download", () => {
  let blobs: Blob[];
  beforeEach(() => {
    blobs = [];
    vi.useFakeTimers();
    URL.createObjectURL = vi.fn((b: Blob) => {
      blobs.push(b);
      return "blob:test";
    });
    URL.revokeObjectURL = vi.fn();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("clicks a temporary link with the file name, then cleans up", async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    download("report.csv", "a,b", "text/csv");
    expect(click).toHaveBeenCalledOnce();
    expect(document.querySelector("a[download]")).toBeNull();
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:test");
  });

  it("adds a UTF-8 BOM to CSV (so Excel reads it correctly) but not to JSON", async () => {
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    download("a.csv", "x", "text/csv");
    download("a.json", "{}", "application/json");
    // Blob.text() strips a leading BOM by spec, so inspect the raw bytes instead.
    const bytes = async (b: Blob) => [...new Uint8Array(await b.arrayBuffer())];
    expect((await bytes(blobs[0])).slice(0, 3)).toEqual([0xef, 0xbb, 0xbf]);
    expect(await bytes(blobs[1])).toEqual([0x7b, 0x7d]); // "{}" with no BOM
    expect(blobs[0].type).toContain("text/csv");
  });
});
