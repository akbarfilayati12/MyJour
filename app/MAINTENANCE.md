# MyJour: maintenance guide

How to keep the app healthy, ship changes safely, and fix the usual problems.
Setup and first deploy are in [README.md](README.md).

## At a glance

| Thing | Where |
|---|---|
| Live site | https://akbarfilayati12.github.io/MyJour/ |
| Repository | github.com/akbarfilayati12/MyJour (public; GitHub Pages needs that on a free account) |
| Deploy | `.github/workflows/deploy.yml`: on every push to `master` runs tests, builds, publishes `app/dist` |
| Backend | Firebase project `myjour-8f7a5` (Spark, free): Google sign-in + Firestore |
| Database lock | `app/firestore.rules` (the only real protection; the UI check is cosmetic) |
| Config at build time | GitHub repository **Variables** `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`, `VITE_ALLOWED_EMAIL` |
| Theme tokens | `src/index.css` (`@theme`) |
| Data rules | `src/lib/schema.ts` (Zod), pure maths in `src/lib/aggregate.ts` |

## Routine checklist

**Monthly (5 minutes)**
- **Settings → Download backup (JSON)** and keep the file somewhere other than the browser. It is the only copy outside Firestore.
- Open the site once and check the Dashboard loads and sync works (add and delete a throwaway row).
- Firebase console → Usage: confirm Firestore reads/writes are far below the Spark daily limits (single-user use normally is).

**Every few months**
- `npm outdated` and `npm audit` in `app/`. Update, then run the full check below.
- Check the GitHub Actions run list for failures or deprecation warnings. The workflow pins major versions (`actions/checkout@v4`, `setup-node@v4`, `upload-pages-artifact@v3`, `deploy-pages@v4`, Node 22). Bump them when GitHub announces a retirement.
- The workflow is push-triggered, so quiet periods do not disable it. To confirm it still works, run it manually from **Actions → Run workflow**.

## Shipping a change

Run from `app/`:

```bash
npx tsc --noEmit        # types
npm test                # unit + UI tests
npm run build           # production build (also runs tsc)
npm run test:coverage   # optional: coverage report in coverage/
```

Then commit and push to `master`. CI repeats the tests and the build; a failure stops the deploy and the live site keeps the previous version.

Before pushing something CI might see differently, mimic it from a clean clone (no `.env`, no Excel fixture):

```bash
git clone <repo> /tmp/ci-check && cd /tmp/ci-check/app
npm ci && npx vitest run && npm run build
```

**Rolling back:** `git revert <bad-commit>` and push. That redeploys the previous behaviour. Prefer this over re-running an old workflow run, which I have not verified to roll the site back.

**After a deploy:** the first visit may show the previous version until the service worker updates. Reload once. To force it: DevTools → Application → Service Workers → Unregister, then reload.

## Changing data or features

- **Adding a tab / collection:** besides the code, add its name to the `collection in [...]` list in `firestore.rules` and **publish the rules** (Firebase console → Firestore → Rules). Without that, Firestore denies every write to the new collection.
- **Adding a field:** make it optional or give it a default in `src/lib/schema.ts` so existing rows stay valid. Avoid renaming or removing fields; old rows in Firestore and in backups still have the old shape. If you must, write a migration and test it against a real backup.
- **Download a backup before deploying any schema change.**
- Local mode and Firebase mode keep **separate** data (browser `localStorage` keys `myjour:v1:<collection>` versus Firestore). Switching mode does not move data; use backup then restore.
- Dashboard numbers come from `src/lib/aggregate.ts`. Change them only with a test next to the change (`aggregate.test.ts`, `aggregate.edge.test.ts`).
- Dates are strict ISO `yyyy-mm-dd`. Anything else is shown as-is rather than rolled over to a wrong date.

## Tests worth knowing about

- 20+ test files cover logic, components and pages. Coverage was about 99% when last measured.
- `src/lib/excel-reconciliation.test.ts` compares computed totals with the original Excel. It needs a local, git-ignored fixture and **skips itself** when the fixture is missing (it always skips in CI). To regenerate it (Windows, from the repo root):

  ```bash
  py -I app\scripts\export_excel_fixture.py "data\MyTask-Istiqomah!.xlsx" "data\excel-fixture.json"
  ```

  The exporter only reads the workbook; never edit the original `.xlsx`.
