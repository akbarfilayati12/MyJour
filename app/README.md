# MyJour

A personal journal web app for one user: **Dashboard** (built from every tab), **Daily**, **Ibadah**, **Monthly**, **Finance**, **Books**, **Wishlist** and **Tasks**. Every list has search, sort and filters. Works on phone and desktop, installs as an app (PWA) and works offline.

Stack: Vite + React + TypeScript + Tailwind, Recharts, Zod. Storage: browser (local mode) or Firebase (Firestore + Google sign-in) for sync. Everything fits in the free tiers.

Keeping it running (backups, updates, releases, troubleshooting): see [MAINTENANCE.md](MAINTENANCE.md).

## Run locally

```bash
cd app
npm install
npm run dev        # http://localhost:5173
npm test           # unit tests
npm run build      # production build in dist/
```

With no Firebase config the app runs in **local mode**: no login, data stays in this browser only.

## Turn on sync + login (Firebase, free Spark plan)

1. Go to <https://console.firebase.google.com>, create a project (no billing needed; you can skip Google Analytics).
2. **Build → Authentication → Get started → Sign-in method → Google → Enable.**
3. **Build → Firestore Database → Create database** (production mode, any region close to you).
4. **Project settings → Your apps → Web (`</>`)** → register an app and copy the config values.
5. Copy `.env.example` to `.env.local` and fill it in:

   ```
   VITE_FIREBASE_API_KEY=...
   VITE_FIREBASE_AUTH_DOMAIN=<project-id>.firebaseapp.com
   VITE_FIREBASE_PROJECT_ID=<project-id>
   VITE_FIREBASE_APP_ID=...
   VITE_ALLOWED_EMAIL=you@gmail.com
   ```

6. Put the same email in `firestore.rules` (the `request.auth.token.email == "..."` line), then publish the rules.
   **The rules are the real lock**: the `VITE_ALLOWED_EMAIL` check only controls the UI. Without the rules, anyone with the web config could read the database.
7. In **Authentication → Settings → Authorized domains**, add the domain where you host the app (Firebase Hosting domains are added automatically).

## Deploy (free)

### GitHub Pages (what this repo uses)

`.github/workflows/deploy.yml` publishes the app on every push to `master`: it runs the tests, then `npm run build`, then publishes `app/dist`. If a test fails, nothing is published and the live site stays as it was.

One-time setup:

1. Repository **Settings → Pages → Source: GitHub Actions**.
2. Push to `master`, or run the workflow from the **Actions** tab. The site appears at `https://<user>.github.io/<repo>/`.

Good to know:

- Pages on a free GitHub account needs a **public** repository. Making the repo private takes the site down.
- Without Firebase settings the site runs in local mode (data stays in each visitor's browser). To turn on login and sync, finish the Firebase steps above, then add these as repository **Variables** (Settings → Secrets and variables → Actions → **Variables**; the web config is not a secret): `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID` and `VITE_ALLOWED_EMAIL`. Then run the workflow again. `VITE_ALLOWED_EMAIL` is required: if it is empty, nobody can sign in. Add `<user>.github.io` to the Firebase Authorized domains (step 7).
- The workflow does not publish `firestore.rules`. Paste them in the Firebase console (Firestore → Rules → Publish) or run `firebase deploy --only firestore:rules`.
- After a deploy, the first visit may still show the previous version until the service worker updates. Reload once.

### Firebase Hosting (alternative)

```bash
npm install -g firebase-tools
firebase login
firebase use --add            # pick your project
npm run build
firebase deploy --only hosting,firestore:rules
```

Any other static host (for example Cloudflare Pages) works too: the build uses relative paths and hash routing, so sub-paths are fine. Remember to authorise that domain in step 7.

## Backups

**Settings → Download backup** exports everything as JSON; **Restore** merges it back. CSV export per tab is also there. Download a backup every so often; it is the only copy outside the cloud.

## Privacy

- Do not commit personal data: `data/`, `*.xlsx`, `*.csv`, `.env*` are in `.gitignore`.
- `firestore.rules` and `.env.example` contain the owner's email address (the rules need it to lock the database). It is not a credential, but anyone can read it if the repo is public. If that matters, replace it with a placeholder in the repo and publish the real rules from the console, or make the repo private (which disables GitHub Pages on a free account).

## Free-tier notes

Firebase Spark limits (check the current numbers on the Firebase pricing page): 1 GiB Firestore storage, 50k reads and 20k writes per day, 10 GB hosting. The app keeps an offline cache and listens for changes, so normal single-user use stays far below these.
