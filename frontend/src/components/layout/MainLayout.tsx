// frontend/src/components/layout/MainLayout.tsx
import * as React from "react";
import { Outlet, NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  AppBar,
  Box,
  CssBaseline,
  Divider,
  Drawer,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Toolbar,
  Typography,
  Button,
  Avatar,
  Tooltip,
  useMediaQuery,
} from "@mui/material";
import MenuIcon from "@mui/icons-material/Menu";
import DashboardRoundedIcon from "@mui/icons-material/DashboardRounded";
import PeopleAltRoundedIcon from "@mui/icons-material/PeopleAltRounded";
import ReceiptLongRoundedIcon from "@mui/icons-material/ReceiptLongRounded";
import LogoutRoundedIcon from "@mui/icons-material/LogoutRounded";
import SettingsRoundedIcon from "@mui/icons-material/SettingsRounded";
import { useTheme } from "@mui/material/styles";

import { useAuth } from "../../auth/AuthProvider";

const drawerWidth = 280;

type NavItem = {
  label: string;
  to: string;
  icon: React.ReactNode;
  matchStartsWith?: boolean; // ✅ para marcar activo en subrutas
};

const navItems: NavItem[] = [
  { label: "Dashboard", to: "/dashboard", icon: <DashboardRoundedIcon /> },
  { label: "Vendedores", to: "/vendedores", icon: <PeopleAltRoundedIcon /> },
  { label: "Clientes", to: "/clientes", icon: <PeopleAltRoundedIcon /> },
  { label: "Cuentas por cobrar", to: "/cuentas", icon: <ReceiptLongRoundedIcon /> },

  // ✅ tu vista POP3 (según App.tsx)
  {
    label: "Configuración (Email POP3)",
    to: "/configurations/email-pop3",
    icon: <SettingsRoundedIcon />,
    matchStartsWith: true,
  },
];


function NavItemRow({ item, onClick }: { item: NavItem; onClick?: () => void }) {
  const location = useLocation();
  const nav = useNavigate();

  const active = item.matchStartsWith
    ? location.pathname.startsWith(item.to.split("?")[0])
    : location.pathname === item.to;

  return (
    <ListItemButton
      // ✅ ya NO usamos NavLink
      onClick={() => {
        console.log("[NAV CLICK]", item.to);
        onClick?.();
        nav(item.to);
      }}
      sx={{
        mx: 1,
        mb: 0.5,
        borderRadius: 2,
        color: "rgba(255,255,255,0.86)",
        "& .MuiListItemIcon-root": { color: "rgba(255,255,255,0.70)" },
        ...(active
          ? {
              background: "rgba(0,188,211,0.16)",
              outline: "1px solid rgba(0,188,211,0.35)",
              "& .MuiListItemIcon-root": { color: "#00bcd3" },
            }
          : {
              "&:hover": { background: "rgba(255, 255, 255, 0.06)" },
            }),
      }}
    >
      <ListItemIcon sx={{ minWidth: 40 }}>{item.icon}</ListItemIcon>
      <ListItemText primary={item.label} primaryTypographyProps={{ fontWeight: 700, fontSize: 14 }} />
    </ListItemButton>
  );
}

