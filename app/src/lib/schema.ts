import { z } from "zod";

export const COLLECTIONS = ["daily", "ibadah", "monthly", "finance", "book", "wishlist", "task"] as const;
export type CollectionName = (typeof COLLECTIONS)[number];

export const TIME_SLOTS = ["06.00-09.00", "09.00-12.00", "12.00-15.00", "15.00-18.00", "18.00-21.00"] as const;
export const PILLARS = ["Productive", "Unproductive", "Rest", "Health", "Study"] as const;

export const PRAYERS = ["Shubuh", "Dzuhur", "Ashar", "Magrib", "Isya"] as const;
export const HABITS_CORE = [...PRAYERS, "Baca Al-Qur'an"] as const;
export const HABITS_EXTRA = ["Dhuha", "Tarawih", "Tahajud", "Puasa Sunnah"] as const;
export const HABITS: readonly string[] = [...HABITS_CORE, ...HABITS_EXTRA];

export const FINANCE_TYPES = ["income", "outcome", "saving"] as const;
export const BOOK_SOURCES = ["Buy", "Borrow", "Free"] as const;
export const BOOK_STATUS = ["Reading", "Finished"] as const;
export const TASK_STATUS = ["todo", "doing", "done"] as const;
export const TASK_PRIORITY = ["low", "medium", "high"] as const;

// ---------- primitives ----------
function isRealDate(s: string): boolean {
  const [y, m, d] = s.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}
const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a valid date")
  .refine(isRealDate, "Pick a valid date");
const optDate = z.union([isoDate, z.literal("")]);
const monthKey = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Pick a valid month");
const text = z.string().trim();
const reqText = (msg: string) => z.string().trim().min(1, msg);
const optMoney = z.number().nonnegative("Cannot be negative").nullable();

const slot = z.object({
  pillar: z.union([z.enum(PILLARS), z.literal("")]),
  activity: z.string(),
});
const slots = z.array(slot).length(TIME_SLOTS.length);

// ---------- input schemas (what a form produces) ----------
export const inputSchemas = {
  daily: z.object({
    date: isoDate,
    plan: slots,
    planNote: z.string(),
    real: slots,
    realNote: z.string(),
  }),
  ibadah: z.object({
    date: isoDate,
    habit: reqText("Required"),
    done: z.boolean(),
  }),
  monthly: z.object({
    month: monthKey,
    targets: z.array(z.object({ text: z.string(), done: z.boolean() })),
    summary: z.string(),
  }),
  finance: z.object({
    date: isoDate,
    type: z.enum(FINANCE_TYPES),
    amount: z.number({ error: "Enter an amount" }).positive("Must be greater than 0"),
    platform: text,
    category: reqText("Enter a category"),
    note: text,
  }),
  book: z.object({
    title: reqText("Enter the title"),
    author: text,
    source: z.enum(BOOK_SOURCES),
    pages: z.number().int("Whole pages only").positive("Must be greater than 0").nullable(),
    status: z.enum(BOOK_STATUS),
    rating: z.number().int().min(0).max(5),
    genre: text,
    startDate: optDate,
    endDate: optDate,
    essence: z.string(),
  }),
  wishlist: z.object({
    item: reqText("Enter the item"),
    category: text,
    date: isoDate,
    price: optMoney,
    bought: z.boolean(),
    realDate: optDate,
    realPrice: optMoney,
    note: z.string(),
  }),
  task: z.object({
    title: reqText("Enter the task"),
    due: optDate,
    status: z.enum(TASK_STATUS),
    priority: z.enum(TASK_PRIORITY),
    note: z.string(),
  }),
} as const;

// ---------- stored records = input + bookkeeping ----------
const meta = { id: z.string().min(1), createdAt: z.number(), updatedAt: z.number() };
export const fullSchemas = {
  daily: inputSchemas.daily.extend(meta),
  ibadah: inputSchemas.ibadah.extend(meta),
  monthly: inputSchemas.monthly.extend(meta),
  finance: inputSchemas.finance.extend(meta),
  book: inputSchemas.book.extend(meta),
  wishlist: inputSchemas.wishlist.extend(meta),
  task: inputSchemas.task.extend(meta),
} as const;

export type Draft<K extends CollectionName> = z.infer<(typeof inputSchemas)[K]>;
export type Entity<K extends CollectionName> = z.infer<(typeof fullSchemas)[K]>;
export type Slot = z.infer<typeof slot>;

export const emptySlots = (): Slot[] => TIME_SLOTS.map(() => ({ pillar: "", activity: "" }));

/** Cross-field rules that a per-field schema cannot express. Returns an error map keyed by field. */
export function crossFieldErrors<K extends CollectionName>(name: K, d: Draft<K>): Record<string, string> {
  const errors: Record<string, string> = {};
  if (name === "book") {
    const b = d as Draft<"book">;
    if (b.startDate && b.endDate && b.endDate < b.startDate) errors.endDate = "End date is before the start date";
  }
  if (name === "wishlist") {
    const w = d as Draft<"wishlist">;
    if (w.realDate && w.realDate < w.date) errors.realDate = "Purchase date is before the wishlist date";
  }
  return errors;
}

export function backupFileName(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `myjour-backup-${now.getFullYear()}${p(now.getMonth() + 1)}${p(now.getDate())}.json`;
}
