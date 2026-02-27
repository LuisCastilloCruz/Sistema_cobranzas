import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  CircularProgress,
  Divider,
  IconButton,
  InputAdornment,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import VisibilityIcon from "@mui/icons-material/Visibility";
import VisibilityOffIcon from "@mui/icons-material/VisibilityOff";
import EmailOutlinedIcon from "@mui/icons-material/EmailOutlined";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";
import AccountBalanceRoundedIcon from "@mui/icons-material/AccountBalanceRounded";

import { http } from "../api/http";
import { useAuth } from "../auth/AuthProvider";

export default function Login() {
  const nav = useNavigate();
  const { login } = useAuth();

  // ✅ NO prellenado
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [showPassword, setShowPassword] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const canSubmit = useMemo(
    () => email.trim().length > 3 && password.length > 0,
    [email, password]
  );

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;

    setErr(null);
    setLoading(true);
    try {
      const res = await http.post("/auth/login", { email, password });
      login(res.data.access_token, res.data.role);
      nav("/dashboard");
    } catch (ex: any) {
      setErr(ex?.response?.data?.detail ?? "Error al iniciar sesión");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Box
      sx={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        px: 2,
        bgcolor: "#0b1224",
        position: "relative",
        overflow: "hidden",
      }}
    >
      {/* Glow / Background */}
      <Box
        sx={{
          position: "absolute",
          inset: 0,
          background:
            "radial-gradient(800px circle at 20% 20%, rgba(0,188,211,0.28), transparent 45%)," +
            "radial-gradient(900px circle at 80% 30%, rgba(21,43,91,0.55), transparent 50%)," +
            "radial-gradient(900px circle at 50% 90%, rgba(0,188,211,0.14), transparent 55%)",
        }}
      />
      <Box
        sx={{
          position: "absolute",
          inset: 0,
          background:
            "linear-gradient(135deg, rgba(21,43,91,0.65) 0%, rgba(11,18,36,0.85) 45%, rgba(0,188,211,0.12) 100%)",
          opacity: 0.9,
        }}
      />

      {/* Card */}
      <Card
        elevation={0}
        sx={{
          width: "100%",
          maxWidth: 460,
          position: "relative",
          borderRadius: 4,
          border: "1px solid rgba(255,255,255,0.10)",
          backgroundColor: "rgba(255,255,255,0.06)",
          backdropFilter: "blur(12px)",
          boxShadow: "0 20px 60px rgba(0,0,0,0.45)",
        }}
      >
        <CardContent sx={{ p: 4 }}>
          {/* Header */}
          <Stack direction="row" spacing={1.5} alignItems="center">
            <Box
              sx={{
                width: 44,
                height: 44,
                borderRadius: 2.5,
                display: "grid",
                placeItems: "center",
                background: "linear-gradient(135deg, #00bcd3, #152b5b)",
                boxShadow: "0 10px 30px rgba(0,188,211,0.18)",
              }}
            >
              <AccountBalanceRoundedIcon sx={{ color: "white" }} />
            </Box>

            <Box>
              <Typography sx={{ color: "white" }} variant="h5" fontWeight={900} lineHeight={1.1}>
                Cobranzas OTV
              </Typography>
              <Typography sx={{ color: "rgba(255,255,255,0.72)" }} variant="body2">
                Control financiero y gestión de cobranzas
              </Typography>
            </Box>
          </Stack>

          <Divider sx={{ my: 3, borderColor: "rgba(255,255,255,0.12)" }} />

          {err && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {err}
            </Alert>
          )}

          {/* Form */}
          <Box component="form" onSubmit={onSubmit}>
            <Stack spacing={2}>
              <TextField
                label="Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                fullWidth
                autoComplete="email"
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <EmailOutlinedIcon sx={{ color: "rgba(255,255,255,0.6)" }} />
                    </InputAdornment>
                  ),
                }}
                sx={fieldSx}
              />

              <TextField
                label="Contraseña"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                fullWidth
                autoComplete="current-password"
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <LockOutlinedIcon sx={{ color: "rgba(255,255,255,0.6)" }} />
                    </InputAdornment>
                  ),
                  endAdornment: (
                    <InputAdornment position="end">
                      <IconButton
                        onClick={() => setShowPassword((v) => !v)}
                        edge="end"
                        sx={{ color: "rgba(255,255,255,0.7)" }}
                        aria-label="Mostrar/ocultar contraseña"
                      >
                        {showPassword ? <VisibilityOffIcon /> : <VisibilityIcon />}
                      </IconButton>
                    </InputAdornment>
                  ),
                }}
                sx={fieldSx}
              />

              <Button
                type="submit"
                variant="contained"
                disabled={!canSubmit || loading}
                sx={{
                  mt: 0.5,
                  py: 1.25,
                  borderRadius: 2,
                  fontWeight: 900,
                  textTransform: "none",
                  background: "linear-gradient(135deg, #00bcd3, #1d4ed8)",
                  boxShadow: "0 14px 35px rgba(0,188,211,0.20)",
                  "&:hover": { background: "linear-gradient(135deg, #00bcd3, #152b5b)" },
                }}
              >
                {loading ? (
                  <Stack direction="row" spacing={1} alignItems="center">
                    <CircularProgress size={18} sx={{ color: "white" }} />
                    <span>Ingresando…</span>
                  </Stack>
                ) : (
                  "Ingresar"
                )}
              </Button>

              <Typography
                variant="caption"
                sx={{ color: "rgba(255,255,255,0.55)", textAlign: "center", mt: 1 }}
              >
                Acceso restringido • Uso interno
              </Typography>
            </Stack>
          </Box>
        </CardContent>
      </Card>
    </Box>
  );
}

const fieldSx = {
  "& .MuiInputLabel-root": { color: "rgba(255,255,255,0.70)" },
  "& .MuiInputLabel-root.Mui-focused": { color: "#00bcd3" },
  "& .MuiOutlinedInput-root": {
    color: "white",
    borderRadius: 2,
    backgroundColor: "rgba(255,255,255,0.06)",
    "& fieldset": { borderColor: "rgba(255,255,255,0.14)" },
    "&:hover fieldset": { borderColor: "rgba(0,188,211,0.45)" },
    "&.Mui-focused fieldset": { borderColor: "#00bcd3" },
  },
};