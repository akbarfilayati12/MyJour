import { HashRouter, Navigate, Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import { LoginScreen } from "./components/LoginScreen";
import { Spinner } from "./components/ui";
import { BookPage } from "./features/BookPage";
import { DailyPage } from "./features/DailyPage";
import { DashboardPage } from "./features/DashboardPage";
import { FinancePage } from "./features/FinancePage";
import { IbadahPage } from "./features/IbadahPage";
import { MonthlyPage } from "./features/MonthlyPage";
import { SettingsPage } from "./features/SettingsPage";
import { TaskPage } from "./features/TaskPage";
import { WishlistPage } from "./features/WishlistPage";
import { AuthProvider, useAuth } from "./lib/auth";
import { DataProvider, useData } from "./lib/store";

function Gate() {
  const { status } = useAuth();
  const { error } = useData();
  if (status === "loading") return <Spinner label="Signing in…" />;
  if (status !== "signed-in") return <LoginScreen />;
  return (
    <Layout>
      {error && (
        <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
          Could not sync data: {error}
        </p>
      )}
      <Routes>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/daily" element={<DailyPage />} />
        <Route path="/ibadah" element={<IbadahPage />} />
        <Route path="/monthly" element={<MonthlyPage />} />
        <Route path="/finance" element={<FinancePage />} />
        <Route path="/book" element={<BookPage />} />
        <Route path="/wishlist" element={<WishlistPage />} />
        <Route path="/task" element={<TaskPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <DataProvider>
        <HashRouter>
          <Gate />
        </HashRouter>
      </DataProvider>
    </AuthProvider>
  );
}
