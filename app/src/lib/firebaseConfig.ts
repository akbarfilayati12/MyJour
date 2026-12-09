// Light-weight config (no Firebase SDK import) so local mode never loads the SDK.
export const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined,
  appId: import.meta.env.VITE_FIREBASE_APP_ID as string | undefined,
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId,
);

/** The single account allowed to sign in. Empty means "nobody" (fail closed). */
export const ALLOWED_EMAIL = ((import.meta.env.VITE_ALLOWED_EMAIL as string | undefined) ?? "").trim().toLowerCase();
