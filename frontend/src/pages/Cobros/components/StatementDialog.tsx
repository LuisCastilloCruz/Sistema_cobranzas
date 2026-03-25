import { useEffect, useMemo, useState } from "react";
import {
    Alert,
    Autocomplete,
    Button,
    Chip,
    CircularProgress,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    Stack,
    TextField,
    Typography,
    Divider,
    Box,
    IconButton,
    Tooltip,
} from "@mui/material";

import EmailOutlinedIcon from "@mui/icons-material/EmailOutlined";
import WhatsAppIcon from "@mui/icons-material/WhatsApp";

import { fetchClients, getStatementPreview, sendStatementEmail } from "../api";

type ClientOption = {
    id: number;
    ruc: string;
    nombre: string;
    email?: string | null;
    phone?: string | null;
    summary?: {
        pagado?: number;
        vencido?: number;
        por_vencer?: number;
        vigente?: number;
        anulado?: number;
        total_saldo?: number;
        count?: number;
    };
};

type PreviewItem = {
    id?: number;
    nro_unico?: string | null;
    nro_letra_factura?: string | null;
    banco?: string | null;
    condicion?: string | null;
    vencimiento?: string | null;
    moneda?: string | null;
    importe?: number | null;
    saldo?: number | null;
    estado?: string | null;
    observaciones?: string | null;
};

type PreviewData = {
    client?: {
        id: number;
        ruc?: string;
        razon_social?: string;
        email?: string;
        phone?: string | null;
    };
    summary?: {
        pagado?: number;
        vencido?: number;
        por_vencer?: number;
        vigente?: number;
        anulado?: number;
        total_saldo?: number;
        count?: number;
    };
    send_control?: {
        year: number;
        month: number;
        already_sent_this_month: boolean;
        sent_this_month_at?: string | null;
        last_sent_at?: string | null;
        last_to_email?: string | null;
        last_subject?: string | null;
        last_forced?: boolean;
    };
    items?: PreviewItem[];
};

const BLOCKED_OBS_FULL = "CANCELA EN 8VO DIA. DEBEMOS PAGAR NOSOTROS";

function formatDateTime(value?: string | null) {
    if (!value) return "-";
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return value;
    return d.toLocaleString();
}

function money(value: number | undefined | null) {
    return Number(value || 0).toFixed(2);
}

function normalizePhone(phone?: string | null) {
    if (!phone) return "";

    let digits = String(phone).replace(/\D/g, "");

    if (digits.length === 9) {
        digits = `51${digits}`;
    }

    if (digits.length === 11 && digits.startsWith("51")) {
        return digits;
    }

    return digits;
}

function hasValidWhatsapp(phone?: string | null) {
    const digits = normalizePhone(phone);
    return digits.length === 11 && digits.startsWith("51");
}

function normalizeObs(value?: string | null) {
    return String(value || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/\s+/g, " ")
        .trim()
        .toUpperCase();
}

function isBlockedObsFull(value?: string | null) {
    return normalizeObs(value) === normalizeObs(BLOCKED_OBS_FULL);
}

