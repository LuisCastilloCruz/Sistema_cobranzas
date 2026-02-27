// src/app/router.tsx
import React from "react";
import { createBrowserRouter, Navigate } from "react-router-dom";
import ProtectedRoute from "../auth/ProtectedRoute";
import MainLayout from "../components/layout/MainLayout";

import Login from "../pages/Login";
import Dashboard from "../pages/Dasboard";
import AccountsReceivableList from "../pages/Cobros";
import Clientes from "../pages/Clients";
import EmailSettingsPop3 from "../pages/EmailSettingsPop3";
import Vendedores from "../pages/Vendedores";
import Money404 from "../pages/404";

// ✅ usa tu hook de auth (ajusta el path si es distinto)
import { useAuth } from "../auth/AuthProvider";

/**
 * ✅ 404 pantalla completa (sin sidebar)
 * Decide a dónde volver según si hay token o no.
 */
function Smart404() {
  const { token } = useAuth();
  return (
    <Money404
      mode="notfound"
      homeHref={token ? "/dashboard" : "/login"}
      // opcional: subtitle="..."
    />
  );
}

export const router = createBrowserRouter([
  // ✅ login público
  { path: "/login", element: <Login /> },

  // ✅ zona privada con layout (sidebar)
  {
    path: "/",
    element: (
      <ProtectedRoute>
        <MainLayout />
      </ProtectedRoute>
    ),
    children: [
      { index: true, element: <Navigate to="/dashboard" replace /> },
      { path: "dashboard", element: <Dashboard /> },
      { path: "cuentas", element: <AccountsReceivableList /> },
      { path: "clientes", element: <Clientes /> },
      { path: "vendedores", element: <Vendedores /> },
      { path: "configurations/email-pop3", element: <EmailSettingsPop3 /> },

      // ❌ QUITA el 404 dentro del layout
      // { path: "*", element: <Money404 .../> },
    ],
  },

  // ✅ 404 GLOBAL (pantalla completa, sin MainLayout)
  { path: "*", element: <Smart404 /> },
]);