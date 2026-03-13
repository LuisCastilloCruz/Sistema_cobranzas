// frontend/src/pages/EmailSettingsPop3.tsx
import { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Divider,
  FormControlLabel,
  IconButton,
  InputAdornment,
  MenuItem,
  Stack,
  Switch,
  Tabs,
  Tab,
  TextField,
  Typography,
  useMediaQuery,
  useTheme,
  Paper,
} from "@mui/material";

import VisibilityOffRoundedIcon from "@mui/icons-material/VisibilityOffRounded";
import VisibilityRoundedIcon from "@mui/icons-material/VisibilityRounded";
import SaveRoundedIcon from "@mui/icons-material/SaveRounded";
import SendRoundedIcon from "@mui/icons-material/SendRounded";
import RestartAltRoundedIcon from "@mui/icons-material/RestartAltRounded";
import PreviewRoundedIcon from "@mui/icons-material/PreviewRounded";
import RefreshRoundedIcon from "@mui/icons-material/RefreshRounded";

type SecurityMode = "NONE" | "SSL_TLS" | "STARTTLS";
type AuthMethod = "AUTO" | "PLAIN" | "LOGIN";

type Pop3Settings = {
  enabled: boolean;
  host: string;
  port: number;
  username: string;
  password: string;
  passwordSet: boolean;
  security: SecurityMode;
  authMethod: AuthMethod;
  timeoutSeconds: number;
  notes: string;
};

type SmtpSettings = {
  enabled: boolean;
  host: string;
  port: number;
  username: string;
  password: string;
  passwordSet: boolean;
  security: SecurityMode;
  timeoutSeconds: number;

  fromName: string;
  fromEmail: string;
  replyTo: string;

  testTo: string;

  notes: string;
};

type EmailSettings = {
  pop3: Pop3Settings;
  smtp: SmtpSettings;
};

// ✅ Plantillas / Reglas de recordatorios
type EmailTemplate = {
  sendHour: number;
  sendMinute: number;
  enabled: boolean;
  soonDays: number;
  sendOverdue: boolean;
  overdueRepeatDays: number;
  soonRepeatDays: number;

  subjectSoon: string;
  subjectOverdue: string;

  bodyTextSoon: string;
  bodyTextOverdue: string;

  bodyHtmlSoon?: string | null;
  bodyHtmlOverdue?: string | null;

  companyName: string;

  ccEmails?: string;   // "cobranza@x.com, auditoria@x.com"
  bccEmails?: string;  // opcional
};

type PreviewResponse = {
  to: string[];
  cc?: string[];
  bcc?: string[];
  subject: string;
  text: string;
  html?: string | null;
};


// ✅ Nuevo: info del scheduler (hora de envío automático)
type ScheduleInfo = {
  running: boolean;
  timezone: string;
  intervalMinutes: number; // si sigues usando interval en dev; si pasas a cron, puedes dejarlo igual o poner null
  jobId: string;
  nextRun: string | null;

  // ✅ NUEVO
  dailyAt?: string; // "HH:MM"
};

// 🔧 Cambia esto si tu backend no usa /api
//esto ene le servidor
//const API_BASE = "http://192.168.2.2:8000/api";

//este en el terminal
const API_BASE = "http://127.0.0.1:8000/api";

const DEFAULTS: EmailSettings = {
  pop3: {
    enabled: false,
    host: "",
    port: 995,
    username: "",
    password: "",
    passwordSet: false,
    security: "SSL_TLS",
    authMethod: "AUTO",
    timeoutSeconds: 20,
    notes: "",
  },
  smtp: {
    enabled: true,
    host: "",
    port: 587,
    username: "",
    password: "",
    passwordSet: false,
    security: "STARTTLS",
    timeoutSeconds: 20,
    fromName: "",
    fromEmail: "",
    replyTo: "",
    testTo: "",
    notes: "",
  },
};

const DEFAULT_TPL: EmailTemplate = {
  enabled: true,
  sendHour: 6,
  sendMinute: 0,
  soonDays: 7,
  sendOverdue: true,
  overdueRepeatDays: 3,
  soonRepeatDays: 7,
  subjectSoon: "Aviso: documento próximo a vencer",
  subjectOverdue: "Aviso: documento vencido",
  bodyTextSoon:
    "Hola {{cliente}},\n\nTe recordamos que el documento {{doc}} vence el {{vencimiento}}.\nSaldo: {{saldo}} {{moneda}}\n\nGracias.\n{{empresa}}\n",
  bodyTextOverdue:
    "Hola {{cliente}},\n\nTu documento {{doc}} venció el {{vencimiento}}.\nSaldo pendiente: {{saldo}} {{moneda}}\n\nPor favor regularizar.\n{{empresa}}\n",
  bodyHtmlSoon: "",
  bodyHtmlOverdue: "",
  companyName: "Mi Empresa",
  ccEmails: "",
  bccEmails: "",
};

function clampInt(n: any, min: number, max: number, fallback: number) {
  const x = Number(n);
  if (!Number.isFinite(x)) return fallback;
  return Math.max(min, Math.min(max, Math.trunc(x)));
}

function isEmailLike(s: string) {
  const v = (s || "").trim();
  if (!v) return true;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
}

function TabPanel(props: { value: number; index: number; children: React.ReactNode }) {
  const { value, index, children } = props;
  if (value !== index) return null;
  return <Box sx={{ pt: 2 }}>{children}</Box>;
}

async function fetchJson(url: string, init?: RequestInit) {
  const res = await fetch(url, init);
  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch { }
  if (!res.ok) {
    const msg = (data && (data.detail || data.message)) || text || `HTTP ${res.status}`;
    throw new Error(msg);
  }
  return data;
}

