import { initializeApp } from "firebase/app";
import {
  GoogleAuthProvider,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut as fbSignOut,
  type User,
} from "firebase/auth";
import {
  collection,
  deleteDoc,
  doc,
  initializeFirestore,
  onSnapshot,
  persistentLocalCache,
  persistentMultipleTabManager,
  setDoc,
  writeBatch,
} from "firebase/firestore";
import { ALLOWED_EMAIL, firebaseConfig } from "./firebaseConfig";
import type { Repo } from "./repo";
import type { CollectionName, Entity } from "./schema";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
// Offline cache: reads come from disk first, so the free read quota is barely touched.
const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});

export function watchUser(cb: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, cb);
}

export async function signInWithGoogle(): Promise<void> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account", ...(ALLOWED_EMAIL ? { login_hint: ALLOWED_EMAIL } : {}) });
  try {
    await signInWithPopup(auth, provider);
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (code === "auth/popup-blocked" || code === "auth/operation-not-supported-in-this-environment") {
      await signInWithRedirect(auth, provider);
      return;
    }
    if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") return;
    throw e;
  }
}

export const signOutFirebase = (): Promise<void> => fbSignOut(auth);

export function createFirebaseRepo(): Repo {
  return {
    subscribe(name, onData, onError) {
      return onSnapshot(
        collection(db, name),
        (snap) => onData(snap.docs.map((d) => d.data() as Entity<typeof name>)),
        (err) => onError(err),
      );
    },
    async put(name, entity) {
      await setDoc(doc(db, name, entity.id), entity);
    },
    async putMany(name, entities) {
      // Firestore batches are limited to 500 writes.
      for (let i = 0; i < entities.length; i += 400) {
        const batch = writeBatch(db);
        for (const e of entities.slice(i, i + 400)) batch.set(doc(db, name, e.id), e);
        await batch.commit();
      }
    },
    async remove(name: CollectionName, id: string) {
      await deleteDoc(doc(db, name, id));
    },
  };
}
