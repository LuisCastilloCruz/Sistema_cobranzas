// frontend/src/App.tsx
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import Login from "./pages/Login";
import Clients from "./pages/Clients";
import EmailSettingsPop3 from "./pages/EmailSettingsPop3";
import MainLayout from "./components/layout/MainLayout";
import AccountsReceivableList from "./pages/AccountsReceivableList"; // si existe
import Money404 from "./pages/404";
import Vendedores from "./pages/Vendedores";
import { useAuth } from "./auth/AuthProvider";

function PrivateRoute({ children }: { children: React.ReactNode }) {
  const { token } = useAuth();
  console.log("[PRIVATEROUTE] token =", token);
  if (!token) return <Navigate to="/" replace />;
  return <>{children}</>;
}

function Dashboard() {
  return <div style={{ fontWeight: 900, fontSize: 22 }}>Dashboard</div>;
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* PUBLIC */}
        <Route path="/" element={<Login />} />

        {/* ✅ PRIVATE CON LAYOUT */}
        <Route
          element={
            <PrivateRoute>
              <MainLayout />
            </PrivateRoute>
          }
        >
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/clientes" element={<Clients />} />
          <Route path="/cuentas" element={<AccountsReceivableList />} />
          <Route path="/configurations/email-pop3" element={<EmailSettingsPop3 />} />
          <Route path="/vendedores" element={<Vendedores />} />


          {/* ✅ 404 PRIVADO (dentro del layout) */}
          <Route path="*" element={<Money404 mode="notfound" homeHref="/dashboard" />} />
        </Route>

        {/* ✅ 404 PÚBLICO (si no está logueado y pone una ruta rara) */}
        <Route path="*" element={<Money404 mode="notfound" homeHref="/" />} />
      </Routes>
    </BrowserRouter>
  );
}