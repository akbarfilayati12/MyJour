import type { CollectionName, Entity } from "./schema";

/** Storage backend contract. Implemented by the local (browser) and Firebase repositories. */
export interface Repo {
  subscribe<K extends CollectionName>(
    name: K,
    onData: (items: Entity<K>[]) => void,
    onError: (e: Error) => void,
  ): () => void;
  put<K extends CollectionName>(name: K, entity: Entity<K>): Promise<void>;
  putMany<K extends CollectionName>(name: K, entities: Entity<K>[]): Promise<void>;
  remove(name: CollectionName, id: string): Promise<void>;
  /** Local mode only: wipe everything. */
  clearAll?(): Promise<void>;
}