function buildWhatsappText(previewData: PreviewData, fallbackName: string) {
    const clientName =
        previewData?.client?.razon_social ||
        fallbackName ||
        "Cliente";

    const clientRuc = previewData?.client?.ruc || "-";
    const summary = previewData?.summary || {};
    const items = Array.isArray(previewData?.items) ? previewData.items : [];

    const blockedItems = items.filter((it) => isBlockedObsFull(it.observaciones));
    const blockedSaldo = blockedItems.reduce((acc, it) => acc + Number(it.saldo || 0), 0);
    const netoSaldo = Number(summary.total_saldo || 0) - blockedSaldo;

    const lines: string[] = [
        `Hola ${clientName}, te compartimos tu estado de cuenta.`,
        "",
        `RUC: ${clientRuc}`,
        "",
        "RESUMEN",
        `Total saldo: S/ ${money(summary.total_saldo)}`,
        `Vencido: S/ ${money(summary.vencido)}`,
        `Por vencer: S/ ${money(summary.por_vencer)}`,
        `Vigente: S/ ${money(summary.vigente)}`,
        `Pagado: S/ ${money(summary.pagado)}`,
        `Obs. bloqueada "${BLOCKED_OBS_FULL}": S/ ${money(blockedSaldo)}`,
        `Saldo neto sin bloqueados: S/ ${money(netoSaldo)}`,
        `Documentos: ${summary.count || 0}`,
    ];

    if (items.length > 0) {
        lines.push("", "DETALLE");

        items.forEach((it, index) => {
            lines.push(
                `${index + 1}. ${it.nro_letra_factura || "-"} | ${it.nro_unico || "-"}`,
                `   Banco: ${it.banco || "-"} | Vence: ${it.vencimiento || "-"} | Estado: ${it.estado || "-"}`,
                `   Importe: S/ ${money(it.importe)} | Saldo: S/ ${money(it.saldo)}`
            );
        });
    }

    return lines.join("\n");
}

