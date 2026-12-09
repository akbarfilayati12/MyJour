import { useRef, useState } from "react";
import { PageHeader } from "../components/ui";
import { useAuth } from "../lib/auth";
import { download, toCSV } from "../lib/csv";
import { COLLECTIONS, backupFileName } from "../lib/schema";
import { useData } from "../lib/store";

export function SettingsPage() {
  const auth = useAuth();
  const { data, exportBackup, importBackup, clearAll } = useData();
  const fileRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const total = COLLECTIONS.reduce((n, c) => n + data[c].length, 0);

  const onImport = async (file: File) => {
    setMessage(null);
    try {
      const raw = JSON.parse(await file.text());
      const r = await importBackup(raw);
      setMessage({ kind: "ok", text: `Imported ${r.imported} records${r.skipped ? `, skipped ${r.skipped} invalid ones` : ""}.` });
    } catch (e) {
      setMessage({ kind: "error", text: (e as Error).message });
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  return (
    <>
      <PageHeader title="Settings" subtitle="Backup, restore and account" />
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card space-y-2 p-4">
          <h2 className="font-semibold">Storage</h2>
          {auth.mode === "local" ? (
            <p className="text-sm text-fg-soft">
              <b>Local mode.</b> Your data is stored only in this browser on this device, and is not shared between your phone and laptop. To sync across devices, configure Firebase (see README) and redeploy.
            </p>
          ) : (
            <p className="text-sm text-fg-soft">
              <b>Synced with Firebase.</b> Signed in as <span className="font-medium">{auth.email}</span>. Data is cached on this device and works offline.
            </p>
          )}
          <p className="text-sm text-muted">{total} records stored.</p>
          {auth.mode === "firebase" && (
            <button type="button" className="btn btn-ghost" onClick={() => auth.signOut()}>
              Sign out
            </button>
          )}
        </section>

        <section className="card space-y-3 p-4">
          <h2 className="font-semibold">Backup</h2>
          <p className="text-sm text-fg-soft">Download a full backup regularly. It is the only copy outside the cloud.</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-primary" onClick={() => download(backupFileName(), JSON.stringify(exportBackup(), null, 2), "application/json")}>
              Download backup (JSON)
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => fileRef.current?.click()}>
              Restore from backup…
            </button>
            <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" aria-label="Backup file" onChange={(e) => e.target.files?.[0] && onImport(e.target.files[0])} />
          </div>
          <p className="text-xs text-muted">Restoring merges into existing data; records with the same id are overwritten.</p>
          {message && (
            <p role={message.kind === "error" ? "alert" : "status"} className={message.kind === "error" ? "text-sm text-neg" : "text-sm text-pos"}>
              {message.text}
            </p>
          )}
        </section>

        <section className="card space-y-3 p-4 lg:col-span-2">
          <h2 className="font-semibold">Export to spreadsheet (CSV)</h2>
          <div className="flex flex-wrap gap-2">
            {COLLECTIONS.map((c) => (
              <button key={c} type="button" className="btn btn-ghost capitalize" disabled={data[c].length === 0} onClick={() => download(`myjour-${c}.csv`, toCSV(data[c] as unknown as Record<string, unknown>[]), "text/csv")}>
                {c} ({data[c].length})
              </button>
            ))}
          </div>
        </section>

        {clearAll && (
          <section className="card space-y-2 border-neg/40 p-4 lg:col-span-2">
            <h2 className="font-semibold text-neg">Danger zone</h2>
            <p className="text-sm text-fg-soft">Erase all data stored in this browser. Download a backup first.</p>
            <button
              type="button"
              className="btn btn-danger"
              onClick={async () => {
                if (window.confirm("Erase ALL local data? This cannot be undone.")) await clearAll();
              }}
            >
              Erase all local data
            </button>
          </section>
        )}
      </div>
    </>
  );
}
