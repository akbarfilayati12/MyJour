import type { Repo } from "./repo";
import { COLLECTIONS, type CollectionName, type Entity } from "./schema";

const storageKey = (name: CollectionName) => `myjour:v1:${name}`;

function read<K extends CollectionName>(name: K): Record<string, Entity<K>> {
  try {
    const raw = localStorage.getItem(storageKey(name));
    return raw ? (JSON.parse(raw) as Record<string, Entity<K>>) : {};
  } catch {
    return {};
  }
}

function write<K extends CollectionName>(name: K, map: Record<string, Entity<K>>): void {
  localStorage.setItem(storageKey(name), JSON.stringify(map));
}

/** Browser-only storage (localStorage). Used when Firebase is not configured. */
export function createLocalRepo(): Repo {
  type Listener = (items: never[]) => void;
  const listeners = new Map<CollectionName, Set<Listener>>();

  const emit = (name: CollectionName) => {
    const items = Object.values(read(name)) as never[];
    listeners.get(name)?.forEach((cb) => cb(items));
  };

  // Keep several open tabs of the same browser in sync.
  const onStorage = (e: StorageEvent) => {
    const name = COLLECTIONS.find((c) => storageKey(c) === e.key);
    if (name) emit(name);
  };
  window.addEventListener("storage", onStorage);

  return {
    subscribe(name, onData, onError) {
      let set = listeners.get(name);
      if (!set) listeners.set(name, (set = new Set()));
      const cb = onData as unknown as Listener;
      set.add(cb);
      try {
        onData(Object.values(read(name)));
      } catch (e) {
        onError(e as Error);
      }
      return () => {
        set.delete(cb);
      };
    },
    async put(name, entity) {
      const map = read(name);
      map[entity.id] = entity;
      write(name, map);
      emit(name);
    },
    async putMany(name, entities) {
      const map = read(name);
      for (const e of entities) map[e.id] = e;
      write(name, map);
      emit(name);
    },
    async remove(name, id) {
      const map = read(name);
      delete map[id];
      write(name, map);
      emit(name);
    },
    async clearAll() {
      for (const c of COLLECTIONS) {
        localStorage.removeItem(storageKey(c));
        emit(c);
      }
    },
  };
}