export default function StatementDialog({
    open,
    onClose,
}: {
    open: boolean;
    onClose: () => void;
}) {
    const [query, setQuery] = useState("");
    const [clients, setClients] = useState<ClientOption[]>([]);
    const [clientId, setClientId] = useState<number | "">("");
    const [selectedClient, setSelectedClient] = useState<ClientOption | null>(null);

    const [loadingClients, setLoadingClients] = useState(false);
    const [loadingPreview, setLoadingPreview] = useState(false);
    const [sending, setSending] = useState(false);
    const [sendingWhatsappId, setSendingWhatsappId] = useState<number | null>(null);

    const [msg, setMsg] = useState("");
    const [msgType, setMsgType] = useState<"success" | "error" | "info">("info");
    const [preview, setPreview] = useState<PreviewData | null>(null);

    async function loadClients(search: string = "") {
        setLoadingClients(true);
        try {
            const arr = await fetchClients(search);
            setClients(Array.isArray(arr) ? arr : []);
        } catch {
            setClients([]);
        } finally {
            setLoadingClients(false);
        }
    }

    useEffect(() => {
        if (!open) return;
        loadClients("");
    }, [open]);

    useEffect(() => {
        if (!open) return;

        const t = setTimeout(() => {
            loadClients(query);
        }, 300);

        return () => clearTimeout(t);
    }, [query, open]);

    useEffect(() => {
        if (!open) {
            setQuery("");
            setClients([]);
            setClientId("");
            setSelectedClient(null);
            setLoadingClients(false);
            setLoadingPreview(false);
            setSending(false);
            setSendingWhatsappId(null);
            setMsg("");
            setMsgType("info");
            setPreview(null);
        }
    }, [open]);

    async function handlePreview(targetClientId?: number) {
        const id = Number(targetClientId ?? clientId);
        if (!id) return;

        setLoadingPreview(true);
        setMsg("");

        try {
            const data = await getStatementPreview(id);
            setPreview(data);
        } catch (e: any) {
            setMsg(e?.response?.data?.detail ?? e?.message ?? "Error cargando preview");
            setMsgType("error");
            setPreview(null);
        } finally {
            setLoadingPreview(false);
        }
    }

    async function handleClientChange(option: ClientOption | null) {
        setSelectedClient(option);
        setClientId(option?.id ?? "");
        setPreview(null);
        setMsg("");

        if (option?.id) {
            await handlePreview(option.id);
        }
    }

    async function handleSend(force: boolean = false, customClientId?: number) {
        const id = Number(customClientId ?? clientId);
        if (!id) return;

        setSending(true);
        setMsg("");

        try {
            const res = await sendStatementEmail(id, force);
            setMsg(res?.message ?? (force ? "Correo reenviado" : "Correo enviado"));
            setMsgType("success");
            await handlePreview(id);
        } catch (e: any) {
            setMsg(e?.response?.data?.detail ?? e?.message ?? "Error enviando correo");
            setMsgType("error");
        } finally {
            setSending(false);
        }
    }

    async function handleWhatsapp(option: ClientOption) {
        const phone = normalizePhone(option.phone);

        if (!hasValidWhatsapp(option.phone)) {
            setMsg(`El cliente "${option.nombre}" no tiene un celular válido para WhatsApp.`);
            setMsgType("error");
            return;
        }

        try {
            setSendingWhatsappId(option.id);
            setMsg("");

            const previewData = await getStatementPreview(option.id);
            const text = buildWhatsappText(previewData, option.nombre);

            const url = `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
            window.open(url, "_blank");
        } catch (e: any) {
            setMsg(e?.response?.data?.detail ?? e?.message ?? "No se pudo generar el detalle para WhatsApp");
            setMsgType("error");
        } finally {
            setSendingWhatsappId(null);
        }
    }

    const sendControl = preview?.send_control;
    const alreadySent = !!sendControl?.already_sent_this_month;
    const sendButtonLabel = alreadySent ? "Reenviar" : "Enviar correo";

    const selectedClientLabel = useMemo(() => {
        const found = clients.find((c) => c.id === Number(clientId)) || selectedClient;
        if (!found) return "";
        return `${found.nombre}${found.ruc ? ` - ${found.ruc}` : ""}`;
    }, [clients, clientId, selectedClient]);

    const blockedStats = useMemo(() => {
        const items = Array.isArray(preview?.items) ? preview!.items! : [];

        const blockedItems = items.filter((it) => isBlockedObsFull(it.observaciones));
        const blockedSaldo = blockedItems.reduce((acc, it) => acc + Number(it.saldo || 0), 0);
        const blockedImporte = blockedItems.reduce((acc, it) => acc + Number(it.importe || 0), 0);
        const totalSaldo = Number(preview?.summary?.total_saldo || 0);
        const netoSaldo = totalSaldo - blockedSaldo;

        return {
            blockedCount: blockedItems.length,
            blockedSaldo,
            blockedImporte,
            netoSaldo,
        };
    }, [preview]);

    return (
        <Dialog
            open={open}
            onClose={onClose}
            fullWidth
            maxWidth="md"
            PaperProps={{
                sx: {
                    minHeight: 560,
                },
            }}
        >
            <DialogTitle>Estado de cuenta</DialogTitle>

            <DialogContent dividers>
                <Stack gap={2}>
                    {msg ? <Alert severity={msgType}>{msg}</Alert> : null}

                    <Autocomplete
                        options={clients}
                        loading={loadingClients}
                        value={selectedClient}
                        inputValue={query}
                        openOnFocus
                        autoHighlight
                        clearOnBlur={false}
                        blurOnSelect={false}
                        selectOnFocus={false}
                        filterOptions={(x) => x}
                        onChange={(_, value) => handleClientChange(value)}
                        onInputChange={(_, value, reason) => {
                            if (reason === "input" || reason === "clear") {
                                setQuery(value);
                            }
                        }}
                        getOptionLabel={(option) =>
                            `${option.nombre}${option.ruc ? ` - ${option.ruc}` : ""}`
                        }
                        isOptionEqualToValue={(option, value) => option.id === value.id}
                        noOptionsText={loadingClients ? "Cargando..." : "Sin resultados"}
                        loadingText="Cargando clientes..."
                        ListboxProps={{
                            style: {
                                maxHeight: 720,
                            },
                        }}
                        renderInput={(params) => (
                            <TextField
                                {...params}
                                size="small"
                                label="Buscar cliente"
                                placeholder="Escribe razón social o RUC"
                                helperText={
                                    loadingClients
                                        ? "Buscando clientes..."
                                        : "Puedes escribir o seleccionar de la lista"
                                }
                            />
                        )}
                        renderOption={(props, option) => (
                            <Box
                                component="li"
                                {...props}
                                key={option.id}
                                sx={{
                                    display: "flex",
                                    flexDirection: "column",
                                    alignItems: "stretch",
                                    py: 1.2,
                                    px: 1,
                                    gap: 0.8,
                                }}
                            >
                                <Box
                                    sx={{
                                        display: "flex",
                                        alignItems: "flex-start",
                                        justifyContent: "space-between",
                                        gap: 1,
                                        width: "100%",
                                    }}
                                >
                                    <Box sx={{ minWidth: 0, flex: 1 }}>
                                        <Typography
                                            variant="body1"
                                            fontWeight={600}
                                            sx={{
                                                lineHeight: 1.25,
                                                wordBreak: "break-word",
                                            }}
                                        >
                                            {option.nombre}
                                            {option.ruc ? ` - ${option.ruc}` : ""}
                                        </Typography>
                                    </Box>

                                    <Stack direction="row" spacing={0.5} sx={{ flexShrink: 0 }}>
                                        <Tooltip title={option.email ? "Enviar correo" : "Sin correo"}>
                                            <span>
                                                <IconButton
                                                    size="small"
                                                    color="primary"
                                                    disabled={!option.email}
                                                    onClick={(e) => {
                                                        e.preventDefault();
                                                        e.stopPropagation();
                                                        handleClientChange(option).then(() => {
                                                            handleSend(false, option.id);
                                                        });
                                                    }}
                                                >
                                                    <EmailOutlinedIcon fontSize="small" />
                                                </IconButton>
                                            </span>
                                        </Tooltip>

                                        <Tooltip title={hasValidWhatsapp(option.phone) ? "Enviar WhatsApp" : "Sin número válido"}>
                                            <span>
                                                <IconButton
                                                    size="small"
                                                    color="success"
                                                    disabled={!hasValidWhatsapp(option.phone) || sendingWhatsappId === option.id}
                                                    onClick={(e) => {
                                                        e.preventDefault();
                                                        e.stopPropagation();
                                                        handleWhatsapp(option);
                                                    }}
                                                >
                                                    {sendingWhatsappId === option.id ? (
                                                        <CircularProgress size={16} color="inherit" />
                                                    ) : (
                                                        <WhatsAppIcon fontSize="small" />
                                                    )}
                                                </IconButton>
                                            </span>
                                        </Tooltip>
                                    </Stack>
                                </Box>

                                <Typography
                                    variant="caption"
                                    color="text.secondary"
                                    sx={{
                                        display: "block",
                                        lineHeight: 1.45,
                                        wordBreak: "break-word",
                                    }}
                                >
                                    Total saldo: <b>S/ {money(option.summary?.total_saldo)}</b> · Vencido:{" "}
                                    <b>S/ {money(option.summary?.vencido)}</b> · Por vencer:{" "}
                                    <b>S/ {money(option.summary?.por_vencer)}</b> · Vigente:{" "}
                                    <b>S/ {money(option.summary?.vigente)}</b> · Pagado:{" "}
                                    <b>S/ {money(option.summary?.pagado)}</b>
                                </Typography>

                                <Divider sx={{ mt: 0.5 }} />
                            </Box>
                        )}
                    />

                    <Stack direction="row" gap={1} flexWrap="wrap">
                        <Button
                            variant="outlined"
                            onClick={() => handlePreview()}
                            disabled={!clientId || loadingPreview}
                        >
                            {loadingPreview ? <CircularProgress size={18} /> : "Actualizar preview"}
                        </Button>

                        <Button
                            variant="contained"
                            color={alreadySent ? "warning" : "primary"}
                            onClick={() => handleSend(alreadySent)}
                            disabled={!clientId || sending || loadingPreview}
                        >
                            {sending ? (
                                <CircularProgress size={18} color="inherit" />
                            ) : (
                                sendButtonLabel
                            )}
                        </Button>
                    </Stack>

                    {clientId ? (
                        <Box
                            sx={{
                                p: 2,
                                border: "1px solid",
                                borderColor: "divider",
                                borderRadius: 2,
                                bgcolor: "background.paper",
                            }}
                        >
                            <Stack gap={1}>
                                <Typography variant="subtitle2" color="text.secondary">
                                    Cliente seleccionado
                                </Typography>
                                <Typography variant="body1" fontWeight={700}>
                                    {preview?.client?.razon_social || selectedClientLabel || "-"}
                                </Typography>
                                <Typography variant="body2">
                                    RUC: {preview?.client?.ruc || "-"}
                                </Typography>
                                <Typography variant="body2">
                                    Correo: {preview?.client?.email || selectedClient?.email || "-"}
                                </Typography>
                                <Typography variant="body2">
                                    Celular: {preview?.client?.phone || selectedClient?.phone || "-"}
                                </Typography>
                            </Stack>
                        </Box>
                    ) : null}

                    {preview ? (
                        <>
                            <Box
                                sx={{
                                    p: 2,
                                    border: "1px solid",
                                    borderColor: alreadySent ? "warning.main" : "success.main",
                                    borderRadius: 2,
                                    bgcolor: alreadySent ? "warning.50" : "success.50",
                                }}
                            >
                                <Stack gap={1}>
                                    <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
                                        <Typography variant="subtitle1" fontWeight={800}>
                                            Control de envío
                                        </Typography>
                                        <Chip
                                            size="small"
                                            color={alreadySent ? "warning" : "success"}
                                            label={alreadySent ? "Ya enviado este mes" : "No enviado este mes"}
                                        />
                                    </Stack>

                                    <Typography variant="body2">
                                        Último envío: <b>{formatDateTime(sendControl?.last_sent_at)}</b>
                                    </Typography>

                                    <Typography variant="body2">
                                        Envío de este mes: <b>{formatDateTime(sendControl?.sent_this_month_at)}</b>
                                    </Typography>
                                </Stack>
                            </Box>

                            <Divider />

                            <Stack gap={1.2}>
                                <Typography variant="h6" fontWeight={800}>
                                    {preview?.client?.razon_social}
                                </Typography>

                                <Alert severity="info">
                                    Total saldo: <b>S/ {money(preview?.summary?.total_saldo)}</b> · Vencido:{" "}
                                    <b>S/ {money(preview?.summary?.vencido)}</b> · Por vencer:{" "}
                                    <b>S/ {money(preview?.summary?.por_vencer)}</b> · Vigente:{" "}
                                    <b>S/ {money(preview?.summary?.vigente)}</b> · Pagado:{" "}
                                    <b>S/ {money(preview?.summary?.pagado)}</b>
                                </Alert>

                                <Alert severity="warning">
                                    Obs bloqueada exacta: <b>{BLOCKED_OBS_FULL}</b> · Documentos:{" "}
                                    <b>{blockedStats.blockedCount}</b> · Saldo bloqueado:{" "}
                                    <b>S/ {money(blockedStats.blockedSaldo)}</b> · Saldo neto restante:{" "}
                                    <b>S/ {money(blockedStats.netoSaldo)}</b>
                                </Alert>

                                <Typography variant="body2">
                                    Documentos encontrados: <b>{preview?.summary?.count || 0}</b>
                                </Typography>
                            </Stack>
                        </>
                    ) : loadingPreview ? (
                        <Stack alignItems="center" py={4}>
                            <CircularProgress />
                        </Stack>
                    ) : null}
                </Stack>
            </DialogContent>

            <DialogActions>
                <Button onClick={onClose}>Cerrar</Button>
            </DialogActions>
        </Dialog>
    );
}