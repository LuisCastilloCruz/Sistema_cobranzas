import React from "react";
import {
    Alert,
    Box,
    Chip,
    Divider,
    IconButton,
    LinearProgress,
    Paper,
    Popover,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    Typography,
} from "@mui/material";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import EmailRoundedIcon from "@mui/icons-material/EmailRounded";
import WhatsAppIcon from "@mui/icons-material/WhatsApp";
import type { DrilldownResponse, Metric } from "../types";
import { fmtMoney, metricTitle } from "../utils";

export default function DrilldownPopover({
    open,
    anchorEl,
    metric,
    drill,
    drillLoading,
    drillError,
    onClose,
    drillSumShown,
    sendingId,
    sendOk,
    sendFail,
    onWhatsApp,
    onSendEmail,
}: {
    open: boolean;
    anchorEl: HTMLElement | null;
    metric: Metric | null;
    drill: DrilldownResponse | null;
    drillLoading: boolean;
    drillError: string | null;
    onClose: () => void;
    drillSumShown: number;
    sendingId: number | null;
    sendOk: string | null;
    sendFail: string | null;
    onWhatsApp: (it: any) => void;
    onSendEmail: (it: any) => Promise<void>;
}) {
    return (
        <Popover
            open={open}
            anchorEl={anchorEl}
            onClose={onClose}
            anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
            transformOrigin={{ vertical: "top", horizontal: "left" }}
            PaperProps={{
                sx: {
                    width: { xs: "96vw", sm: 820 },
                    maxWidth: "96vw",
                    borderRadius: 3,
                    overflow: "hidden",
                },
            }}
        >
            <Box sx={{ p: 1.6 }}>
                <Stack direction="row" alignItems="center" justifyContent="space-between" gap={1}>
                    <Box sx={{ minWidth: 0 }}>
                        <Typography fontWeight={950} noWrap>
                            {metric ? metricTitle(metric) : "Detalle"}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                            Lista de documentos que componen el total
                        </Typography>
                    </Box>

                    {metric === "vencenHoy" ? (
                        <Stack direction="row" gap={1} alignItems="center">
                            <Chip size="small" label="Acciones" variant="outlined" />
                        </Stack>
                    ) : null}

                    <IconButton onClick={onClose} size="small">
                        <CloseRoundedIcon />
                    </IconButton>
                </Stack>

                <Divider sx={{ my: 1.2 }} />

                {drillLoading ? <LinearProgress /> : null}

                {drillError ? (
                    <Alert severity="error" variant="outlined" sx={{ borderRadius: 2, mt: 1 }}>
                        {drillError}
                    </Alert>
                ) : null}

                {drill && !drillLoading && !drillError ? (
                    <>
                        <Stack direction={{ xs: "column", sm: "row" }} gap={1} sx={{ mb: 1 }}>
                            <Chip label={`Docs: ${drill.count}`} variant="outlined" />
                            <Chip label={`Total (backend): S/ ${fmtMoney(drill.total)}`} variant="outlined" />
                            <Chip
                                label={`Suma (lista mostrada): S/ ${fmtMoney(drillSumShown)}`}
                                variant="outlined"
                                color={Math.abs(drill.total - drillSumShown) > 0.01 ? "warning" : "default"}
                            />
                            {metric === "vencenHoy" ? (
                                <Chip label="WhatsApp disponible" variant="outlined" color="success" />
                            ) : null}
                        </Stack>

                        <TableContainer component={Paper} variant="outlined" sx={{ borderRadius: 2, maxHeight: 420 }}>
                            <Table size="small" stickyHeader>
                                <TableHead>
                                    <TableRow>
                                        <TableCell>Cliente</TableCell>
                                        <TableCell>Banco</TableCell>
                                        <TableCell>Venc.</TableCell>
                                        <TableCell>Vendedor</TableCell>
                                        <TableCell align="right">
                                            {drill.metric === "recuperadoMes" ? "Importe" : "Saldo"}
                                        </TableCell>
                                        {metric === "vencenHoy" ? <TableCell align="center">Acciones</TableCell> : null}
                                    </TableRow>
                                </TableHead>

                                <TableBody>
                                    {drill.items.map((it) => {
                                        const money =
                                            drill.metric === "recuperadoMes" ? Number(it.importe ?? 0) : Number(it.saldo ?? 0);

                                        return (
                                            <TableRow key={it.id} hover>
                                                <TableCell sx={{ maxWidth: 280 }}>
                                                    <Typography variant="body2" fontWeight={800} noWrap title={it.cliente}>
                                                        {it.cliente}
                                                    </Typography>
                                                    <Typography variant="caption" color="text.secondary">
                                                        #{it.id} · {it.estado ?? "—"}
                                                    </Typography>
                                                </TableCell>

                                                <TableCell>{it.banco ?? "—"}</TableCell>
                                                <TableCell>{it.venc ?? "—"}</TableCell>
                                                <TableCell>{it.vendedor ?? "SIN VENDEDOR"}</TableCell>

                                                <TableCell align="right" sx={{ fontWeight: 900 }}>
                                                    S/ {fmtMoney(money)}
                                                </TableCell>

                                                {metric === "vencenHoy" ? (
                                                    <TableCell align="center" sx={{ whiteSpace: "nowrap" }}>
                                                        <IconButton size="small" aria-label="Enviar WhatsApp" onClick={() => onWhatsApp(it)}>
                                                            <WhatsAppIcon />
                                                        </IconButton>
                                                        <IconButton
                                                            size="small"
                                                            aria-label="Enviar correo"
                                                            disabled={!String(it.cliente_email ?? "").trim() || sendingId === it.id}
                                                            onClick={() => onSendEmail(it)}
                                                        >
                                                            <EmailRoundedIcon />
                                                        </IconButton>
                                                    </TableCell>
                                                ) : null}
                                            </TableRow>
                                        );
                                    })}

                                    {drill.items.length === 0 ? (
                                        <TableRow>
                                            <TableCell colSpan={metric === "vencenHoy" ? 6 : 5}>
                                                <Alert severity="info" variant="outlined" sx={{ borderRadius: 2 }}>
                                                    No hay items para mostrar.
                                                </Alert>
                                            </TableCell>
                                        </TableRow>
                                    ) : null}
                                </TableBody>
                            </Table>
                        </TableContainer>

                        {sendOk ? (
                            <Alert severity="success" variant="outlined" sx={{ borderRadius: 2, mt: 1 }}>
                                {sendOk}
                            </Alert>
                        ) : null}

                        {sendFail ? (
                            <Alert severity="error" variant="outlined" sx={{ borderRadius: 2, mt: 1 }}>
                                {sendFail}
                            </Alert>
                        ) : null}

                        <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: "block" }}>
                            * Si “Total (backend)” y “Suma (lista)” difieren, es porque el backend totaliza todo pero el popup
                            muestra solo el top (limit).
                        </Typography>

                        {metric === "vencenHoy" ? (
                            <Alert severity="info" variant="outlined" sx={{ borderRadius: 2, mt: 1 }}>
                                Si no hay teléfono del vendedor, WhatsApp se abre en modo genérico (solo texto).
                            </Alert>
                        ) : null}
                    </>
                ) : null}
            </Box>
        </Popover>
    );
}