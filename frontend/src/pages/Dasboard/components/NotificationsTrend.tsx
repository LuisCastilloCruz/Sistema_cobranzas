import React from "react";
import {
    Alert,
    Box,
    Button,
    CardContent,
    Chip,
    Divider,
    Stack,
    ToggleButton,
    ToggleButtonGroup,
    Typography,
} from "@mui/material";

import BarChartRoundedIcon from "@mui/icons-material/BarChartRounded";
import NotificationsActiveRoundedIcon from "@mui/icons-material/NotificationsActiveRounded";
import WarningAmberRoundedIcon from "@mui/icons-material/WarningAmberRounded";
import ErrorOutlineRoundedIcon from "@mui/icons-material/ErrorOutlineRounded";
import CalendarTodayRoundedIcon from "@mui/icons-material/CalendarTodayRounded";

import {
    ResponsiveContainer,
    AreaChart,
    Area,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
} from "recharts";

import SoftCard from "./SoftCard";
import CardHeaderRow from "./CardHeaderRow";
import type { Metric, Range } from "../types";
import { fmtMoney } from "../utils";

export default function NotificationsTrend({
    mdDown,
    smDown,
    loading,
    error,
    alerts,
    cashflow,
    range,
    setRange,
    onOpenDrill,
}: {
    mdDown: boolean;
    smDown: boolean;
    loading: boolean;
    error: string | null;
    alerts: { severity: "error" | "warning" | "info"; text: string }[];
    cashflow: { d: string; monto: number; vencido: number }[];
    range: Range;
    setRange: (r: Range) => void;
    onOpenDrill: (m: Metric, el: HTMLElement) => void;
}) {
    const chartMinH = smDown ? 220 : 260;
    const areaAspect = smDown ? 16 / 10 : 16 / 7;

    const alertIcon = (sev: "error" | "warning" | "info") => {
        if (sev === "error") return <ErrorOutlineRoundedIcon />;
        if (sev === "warning") return <WarningAmberRoundedIcon />;
        return <CalendarTodayRoundedIcon />;
    };

    const alertToMetric = (sev: "error" | "warning" | "info"): Metric => {
        if (sev === "error") return "vencidas";
        if (sev === "warning") return "porVencer";
        return "vencenHoy";
    };

    return (
        <Box
            sx={{
                display: "grid",
                gap: 1.6,
                gridTemplateColumns: mdDown ? "1fr" : "minmax(320px, 1fr) minmax(520px, 1.35fr)",
                alignItems: "stretch",
                minWidth: 0,
            }}
        >
            {/* Notificaciones */}
            <SoftCard>
                <CardContent sx={{ p: 2, flex: 1, minWidth: 0 }}>
                    <CardHeaderRow
                        title="Notificaciones"
                        subtitle="Lo más urgente para actuar hoy"
                        icon={<NotificationsActiveRoundedIcon fontSize="small" />}
                        right={<Chip size="small" label={loading ? "CARGANDO" : "LIVE"} color="info" variant="outlined" />}
                    />
                    <Divider sx={{ my: 1.2 }} />

                    <Stack spacing={1}>
                        {alerts.map((a, i) => (
                            <Alert
                                key={i}
                                severity={a.severity}
                                variant="outlined"
                                icon={alertIcon(a.severity)}
                                sx={{
                                    borderRadius: 2,
                                    cursor: "pointer",
                                    "&:hover": { bgcolor: "action.hover" },
                                }}
                                onClick={(e) => onOpenDrill(alertToMetric(a.severity), e.currentTarget as HTMLElement)}
                            >
                                <Stack direction="row" justifyContent="space-between" alignItems="center" gap={1}>
                                    <span>{a.text}</span>
                                    <Chip size="small" label="Ver" variant="outlined" />
                                </Stack>
                            </Alert>
                        ))}

                        {!loading && !error && alerts.length === 0 ? (
                            <Alert severity="success" variant="outlined" sx={{ borderRadius: 2 }}>
                                ✅ Sin alertas por ahora.
                            </Alert>
                        ) : null}
                    </Stack>

                    <Divider sx={{ my: 1.2 }} />

                    <Stack direction="row" gap={1} flexWrap="wrap">
                        <Button size="small" variant="outlined" onClick={(e) => onOpenDrill("vencidas", e.currentTarget as HTMLElement)}>
                            Ver vencidas
                        </Button>
                        <Button size="small" variant="outlined" onClick={(e) => onOpenDrill("porVencer", e.currentTarget as HTMLElement)}>
                            Ver por vencer
                        </Button>
                        <Button size="small" variant="outlined" onClick={(e) => onOpenDrill("vencenHoy", e.currentTarget as HTMLElement)}>
                            Ver vencen hoy
                        </Button>
                        <Button size="small" variant="text">
                            Configurar alertas
                        </Button>
                    </Stack>
                </CardContent>
            </SoftCard>

            {/* Trend */}
            <SoftCard>
                <CardContent sx={{ p: 2, flex: 1, minWidth: 0 }}>
                    <CardHeaderRow
                        title="Tendencia"
                        subtitle={range === "week" ? "Últimos 7 días" : "Últimas 4 semanas"}
                        icon={<BarChartRoundedIcon fontSize="small" />}
                        right={
                            <ToggleButtonGroup
                                size="small"
                                exclusive
                                value={range}
                                onChange={(_, v) => (v ? setRange(v) : null)}
                                sx={{ "& .MuiToggleButton-root": { px: 1.2, py: 0.4, borderRadius: 99 } }}
                            >
                                <ToggleButton value="week">Semana</ToggleButton>
                                <ToggleButton value="month">Mes</ToggleButton>
                            </ToggleButtonGroup>
                        }
                    />
                    <Divider sx={{ my: 1.2 }} />

                    <Box sx={{ width: "100%", minWidth: 0, minHeight: chartMinH }}>
                        <ResponsiveContainer width="100%" aspect={areaAspect} minHeight={chartMinH}>
                            <AreaChart data={cashflow} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" />
                                <XAxis dataKey="d" />
                                <YAxis />
                                <Tooltip formatter={(v: any) => `S/ ${fmtMoney(Number(v))}`} />
                                <Area type="monotone" dataKey="monto" strokeWidth={2} fillOpacity={0.22} />
                                <Area type="monotone" dataKey="vencido" strokeWidth={2} fillOpacity={0.18} />
                            </AreaChart>
                        </ResponsiveContainer>
                    </Box>

                    <Divider sx={{ my: 1.2 }} />
                    <Stack direction={{ xs: "column", sm: "row" }} gap={1} flexWrap="wrap">
                        <Chip label="Tip: prioriza vencido alto por vendedor" variant="outlined" />
                        <Chip label="Acción: enviar recordatorios por WhatsApp" variant="outlined" />
                    </Stack>
                </CardContent>
            </SoftCard>
        </Box>
    );
}