import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useAuth } from "./auth";
import { createLocalRepo } from "./localRepo";
import type { Repo } from "./repo";
import {
  COLLECTIONS,
  fullSchemas,
  inputSchemas,
  type CollectionName,
  type Draft,
  type Entity,
} from "./schema";

export type DataShape = { [K in CollectionName]: Entity<K>[] };
const emptyData = (): DataShape => ({ daily: [], ibadah: [], monthly: [], finance: [], book: [], wishlist: [], task: [] });

export interface Backup {
  app: "myjour";
  version: 1;
  exportedAt: string;
  data: Partial<Record<CollectionName, unknown[]>>;
}
export interface ImportResult {
  imported: number;
  skipped: number;
}

interface DataValue {
  data: DataShape;
  ready: boolean;
  error: string | null;
  save: <K extends CollectionName>(name: K, id: string | null, draft: Draft<K>) => Promise<string>;
  remove: (name: CollectionName, id: string) => Promise<void>;
  exportBackup: () => Backup;
  importBackup: (raw: unknown) => Promise<ImportResult>;
  clearAll: (() => Promise<void>) | null;
}

const Ctx = createContext<DataValue | null>(null);

export function DataProvider({ children }: { children: ReactNode }) {
  const auth = useAuth();
  const [repo, setRepo] = useState<Repo | null>(null);
  const [data, setData] = useState<DataShape>(emptyData);
  const [loaded, setLoaded] = useState<Set<CollectionName>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const dataRef = useRef(data);
  dataRef.current = data;

  // Create the repository once the user is allowed in.
  useEffect(() => {
    if (auth.status !== "signed-in") {
      setRepo(null);
      setData(emptyData());
      setLoaded(new Set());
      return;
    }
    let cancelled = false;
    if (auth.mode === "local") {
      setRepo(createLocalRepo());
    } else {
      import("./firebaseClient").then((c) => {
        if (!cancelled) setRepo(c.createFirebaseRepo());
      });
    }
    return () => {
      cancelled = true;
    };
  }, [auth.status, auth.mode]);

  // Live subscriptions for every collection.
  useEffect(() => {
    if (!repo) return;
    const unsubs = COLLECTIONS.map((name) =>
      repo.subscribe(
        name,
        (items) => {
          setData((prev) => ({ ...prev, [name]: items }));
          setLoaded((prev) => (prev.has(name) ? prev : new Set(prev).add(name)));
        },
        (e) => setError(e.message),
      ),
    );
    return () => unsubs.forEach((u) => u());
  }, [repo]);

  const save = useCallback<DataValue["save"]>(
    async (name, id, draft) => {
      if (!repo) throw new Error("Storage is not ready yet");
      const parsed = inputSchemas[name].parse(draft) as Draft<typeof name>;
      const existing = id ? (dataRef.current[name] as Entity<typeof name>[]).find((x) => x.id === id) : undefined;
      const now = Date.now();
      const finalId = id ?? crypto.randomUUID();
      const entity = fullSchemas[name].parse({
        ...parsed,
        id: finalId,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      }) as Entity<typeof name>;
      await repo.put(name, entity);
      return finalId;
    },
    [repo],
  );

  const remove = useCallback<DataValue["remove"]>(
    async (name, id) => {
      if (!repo) throw new Error("Storage is not ready yet");
      await repo.remove(name, id);
    },
    [repo],
  );

  const exportBackup = useCallback((): Backup => {
    const out: Backup["data"] = {};
    for (const c of COLLECTIONS) out[c] = dataRef.current[c];
    return { app: "myjour", version: 1, exportedAt: new Date().toISOString(), data: out };
  }, []);

  const importBackup = useCallback<DataValue["importBackup"]>(
    async (raw) => {
      if (!repo) throw new Error("Storage is not ready yet");
      const b = raw as Partial<Backup> | null;
      if (!b || b.app !== "myjour" || !b.data || typeof b.data !== "object") {
        throw new Error("This is not a MyJour backup file");
      }
      let imported = 0;
      let skipped = 0;
      for (const name of COLLECTIONS) {
        const rows = b.data[name];
        if (!Array.isArray(rows)) continue;
        const valid: Entity<typeof name>[] = [];
        for (const row of rows) {
          const r = fullSchemas[name].safeParse(row);
          if (r.success) valid.push(r.data as Entity<typeof name>);
          else skipped++;
        }
        if (valid.length) await repo.putMany(name, valid);
        imported += valid.length;
      }
      return { imported, skipped };
    },
    [repo],
  );

  const ready = repo !== null && loaded.size === COLLECTIONS.length;
  const value = useMemo<DataValue>(
    () => ({
      data,
      ready,
      error,
      save,
      remove,
      exportBackup,
      importBackup,
      clearAll: repo?.clearAll ? () => repo.clearAll!() : null,
    }),
    [data, ready, error, save, remove, exportBackup, importBackup, repo],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useData(): DataValue {
  const v = useContext(Ctx);
  if (!v) throw new Error("useData must be used inside DataProvider");
  return v;
}

export function useCollection<K extends CollectionName>(name: K): Entity<K>[] {
  return useData().data[name] as Entity<K>[];
}