// Helper: quita keys undefined (para que no se mande password si está vacío)
function stripUndefined<T extends Record<string, any>>(obj: T): T {
  const out: any = {};
  for (const k of Object.keys(obj)) {
    if (obj[k] !== undefined) out[k] = obj[k];
  }
  return out;
}

export default function EmailSettingsPop3() {
  const theme = useTheme();
  const isXs = useMediaQuery(theme.breakpoints.down("sm"));

  // ✅ 3 tabs: 0 POP3, 1 SMTP, 2 Plantillas
  const [tab, setTab] = useState<0 | 1 | 2>(0);

  const [data, setData] = useState<EmailSettings>(DEFAULTS);
  const [tpl, setTpl] = useState<EmailTemplate>(DEFAULT_TPL);

  const [showPop3Pass, setShowPop3Pass] = useState(false);
  const [showSmtpPass, setShowSmtpPass] = useState(false);

  const [msg, setMsg] = useState<{ type: "success" | "error" | "info"; text: string } | null>(null);

  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);

  // ✅ estados para plantillas
  const [tplLoading, setTplLoading] = useState(true);
  const [tplSaving, setTplSaving] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [previewARId, setPreviewARId] = useState<string>("");
  const [previewType, setPreviewType] = useState<"SOON" | "OVERDUE">("SOON");

  // ✅ scheduler info
  const [scheduleLoading, setScheduleLoading] = useState(true);
  const [schedule, setSchedule] = useState<ScheduleInfo | null>(null);

  function formatNextRun(nextRunIso: string | null, tz: string) {
    if (!nextRunIso) return "(sin programación)";
    const d = new Date(nextRunIso);
    if (Number.isNaN(d.getTime())) return nextRunIso;

    // mostramos en hora Lima por consistencia (tz que venga del backend)
    try {
      return new Intl.DateTimeFormat("es-PE", {
        timeZone: tz || "America/Lima",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      }).format(d);
    } catch {
      return d.toLocaleString();
    }
  }

  async function loadSchedule() {
    setScheduleLoading(true);
    try {
      const s = await fetchJson(`${API_BASE}/reminders/schedule`);
      setSchedule(s as ScheduleInfo);
    } catch (e: any) {
      setSchedule(null);
      // no rompas UI
    } finally {
      setScheduleLoading(false);
    }
  }

  // Logs
  useEffect(() => {
    console.log("%c[EMAIL SETTINGS PAGE MOUNT]", "color:#2196f3;font-weight:900");
    return () => console.log("%c[EMAIL SETTINGS PAGE UNMOUNT]", "color:#607d8b;font-weight:900");
  }, []);

  // Load scheduler info
  useEffect(() => {
    loadSchedule();
    // refresca cada 30s para que se vea "next run" actualizado
    const t = setInterval(loadSchedule, 30000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Load email-settings (POP3/SMTP)
  useEffect(() => {
    (async () => {
      setLoading(true);
      setMsg(null);
      try {
        const saved = await fetchJson(`${API_BASE}/email-settings`);

        setData((prev) => ({
          pop3: {
            ...prev.pop3,
            ...(saved?.pop3 ?? {}),
            password: "",
            passwordSet: !!saved?.pop3?.passwordSet,
            port: clampInt(saved?.pop3?.port, 1, 65535, prev.pop3.port),
            timeoutSeconds: clampInt(saved?.pop3?.timeoutSeconds, 1, 120, prev.pop3.timeoutSeconds),
          },
          smtp: {
            ...prev.smtp,
            ...(saved?.smtp ?? {}),
            password: "",
            passwordSet: !!saved?.smtp?.passwordSet,
            testTo: prev.smtp.testTo,
            port: clampInt(saved?.smtp?.port, 1, 65535, prev.smtp.port),
            timeoutSeconds: clampInt(saved?.smtp?.timeoutSeconds, 1, 120, prev.smtp.timeoutSeconds),
          },
        }));
      } catch (e: any) {
        setMsg({
          type: "error",
          text: `No pude cargar del backend. Revisa GET ${API_BASE}/email-settings. ${e?.message ?? ""}`,
        });
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  // Load email-templates
  useEffect(() => {
    (async () => {
      setTplLoading(true);
      try {
        const saved = await fetchJson(`${API_BASE}/email-templates`);
        setTpl((prev) => ({ ...prev, ...(saved ?? {}) }));
      } catch (e: any) {
        setMsg({
          type: "error",
          text: `No pude cargar Plantillas. Revisa GET ${API_BASE}/email-templates. ${e?.message ?? ""}`,
        });
        setTpl(DEFAULT_TPL);
      } finally {
        setTplLoading(false);
      }
    })();
  }, []);

  // Validators
  const pop3Errors = useMemo(() => {
    const e: Record<string, string> = {};
    const f = data.pop3;

    if (f.enabled) {
      if (!f.host.trim()) e.host = "Host requerido";
      if (!Number.isFinite(f.port) || f.port < 1 || f.port > 65535) e.port = "Puerto inválido (1-65535)";
      if (!f.username.trim()) e.username = "Usuario requerido";
      if (!f.password && !f.passwordSet) e.password = "Password requerido (si ya lo guardaste, no se muestra; escribe solo si vas a cambiarlo)";
    }
    return e;
  }, [data.pop3]);

  const smtpErrors = useMemo(() => {
    const e: Record<string, string> = {};
    const f = data.smtp;

    if (f.enabled) {
      if (!f.host.trim()) e.host = "Host requerido";
      if (!Number.isFinite(f.port) || f.port < 1 || f.port > 65535) e.port = "Puerto inválido (1-65535)";
      if (!f.username.trim()) e.username = "Usuario requerido";
      if (!f.password && !f.passwordSet) e.password = "Password requerido (si ya lo guardaste, no se muestra; escribe solo si vas a cambiarlo)";

      if (!f.fromEmail.trim()) e.fromEmail = "From Email requerido";
      else if (!isEmailLike(f.fromEmail)) e.fromEmail = "Email inválido";

      if (f.replyTo && !isEmailLike(f.replyTo)) e.replyTo = "Email inválido";
      if (f.testTo && !isEmailLike(f.testTo)) e.testTo = "Email inválido";
    } else {
      if (f.fromEmail && !isEmailLike(f.fromEmail)) e.fromEmail = "Email inválido";
      if (f.replyTo && !isEmailLike(f.replyTo)) e.replyTo = "Email inválido";
      if (f.testTo && !isEmailLike(f.testTo)) e.testTo = "Email inválido";
    }

    return e;
  }, [data.smtp]);

  const canSaveSettings = useMemo(() => {
    return Object.keys(pop3Errors).length === 0 && Object.keys(smtpErrors).length === 0;
  }, [pop3Errors, smtpErrors]);

  // validators de templates
  const tplErrors = useMemo(() => {
    const e: Record<string, string> = {};
    if (tpl.soonDays < 1 || tpl.soonDays > 60) e.soonDays = "soonDays debe ser 1-60";
    if (tpl.overdueRepeatDays < 1 || tpl.overdueRepeatDays > 60) e.overdueRepeatDays = "overdueRepeatDays debe ser 1-60";
    if (tpl.soonRepeatDays < 1 || tpl.soonRepeatDays > 60) e.soonRepeatDays = "soonRepeatDays debe ser 1-60";
    if (!tpl.subjectSoon.trim()) e.subjectSoon = "Asunto (próximo) requerido";
    if (!tpl.subjectOverdue.trim()) e.subjectOverdue = "Asunto (vencido) requerido";
    if (!tpl.bodyTextSoon.trim()) e.bodyTextSoon = "Cuerpo texto (próximo) requerido";
    if (!tpl.bodyTextOverdue.trim()) e.bodyTextOverdue = "Cuerpo texto (vencido) requerido";
    if (!tpl.companyName.trim()) e.companyName = "Nombre de empresa requerido";
    if (tpl.sendHour < 0 || tpl.sendHour > 23) e.sendHour = "Hora debe ser 0-23";
    if (tpl.sendMinute < 0 || tpl.sendMinute > 59) e.sendMinute = "Minuto debe ser 0-59";
    return e;
  }, [tpl]);

  const canSaveTpl = useMemo(() => Object.keys(tplErrors).length === 0, [tplErrors]);

  function patchPop3<K extends keyof Pop3Settings>(key: K, value: Pop3Settings[K]) {
    setData((p) => ({ ...p, pop3: { ...p.pop3, [key]: value } }));
  }

  function patchSmtp<K extends keyof SmtpSettings>(key: K, value: SmtpSettings[K]) {
    setData((p) => ({ ...p, smtp: { ...p.smtp, [key]: value } }));
  }

  function patchTpl<K extends keyof EmailTemplate>(key: K, value: EmailTemplate[K]) {
    setTpl((p) => ({ ...p, [key]: value }));
  }

  function handleReset() {
    setMsg(null);
    setPreview(null);
    setPreviewARId("");
    if (tab === 2) {
      setTpl(DEFAULT_TPL);
      return;
    }
    setData(DEFAULTS);
  }

  async function handleSave() {
    setMsg(null);

    // Guardar Plantillas
    if (tab === 2) {
      setTplSaving(true);

      try {
        const saved = await fetchJson(`${API_BASE}/email-templates`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(tpl),
        });

        setTpl((prev) => ({ ...prev, ...(saved ?? {}) }));

        // ✅ refresca el schedule para que "Próximo envío" cambie al toque
        await loadSchedule();

        setMsg({ type: "success", text: "✅ Plantillas guardadas (horario actualizado)" });
      } catch (e: any) {
        setMsg({ type: "error", text: e?.message ?? "Error guardando plantillas" });
      } finally {
        setTplSaving(false);
      }
      return;
    }

    // Guardar POP3/SMTP
    setSaving(true);
    try {
      const pop3Payload = stripUndefined({
        ...data.pop3,
        port: clampInt(data.pop3.port, 1, 65535, DEFAULTS.pop3.port),
        timeoutSeconds: clampInt(data.pop3.timeoutSeconds, 1, 120, DEFAULTS.pop3.timeoutSeconds),
        password: data.pop3.password ? data.pop3.password : undefined,
      });

      const smtpPayload = stripUndefined({
        ...data.smtp,
        port: clampInt(data.smtp.port, 1, 65535, DEFAULTS.smtp.port),
        timeoutSeconds: clampInt(data.smtp.timeoutSeconds, 1, 120, DEFAULTS.smtp.timeoutSeconds),
        password: data.smtp.password ? data.smtp.password : undefined,
      });

      const payload = { pop3: pop3Payload, smtp: smtpPayload };

      const saved = await fetchJson(`${API_BASE}/email-settings`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      setData((prev) => ({
        pop3: {
          ...prev.pop3,
          ...(saved?.pop3 ?? {}),
          password: "",
          passwordSet:
            typeof saved?.pop3?.passwordSet === "boolean"
              ? saved.pop3.passwordSet
              : prev.pop3.passwordSet || !!data.pop3.password,
        },
        smtp: {
          ...prev.smtp,
          ...(saved?.smtp ?? {}),
          password: "",
          passwordSet:
            typeof saved?.smtp?.passwordSet === "boolean"
              ? saved.smtp.passwordSet
              : prev.smtp.passwordSet || !!data.smtp.password,
          testTo: prev.smtp.testTo,
        },
      }));

      setMsg({ type: "success", text: "✅ Guardado en backend. El password no se muestra al recargar por seguridad." });
    } catch (e: any) {
      setMsg({ type: "error", text: e?.message ?? "Error guardando configuración" });
    } finally {
      setSaving(false);
    }
  }

  async function handleTest() {
    setMsg(null);
    setTesting(true);

    try {
      if (tab === 0) {
        const f = data.pop3;
        if (!f.enabled) return setMsg({ type: "info", text: "Activa POP3 para poder probar." });
        if (Object.keys(pop3Errors).length) return setMsg({ type: "error", text: "Corrige los errores POP3 antes de probar." });

        const res = await fetchJson(`${API_BASE}/email-settings/test-pop3`, { method: "POST" });
        setMsg({ type: "success", text: `✅ ${res?.message ?? "POP3 OK"}` });
        return;
      }

      if (tab === 1) {
        const f = data.smtp;
        if (!f.enabled) return setMsg({ type: "info", text: "Activa SMTP para poder probar." });
        if (Object.keys(smtpErrors).length) return setMsg({ type: "error", text: "Corrige los errores SMTP antes de probar." });
        if (!f.testTo.trim()) return setMsg({ type: "info", text: "Escribe un 'Enviar prueba a' (testTo)." });

        const res = await fetchJson(`${API_BASE}/email-settings/test-smtp`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ testTo: f.testTo.trim() }),
        });

        setMsg({ type: "success", text: `✅ ${res?.message ?? "SMTP OK"}` });
        return;
      }
    } catch (e: any) {
      setMsg({ type: "error", text: e?.message ?? "Falló la prueba" });
    } finally {
      setTesting(false);
    }
  }

  async function handlePreview() {
    setMsg(null);
    setPreview(null);

    const arId = Number(previewARId);
    if (!Number.isFinite(arId) || arId <= 0) {
      setMsg({ type: "info", text: "Pon un AccountReceivable ID válido para preview." });
      return;
    }

    setPreviewing(true);
    try {
      const res = await fetchJson(`${API_BASE}/email-templates/preview`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accountReceivableId: arId, notifType: previewType }),
      });
      setPreview(res as PreviewResponse);
      setMsg({ type: "success", text: "✅ Preview generado" });
    } catch (e: any) {
      setMsg({ type: "error", text: e?.message ?? "Error generando preview" });
    } finally {
      setPreviewing(false);
    }
  }

  const pop3PassHelper =
    data.pop3.passwordSet && !data.pop3.password
      ? "✅ Ya hay un password guardado. Déjalo vacío si no vas a cambiarlo."
      : "El backend no devuelve passwords; se guarda cifrado.";

  const smtpPassHelper =
    data.smtp.passwordSet && !data.smtp.password
      ? "✅ Ya hay un password guardado. Déjalo vacío si no vas a cambiarlo."
      : "El backend no devuelve passwords; se guarda cifrado.";

  const topButtonsDisabled =
    (tab === 2 ? tplLoading || tplSaving : loading) ||
    (tab === 2 ? !canSaveTpl : !canSaveSettings);

  return (
    <Box p={{ xs: 1.5, sm: 2, md: 3 }}>
      <Stack
        direction={{ xs: "column", sm: "row" }}
        justifyContent="space-between"
        alignItems={{ xs: "flex-start", sm: "center" }}
        gap={1.5}
        mb={2}
      >
        <Box sx={{ width: "100%" }}>
          <Typography variant={isXs ? "h6" : "h5"} fontWeight={900}>
            Configuración de correo
          </Typography>
          <Typography variant="body2" color="text.secondary">
            POP3 (recibir), SMTP (enviar) y Plantillas (texto del correo y reglas de envío automático).
          </Typography>

          <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ mt: 1 }} variant={isXs ? "scrollable" : "standard"}>
            <Tab label="POP3 (Recibir)" />
            <Tab label="SMTP (Enviar)" />
            <Tab label="Plantillas" />
          </Tabs>
        </Box>

        <Stack direction="row" gap={1} flexWrap="wrap" sx={{ width: { xs: "100%", sm: "auto" } }}>
          <Button
            variant="outlined"
            startIcon={<RestartAltRoundedIcon />}
            onClick={handleReset}
            sx={{ flex: isXs ? 1 : "unset" }}
            disabled={tab === 2 ? tplLoading : loading}
          >
            Reset
          </Button>

          {tab !== 2 ? (
            <Button
              variant="outlined"
              startIcon={<SendRoundedIcon />}
              onClick={handleTest}
              disabled={testing || loading}
              sx={{ flex: isXs ? 1 : "unset" }}
            >
              {testing ? "Probando..." : "Probar"}
            </Button>
          ) : (
            <Button
              variant="outlined"
              startIcon={<PreviewRoundedIcon />}
              onClick={handlePreview}
              disabled={previewing || tplLoading}
              sx={{ flex: isXs ? 1 : "unset" }}
            >
              {previewing ? "Generando..." : "Preview"}
            </Button>
          )}

          <Button
            variant="contained"
            startIcon={<SaveRoundedIcon />}
            onClick={handleSave}
            disabled={topButtonsDisabled}
            sx={{ flex: isXs ? 1 : "unset" }}
          >
            {tab === 2 ? (tplSaving ? "Guardando..." : "Guardar") : saving ? "Guardando..." : "Guardar"}
          </Button>
        </Stack>
      </Stack>

      {msg ? (
        <Alert sx={{ mb: 2 }} severity={msg.type}>
          {msg.text}
        </Alert>
      ) : null}

      <Card>
        <CardContent sx={{ p: { xs: 1.5, sm: 2 } }}>
          {/* POP3 */}
          <TabPanel value={tab} index={0}>
            <Stack direction={{ xs: "column", md: "row" }} gap={2.5}>
              <Box sx={{ flex: 1 }}>
                <Stack direction="row" alignItems="center" justifyContent="space-between" mb={1}>
                  <Typography fontWeight={900}>Servidor POP3</Typography>
                  <Chip size="small" label={data.pop3.enabled ? "Activo" : "Inactivo"} color={data.pop3.enabled ? "success" : "default"} variant="outlined" />
                </Stack>

                <FormControlLabel
                  control={<Switch checked={data.pop3.enabled} onChange={(_, v) => patchPop3("enabled", v)} />}
                  label="Habilitar POP3 (recepción)"
                />

                <Divider sx={{ my: 2 }} />

                <Stack gap={1.2}>
                  <TextField
                    size="small"
                    label="Host"
                    placeholder="pop.tudominio.com"
                    value={data.pop3.host}
                    onChange={(e) => patchPop3("host", e.target.value)}
                    error={!!pop3Errors.host}
                    helperText={pop3Errors.host || "Ej: pop.gmail.com / pop.tudominio.com"}
                    disabled={!data.pop3.enabled || loading}
                  />

                  <TextField
                    size="small"
                    label="Puerto"
                    type="number"
                    value={data.pop3.port}
                    onChange={(e) => patchPop3("port", clampInt(e.target.value, 1, 65535, DEFAULTS.pop3.port))}
                    error={!!pop3Errors.port}
                    helperText={pop3Errors.port || "Común: 995 (SSL/TLS) o 110 (sin SSL)"}
                    disabled={!data.pop3.enabled || loading}
                  />

                  <TextField
                    size="small"
                    label="Seguridad"
                    select
                    value={data.pop3.security}
                    onChange={(e) => patchPop3("security", e.target.value as SecurityMode)}
                    disabled={!data.pop3.enabled || loading}
                  >
                    <MenuItem value="SSL_TLS">SSL/TLS</MenuItem>
                    <MenuItem value="STARTTLS">STARTTLS</MenuItem>
                    <MenuItem value="NONE">Ninguna</MenuItem>
                  </TextField>

                  <TextField
                    size="small"
                    label="Método de autenticación"
                    select
                    value={data.pop3.authMethod}
                    onChange={(e) => patchPop3("authMethod", e.target.value as AuthMethod)}
                    disabled={!data.pop3.enabled || loading}
                    helperText="AUTO suele funcionar. Cambia solo si tu proveedor lo exige."
                  >
                    <MenuItem value="AUTO">AUTO</MenuItem>
                    <MenuItem value="PLAIN">PLAIN</MenuItem>
                    <MenuItem value="LOGIN">LOGIN</MenuItem>
                  </TextField>

                  <TextField
                    size="small"
                    label="Usuario"
                    placeholder="correo@tudominio.com"
                    value={data.pop3.username}
                    onChange={(e) => patchPop3("username", e.target.value)}
                    error={!!pop3Errors.username}
                    helperText={pop3Errors.username || "Normalmente tu correo completo"}
                    disabled={!data.pop3.enabled || loading}
                  />

                  <TextField
                    size="small"
                    label="Password"
                    type={showPop3Pass ? "text" : "password"}
                    value={data.pop3.password}
                    onChange={(e) => patchPop3("password", e.target.value)}
                    error={!!pop3Errors.password}
                    helperText={pop3Errors.password || pop3PassHelper}
                    disabled={!data.pop3.enabled || loading}
                    InputProps={{
                      endAdornment: (
                        <InputAdornment position="end">
                          <IconButton onClick={() => setShowPop3Pass((p) => !p)} edge="end" aria-label="toggle password">
                            {showPop3Pass ? <VisibilityOffRoundedIcon /> : <VisibilityRoundedIcon />}
                          </IconButton>
                        </InputAdornment>
                      ),
                    }}
                  />

                  <TextField
                    size="small"
                    label="Timeout (segundos)"
                    type="number"
                    value={data.pop3.timeoutSeconds}
                    onChange={(e) => patchPop3("timeoutSeconds", clampInt(e.target.value, 1, 120, DEFAULTS.pop3.timeoutSeconds))}
                    helperText="Recomendado: 10-30"
                    disabled={!data.pop3.enabled || loading}
                  />

                  <TextField size="small" label="Notas" value={data.pop3.notes} onChange={(e) => patchPop3("notes", e.target.value)} multiline minRows={isXs ? 4 : 3} disabled={loading} />
                </Stack>
              </Box>

              <Box sx={{ flex: 1 }}>
                <Alert severity="info">
                  POP3 es para <b>recibir</b> correos. Si lo que quieres es <b>enviar</b>, usa la pestaña SMTP.
                </Alert>
              </Box>
            </Stack>
          </TabPanel>

          {/* SMTP */}
          <TabPanel value={tab} index={1}>
            <Stack direction={{ xs: "column", md: "row" }} gap={2.5}>
              <Box sx={{ flex: 1 }}>
                <Stack direction="row" alignItems="center" justifyContent="space-between" mb={1}>
                  <Typography fontWeight={900}>Servidor SMTP (Envíos)</Typography>
                  <Chip size="small" label={data.smtp.enabled ? "Activo" : "Inactivo"} color={data.smtp.enabled ? "success" : "default"} variant="outlined" />
                </Stack>

                <FormControlLabel
                  control={<Switch checked={data.smtp.enabled} onChange={(_, v) => patchSmtp("enabled", v)} />}
                  label="Habilitar SMTP (envío)"
                />

                <Divider sx={{ my: 2 }} />

                <Stack gap={1.2}>
                  <TextField
                    size="small"
                    label="SMTP Host"
                    placeholder="smtp.tudominio.com"
                    value={data.smtp.host}
                    onChange={(e) => patchSmtp("host", e.target.value)}
                    error={!!smtpErrors.host}
                    helperText={smtpErrors.host || "Ej: smtp.gmail.com / smtp.office365.com / smtp.tudominio.com"}
                    disabled={!data.smtp.enabled || loading}
                  />

                  <TextField
                    size="small"
                    label="SMTP Puerto"
                    type="number"
                    value={data.smtp.port}
                    onChange={(e) => patchSmtp("port", clampInt(e.target.value, 1, 65535, DEFAULTS.smtp.port))}
                    error={!!smtpErrors.port}
                    helperText={smtpErrors.port || "Común: 587 (STARTTLS) o 465 (SSL/TLS)"}
                    disabled={!data.smtp.enabled || loading}
                  />

                  <TextField
                    size="small"
                    label="Seguridad"
                    select
                    value={data.smtp.security}
                    onChange={(e) => patchSmtp("security", e.target.value as SecurityMode)}
                    disabled={!data.smtp.enabled || loading}
                    helperText="587 suele ser STARTTLS, 465 suele ser SSL/TLS"
                  >
                    <MenuItem value="STARTTLS">STARTTLS</MenuItem>
                    <MenuItem value="SSL_TLS">SSL/TLS</MenuItem>
                    <MenuItem value="NONE">Ninguna</MenuItem>
                  </TextField>

                  <TextField
                    size="small"
                    label="Usuario SMTP"
                    placeholder="correo@tudominio.com"
                    value={data.smtp.username}
                    onChange={(e) => patchSmtp("username", e.target.value)}
                    error={!!smtpErrors.username}
                    helperText={smtpErrors.username || "A veces es el correo completo"}
                    disabled={!data.smtp.enabled || loading}
                  />

                  <TextField
                    size="small"
                    label="Password SMTP"
                    type={showSmtpPass ? "text" : "password"}
                    value={data.smtp.password}
                    onChange={(e) => patchSmtp("password", e.target.value)}
                    error={!!smtpErrors.password}
                    helperText={smtpErrors.password || smtpPassHelper}
                    disabled={!data.smtp.enabled || loading}
                    InputProps={{
                      endAdornment: (
                        <InputAdornment position="end">
                          <IconButton onClick={() => setShowSmtpPass((p) => !p)} edge="end" aria-label="toggle password">
                            {showSmtpPass ? <VisibilityOffRoundedIcon /> : <VisibilityRoundedIcon />}
                          </IconButton>
                        </InputAdornment>
                      ),
                    }}
                  />

                  <TextField
                    size="small"
                    label="Timeout (segundos)"
                    type="number"
                    value={data.smtp.timeoutSeconds}
                    onChange={(e) => patchSmtp("timeoutSeconds", clampInt(e.target.value, 1, 120, DEFAULTS.smtp.timeoutSeconds))}
                    helperText="Recomendado: 10-30"
                    disabled={loading}
                  />
                </Stack>

                <Divider sx={{ my: 2 }} />

                <Typography fontWeight={900} mb={1}>
                  Remitente (From)
                </Typography>

                <Stack gap={1.2}>
                  <TextField size="small" label="From Name" placeholder="Mi Empresa SAC" value={data.smtp.fromName} onChange={(e) => patchSmtp("fromName", e.target.value)} disabled={loading} />

                  <TextField
                    size="small"
                    label="From Email"
                    placeholder="facturacion@tudominio.com"
                    value={data.smtp.fromEmail}
                    onChange={(e) => patchSmtp("fromEmail", e.target.value)}
                    error={!!smtpErrors.fromEmail}
                    helperText={smtpErrors.fromEmail || "Debe coincidir con la cuenta o dominio permitido por SMTP"}
                    disabled={loading}
                  />

                  <TextField
                    size="small"
                    label="Reply-To (opcional)"
                    placeholder="soporte@tudominio.com"
                    value={data.smtp.replyTo}
                    onChange={(e) => patchSmtp("replyTo", e.target.value)}
                    error={!!smtpErrors.replyTo}
                    helperText={smtpErrors.replyTo || "Opcional"}
                    disabled={loading}
                  />

                  <TextField
                    size="small"
                    label="Enviar prueba a (testTo)"
                    placeholder="tu-correo@ejemplo.com"
                    value={data.smtp.testTo}
                    onChange={(e) => patchSmtp("testTo", e.target.value)}
                    error={!!smtpErrors.testTo}
                    helperText={smtpErrors.testTo || "Solo UI"}
                    disabled={loading}
                  />

                  <TextField size="small" label="Notas" value={data.smtp.notes} onChange={(e) => patchSmtp("notes", e.target.value)} multiline minRows={isXs ? 4 : 3} disabled={loading} />
                </Stack>
              </Box>

              <Box sx={{ flex: 1 }}>
                <Alert severity="info" sx={{ mt: 2 }}>
                  Prueba SMTP:
                  <br />
                  <b>POST /api/email-settings/test-smtp</b>
                </Alert>
              </Box>
            </Stack>
          </TabPanel>

          {/* PLANTILLAS */}
          <TabPanel value={tab} index={2}>
            <Stack direction={{ xs: "column", md: "row" }} gap={2.5}>
              <Box sx={{ flex: 1 }}>
                <Stack direction="row" alignItems="center" justifyContent="space-between" mb={1}>
                  <Typography fontWeight={900}>Plantillas y reglas</Typography>
                  <Chip size="small" label={tpl.enabled ? "Activo" : "Inactivo"} color={tpl.enabled ? "success" : "default"} variant="outlined" />
                </Stack>

                <FormControlLabel
                  control={<Switch checked={tpl.enabled} onChange={(_, v) => patchTpl("enabled", v)} />}
                  label="Habilitar recordatorios automáticos"
                />

                <Divider sx={{ my: 2 }} />

                <Stack gap={1.2}>
                  <Stack direction={{ xs: "column", sm: "row" }} gap={1.2}>
                    <TextField
                      size="small"
                      label="Próximo a vencer (días)"
                      type="number"
                      value={tpl.soonDays}
                      onChange={(e) => patchTpl("soonDays", clampInt(e.target.value, 1, 60, 7))}
                      error={!!tplErrors.soonDays}
                      helperText={tplErrors.soonDays || "Ej: 7 => envía cuando faltan 1..7 días"}
                      disabled={tplLoading}
                      fullWidth
                    />

                    <TextField
                      size="small"
                      label="Repetir Próximo (cada N días)"
                      type="number"
                      value={tpl.soonRepeatDays}
                      onChange={(e) => patchTpl("soonRepeatDays", clampInt(e.target.value, 1, 60, 7))}
                      error={!!tplErrors.soonRepeatDays}
                      helperText={tplErrors.soonRepeatDays || "Cooldown para evitar spam"}
                      disabled={tplLoading}
                      fullWidth
                    />
                  </Stack>

                  <FormControlLabel
                    control={<Switch checked={tpl.sendOverdue} onChange={(_, v) => patchTpl("sendOverdue", v)} />}
                    label="Enviar también Vencidos"
                  />

                  <TextField
                    size="small"
                    label="Repetir Vencido (cada N días)"
                    type="number"
                    value={tpl.overdueRepeatDays}
                    onChange={(e) => patchTpl("overdueRepeatDays", clampInt(e.target.value, 1, 60, 3))}
                    error={!!tplErrors.overdueRepeatDays}
                    helperText={tplErrors.overdueRepeatDays || "Ej: 3 => reenviar vencidos cada 3 días"}
                    disabled={tplLoading || !tpl.sendOverdue}
                  />

                  <TextField
                    size="small"
                    label="Nombre de empresa ({{empresa}})"
                    value={tpl.companyName}
                    onChange={(e) => patchTpl("companyName", e.target.value)}
                    error={!!tplErrors.companyName}
                    helperText={tplErrors.companyName || "Se usa en el From y en la plantilla"}
                    disabled={tplLoading}
                  />
                  <TextField
                    size="small"
                    label="Copiar (CC) a (opcional)"
                    placeholder="cc1@empresa.com, cc2@empresa.com"
                    value={tpl.ccEmails ?? ""}
                    onChange={(e) => patchTpl("ccEmails", e.target.value)}
                    helperText="Separa múltiples correos con coma"
                    disabled={tplLoading}
                  />

                  <TextField
                    size="small"
                    label="Copia oculta (BCC) (opcional)"
                    placeholder="bcc@empresa.com"
                    value={tpl.bccEmails ?? ""}
                    onChange={(e) => patchTpl("bccEmails", e.target.value)}
                    helperText="Separa múltiples correos con coma"
                    disabled={tplLoading}
                  />
                  <Divider sx={{ my: 1 }} />

                  <Typography fontWeight={900}>Horario de envío automático</Typography>

                  <Stack direction={{ xs: "column", sm: "row" }} gap={1.2}>
                    <TextField
                      size="small"
                      label="Hora (0-23)"
                      type="number"
                      value={tpl.sendHour}
                      onChange={(e) => patchTpl("sendHour", clampInt(e.target.value, 0, 23, 6))}
                      error={!!tplErrors.sendHour}
                      helperText={tplErrors.sendHour || "Ej: 6 => 6 AM"}
                      disabled={tplLoading}
                      fullWidth
                      inputProps={{ min: 0, max: 23 }}
                    />

                    <TextField
                      size="small"
                      label="Minuto (0-59)"
                      type="number"
                      value={tpl.sendMinute}
                      onChange={(e) => patchTpl("sendMinute", clampInt(e.target.value, 0, 59, 0))}
                      error={!!tplErrors.sendMinute}
                      helperText={tplErrors.sendMinute || "Ej: 0 => en punto"}
                      disabled={tplLoading}
                      fullWidth
                      inputProps={{ min: 0, max: 59 }}
                    />
                  </Stack>

                  <Divider sx={{ my: 1 }} />

                  <Typography fontWeight={900}>Próximo a vencer</Typography>

                  <TextField
                    size="small"
                    label="Asunto (Próximo)"
                    value={tpl.subjectSoon}
                    onChange={(e) => patchTpl("subjectSoon", e.target.value)}
                    error={!!tplErrors.subjectSoon}
                    helperText={tplErrors.subjectSoon || "Puedes usar {{cliente}}, {{doc}}, {{vencimiento}}"}
                    disabled={tplLoading}
                  />

                  <TextField
                    size="small"
                    label="Cuerpo (Texto) Próximo"
                    value={tpl.bodyTextSoon}
                    onChange={(e) => patchTpl("bodyTextSoon", e.target.value)}
                    error={!!tplErrors.bodyTextSoon}
                    helperText={tplErrors.bodyTextSoon || "Se envía como texto plano"}
                    disabled={tplLoading}
                    multiline
                    minRows={6}
                  />

                  <TextField
                    size="small"
                    label="Cuerpo (HTML) Próximo (opcional)"
                    value={tpl.bodyHtmlSoon ?? ""}
                    onChange={(e) => patchTpl("bodyHtmlSoon", e.target.value)}
                    helperText="Si lo llenas, el correo tendrá versión HTML también"
                    disabled={tplLoading}
                    multiline
                    minRows={4}
                  />

                  <Divider sx={{ my: 1 }} />

                  <Typography fontWeight={900}>Vencido</Typography>

                  <TextField
                    size="small"
                    label="Asunto (Vencido)"
                    value={tpl.subjectOverdue}
                    onChange={(e) => patchTpl("subjectOverdue", e.target.value)}
                    error={!!tplErrors.subjectOverdue}
                    helperText={tplErrors.subjectOverdue || "Puedes usar {{cliente}}, {{doc}}, {{vencimiento}}"}
                    disabled={tplLoading}
                  />

                  <TextField
                    size="small"
                    label="Cuerpo (Texto) Vencido"
                    value={tpl.bodyTextOverdue}
                    onChange={(e) => patchTpl("bodyTextOverdue", e.target.value)}
                    error={!!tplErrors.bodyTextOverdue}
                    helperText={tplErrors.bodyTextOverdue || "Se envía como texto plano"}
                    disabled={tplLoading}
                    multiline
                    minRows={6}
                  />

                  <TextField
                    size="small"
                    label="Cuerpo (HTML) Vencido (opcional)"
                    value={tpl.bodyHtmlOverdue ?? ""}
                    onChange={(e) => patchTpl("bodyHtmlOverdue", e.target.value)}
                    helperText="Si lo llenas, el correo tendrá versión HTML también"
                    disabled={tplLoading}
                    multiline
                    minRows={4}
                  />
                </Stack>
              </Box>

              <Box sx={{ flex: 1 }}>
                {/* ✅ NUEVO: Hora / Próximo envío automático */}
                <Paper variant="outlined" sx={{ p: 1.5, borderRadius: 2 }}>
                  <Stack direction="row" alignItems="center" justifyContent="space-between" gap={1}>
                    <Typography fontWeight={900}>Envío automático</Typography>
                    <Button
                      size="small"
                      variant="text"
                      startIcon={<RefreshRoundedIcon />}
                      onClick={loadSchedule}
                      disabled={scheduleLoading}
                    >
                      {scheduleLoading ? "Actualizando..." : "Refrescar"}
                    </Button>
                  </Stack>

                  {schedule ? (
                    <Stack gap={0.6} sx={{ mt: 1 }}>
                      <Typography variant="body2">
                        <b>Estado:</b> {schedule.running ? "🟢 Corriendo" : "🔴 Detenido"}
                      </Typography>
                      <Typography variant="body2">
                        <b>Intervalo:</b> cada {schedule.intervalMinutes} min
                      </Typography>
                      <Typography variant="body2">
                        <b>Zona horaria:</b> {schedule.timezone || "America/Lima"}
                      </Typography>
                      {schedule.dailyAt ? (
                        <Typography variant="body2">
                          <b>Hora diaria:</b> {schedule.dailyAt}
                        </Typography>
                      ) : null}
                      <Typography variant="body2">
                        <b>Próximo envío:</b> {formatNextRun(schedule.nextRun, schedule.timezone || "America/Lima")}
                      </Typography>
                    </Stack>
                  ) : (
                    <Alert severity="warning" sx={{ mt: 1 }}>
                      No pude leer el schedule. Asegúrate de tener <b>GET /api/reminders/schedule</b>.
                    </Alert>
                  )}
                </Paper>

                <Alert severity="info" sx={{ mt: 2 }}>
                  <b>Variables disponibles</b>:
                  <br />• {"{{cliente}}"} • {"{{doc}}"} • {"{{vencimiento}}"}
                  <br />• {"{{importe}}"} • {"{{saldo}}"} • {"{{moneda}}"}
                  <br />• {"{{banco}}"} • {"{{empresa}}"} • {"{{dias}}"}
                </Alert>

                <Divider sx={{ my: 2 }} />

                <Typography fontWeight={900} mb={1}>
                  Preview (usa un AR real)
                </Typography>

                <Stack direction={{ xs: "column", sm: "row" }} gap={1.2} alignItems="center">
                  <TextField
                    size="small"
                    label="AccountReceivable ID"
                    value={previewARId}
                    onChange={(e) => setPreviewARId(e.target.value)}
                    placeholder="Ej: 123"
                    fullWidth
                    disabled={tplLoading}
                  />
                  <TextField
                    size="small"
                    label="Tipo"
                    select
                    value={previewType}
                    onChange={(e) => setPreviewType(e.target.value as any)}
                    sx={{ minWidth: 160 }}
                    disabled={tplLoading}
                  >
                    <MenuItem value="SOON">SOON</MenuItem>
                    <MenuItem value="OVERDUE">OVERDUE</MenuItem>
                  </TextField>
                </Stack>

                {preview ? (
                  <Paper variant="outlined" sx={{ mt: 2, p: 1.5, borderRadius: 2 }}>
                    <Typography variant="subtitle2" fontWeight={900}>
                      Para:
                    </Typography>
                    <Typography variant="body2" sx={{ mb: 1 }}>
                      {(preview.to || []).join(", ") || "(sin emails en cliente)"}
                    </Typography>

                    <Typography variant="subtitle2" fontWeight={900}>
                      Asunto:
                    </Typography>
                    <Typography variant="body2" sx={{ mb: 1 }}>
                      {preview.subject}
                    </Typography>

                    <Typography variant="subtitle2" fontWeight={900}>
                      Texto:
                    </Typography>
                    <Box component="pre" sx={{ m: 0, whiteSpace: "pre-wrap", fontSize: 12 }}>
                      {preview.text}
                    </Box>

                    {preview.html ? (
                      <>
                        <Divider sx={{ my: 1.5 }} />
                        <Typography variant="subtitle2" fontWeight={900}>
                          HTML (raw):
                        </Typography>
                        <Box component="pre" sx={{ m: 0, whiteSpace: "pre-wrap", fontSize: 12 }}>
                          {preview.html}
                        </Box>
                      </>
                    ) : null}
                  </Paper>
                ) : (
                  <Alert severity="warning" sx={{ mt: 2 }}>
                    Aún no hay preview. Coloca un AR ID y presiona <b>Preview</b>.
                  </Alert>
                )}
              </Box>
            </Stack>
          </TabPanel>
        </CardContent>
      </Card>
    </Box>
  );
}