- A few assertions check colour class names on purpose (`ui.test.tsx`, `DashboardPage.test.tsx`). If you rename a theme token, update those.
- Firebase is tested against a fake SDK only. Real sign-in, `firestore.rules` and cross-device sync need a manual check after any change to `src/lib/firebase*.ts`, `auth.tsx`, `store.tsx` or the rules.

## Look and feel

- Colours, radii and fonts live in `src/index.css`. Use the semantic utilities (`bg-surface`, `text-muted`, `bg-accent`, `border-line` …), not raw palette classes.
- Chart colours are literal hex values in the `C` constant in `src/features/DashboardPage.tsx` (Recharts cannot read CSS variables). Keep them in step with the tokens.
- Icons: `src/components/icons.tsx` (inline SVG, no dependency).
- PWA icons: `public/icon.svg` plus `icon-192.png` and `icon-512.png`. The PNGs are full-bleed squares so they work as maskable icons; keep the glyph inside the central safe zone. There is no generator script: render the SVG design (without rounded corners) at 192 and 512 px and replace the files. Theme colour is set in `index.html` and `vite.config.ts`.
- After a visual change, look at it at about 390 px and 1440 px wide, in every state that applies (empty, error, long text).

## Security and privacy

- The only allowed account is the owner's Gmail with a verified address. To **change it**, update all three: the `VITE_ALLOWED_EMAIL` repository variable, the `request.auth.token.email == "…"` line in `firestore.rules` (then publish the rules), and `.env.example`. Re-run the workflow.
- The Firebase web config is public by design; the rules are what protect the data. After editing the rules, check that an unauthenticated request is still refused (a read to the Firestore REST endpoint should return `403 PERMISSION_DENIED`).
- The repo is public. Never commit personal data: `data/`, `*.xlsx`, `*.csv`, `.env*` are git-ignored. Keep it that way, and check `git status` before `git add .`.
- The owner's email is visible in `firestore.rules` and `.env.example`. See the Privacy section of the README for the options.
- History was rewritten once to remove a third-party image. Old commits may stay reachable by hash until GitHub garbage-collects them.

## Troubleshooting

| Symptom | Likely cause and fix |
|---|---|
| Deploy job fails with "Get Pages site failed" or "Not Found" | Pages is not enabled. Settings → Pages → Source: **GitHub Actions**, then re-run. |
| Build job fails | A test or type error. Open the run log; reproduce with `npx vitest run` and `npm run build`. |
| Live site looks old | Service worker serving the previous build. Reload; if needed unregister it (see above). |
| Site opens in local mode (no login) although Firebase is set up | One of `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID` is missing or empty in the repository **Variables** (they must be Variables, not Secrets). Fix and re-run the workflow. |
| "… is not allowed to use this app" | The signed-in account differs from `VITE_ALLOWED_EMAIL`, or the variable is empty (empty means nobody). |
| "Could not sync data: Missing or insufficient permissions" | Rules not published, or the email in the rules differs from the account. Publish `firestore.rules` and check the address. |
| `auth/unauthorized-domain` on sign-in | Add the site domain (`akbarfilayati12.github.io`, no path) in Firebase → Authentication → Settings → Authorized domains. |
| `auth/operation-not-allowed` | Enable the Google provider: Authentication → Sign-in method. |
| Data is gone after enabling Firebase | It is still in that browser's local mode storage; Firebase starts empty. Restore a backup via Settings. |
| A new tab saves nothing in Firebase mode | The collection is missing from `firestore.rules` (see "Adding a tab"). |
| Passes locally, fails in CI | Run the clean-clone check above. Common causes: a file that is git-ignored, or a test relying on the local Excel fixture. |

## Limits

Free tiers are generous for one person, but check the current numbers before relying on them: Firebase Spark (Firestore storage and daily reads/writes, Authentication) and GitHub (Pages size and bandwidth, Actions minutes). The app keeps an offline cache and listens for changes, so normal use stays well below the Firestore limits.
