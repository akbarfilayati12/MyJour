import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactElement } from "react";
import { MemoryRouter } from "react-router-dom";
import { AuthProvider } from "../lib/auth";
import type { CollectionName } from "../lib/schema";
import { DataProvider } from "../lib/store";

/** Renders a page inside the real providers (local mode, localStorage) and waits until data has loaded. */
export async function renderPage(ui: ReactElement, route = "/") {
  const user = userEvent.setup();
  const view = render(
    <AuthProvider>
      <DataProvider>
        <MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter>
      </DataProvider>
    </AuthProvider>,
  );
  // The page renders a spinner until every collection has reported in.
  await screen.findByRole("heading", { level: 1 });
  return { user, ...view };
}

/** Puts records in localStorage before a render, as if they had been saved in an earlier session. */
export function seed(name: CollectionName, rows: Array<Record<string, unknown> & { id: string }>) {
  const map: Record<string, unknown> = {};
  for (const r of rows) map[r.id] = { createdAt: 1, updatedAt: 1, ...r };
  localStorage.setItem(`myjour:v1:${name}`, JSON.stringify(map));
}

export function stored(name: CollectionName): Record<string, unknown>[] {
  return Object.values(JSON.parse(localStorage.getItem(`myjour:v1:${name}`) ?? "{}"));
}
