import React, { createContext, useContext, useEffect, useMemo, useState } from "react";

type AuthState = { token: string | null; role: string | null };
type AuthCtx = AuthState & {
  login: (token: string, role: string) => void;
  logout: () => void;
};

const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem("token"));
  const [role, setRole] = useState<string | null>(() => localStorage.getItem("role"));

  // LOG cuando cambie token/role
  useEffect(() => {
    console.log("%c[AUTH STATE]", "color:#9c27b0;font-weight:900", {
      token: token ? "YES" : "NO",
      role,
    });
  }, [token, role]);

  const value = useMemo<AuthCtx>(
    () => ({
      token,
      role,
      login: (t, r) => {
        console.log("%c[AUTH LOGIN]", "color:#4caf50;font-weight:900", { role: r });
        localStorage.setItem("token", t);
        localStorage.setItem("role", r);
        setToken(t);
        setRole(r);
      },
      logout: () => {
        console.log("%c[AUTH LOGOUT]", "color:#f44336;font-weight:900", {
          stack: new Error("logout stack").stack,
        });
        localStorage.removeItem("token");
        localStorage.removeItem("role");
        setToken(null);
        setRole(null);
      },
    }),
    [token, role]
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useAuth debe usarse dentro de AuthProvider");
  return ctx;
}