export default function MainLayout() {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("md"));

  const [mobileOpen, setMobileOpen] = React.useState(false);
  const { logout, role } = useAuth();
  const nav = useNavigate();

  const handleDrawerToggle = () => setMobileOpen((v) => !v);

  function onLogout() {
    logout();
    nav("/"); // ✅ tu login está en "/"
  }

  const drawer = (
    <Box
      sx={{
        height: "100%",
        color: "white",
        bgcolor: "#0a6981",
        background:
          "radial-gradient(900px circle at 20% 20%, rgba(0, 162, 211, 0.18), transparent 50%)," +
          "linear-gradient(180deg, rgba(21, 91, 91, 0.92) 0%, rgb(0, 188, 221) 55%)",
        display: "flex",
        flexDirection: "column",
      }}
    >
      {/* Brand */}
      <Box sx={{ px: 2.5, pt: 2.5, pb: 2 }}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
          <Avatar
            sx={{
              bgcolor: "rgba(38, 186, 206, 0.68)",
              color: "#00bcd3",
              border: "1px solid rgba(0,188,211,0.35)",
              fontWeight: 900,
            }}
          >
            O
          </Avatar>
          <Box>
            <Typography fontWeight={900} lineHeight={1.1}>
              Cobranzas OTV
            </Typography>
            <Typography variant="caption" sx={{ color: "rgba(255, 255, 255, 0.65)" }}>
              Finanzas • Cobranzas • Control
            </Typography>
          </Box>
        </Box>
      </Box>

      <Divider sx={{ borderColor: "rgba(255,255,255,0.10)" }} />

      {/* Nav */}
      <List sx={{ py: 1.5 }}>
        {navItems.map((item) => (
          <NavItemRow key={item.to} item={item} onClick={isMobile ? () => setMobileOpen(false) : undefined} />
        ))}
      </List>

      <Box sx={{ flex: 1 }} />

      <Divider sx={{ borderColor: "rgba(255,255,255,0.10)" }} />

      {/* Footer */}
      <Box sx={{ p: 2 }}>
        <Box
          sx={{
            p: 1.5,
            borderRadius: 2,
            backgroundColor: "rgba(255,255,255,0.06)",
            border: "1px solid rgba(255,255,255,0.08)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 1,
          }}
        >
          <Box>
            <Typography variant="caption" sx={{ color: "rgba(255,255,255,0.65)" }}>
              Rol
            </Typography>
            <Typography fontWeight={800}>{role ?? "—"}</Typography>
          </Box>

          <Tooltip title="Salir">
            <IconButton
              onClick={onLogout}
              sx={{
                color: "rgba(255,255,255,0.85)",
                border: "1px solid rgba(255,255,255,0.12)",
                "&:hover": { backgroundColor: "rgba(255,255,255,0.08)" },
              }}
            >
              <LogoutRoundedIcon />
            </IconButton>
          </Tooltip>
        </Box>

        <Typography variant="caption" sx={{ display: "block", mt: 1.5, color: "rgba(255,255,255,0.45)" }}>
          Acceso restringido • Uso interno
        </Typography>
      </Box>
    </Box>
  );

  return (
    <Box sx={{ display: "flex" }}>
      <CssBaseline />

      {/* TOP BAR */}
      <AppBar
        position="fixed"
        elevation={0}
        sx={{
          zIndex: (t) => t.zIndex.drawer + 1,
          bgcolor: "rgba(11,18,36,0.72)",
          backdropFilter: "blur(10px)",
          borderBottom: "1px solid rgba(0, 85, 119, 0.08)",
        }}
      >
      
      </AppBar>

      {/* LEFT DRAWER */}
      <Box component="nav" sx={{ width: { md: drawerWidth }, flexShrink: { md: 0 } }}>
        {/* Mobile */}
        <Drawer
          variant="temporary"
          open={mobileOpen}
          onClose={handleDrawerToggle}
          ModalProps={{ keepMounted: true }}
          sx={{
            display: { xs: "block", md: "none" },
            "& .MuiDrawer-paper": { width: drawerWidth, border: 0 },
          }}
        >
          {drawer}
        </Drawer>

        {/* Desktop */}
        <Drawer
          variant="permanent"
          sx={{
            display: { xs: "none", md: "block" },
            "& .MuiDrawer-paper": { width: drawerWidth, border: 0 },
          }}
          open
        >
          {drawer}
        </Drawer>
      </Box>

      {/* CONTENT */}
      <Box
        component="main"
        sx={{
          flexGrow: 1,
          minHeight: "100vh",
          bgcolor: "#f6f7fb",
          p: { xs: 2, md: 3 },
          pt: { xs: 10, md: 11 },
        }}
      >
        <Outlet />
      </Box>
    </Box>
  );
}