import React from "react";
import {
    Alert,
    Box,
    Button,
    Container,
    LinearProgress,
    Stack,
    Typography,
    useMediaQuery,
    useTheme,
} from "@mui/material";

import AccountBalanceRoundedIcon from "@mui/icons-material/AccountBalanceRounded";
import ErrorOutlineRoundedIcon from "@mui/icons-material/ErrorOutlineRounded";
import WarningAmberRoundedIcon from "@mui/icons-material/WarningAmberRounded";
import CalendarTodayRoundedIcon from "@mui/icons-material/CalendarTodayRounded";
import PaidRoundedIcon from "@mui/icons-material/PaidRounded";

import type {
    BanksRankingResponse,
    DashboardSummary,
    DrilldownResponse,
    Metric,
    Range,
} from "./types";

import { apiGet } from "./api";
import { fmtMoney } from "./utils";
import { openWhatsAppShareFromDrill, sendEmailFromDrill } from "./actions";

import StatCard from "./components/StatCard";
import DrilldownPopover from "./components/DrilldownPopover";
import NotificationsTrend from "./components/NotificationsTrend";
import EstadoPieCard from "./components/EstadoPieCard";
import VendedoresCard from "./components/VendedoresCard";
import BanksCard from "./components/BanksCard";
import TopLists from "./components/TopLists";

export default function Dashboard() {
    const theme = useTheme();
    const smDown = useMediaQuery(theme.breakpoints.down("sm"));
    const mdDown = useMediaQuery(theme.breakpoints.down("md"));

    const [range, setRange] = React.useState<Range>("week");
    const [data, setData] = React.useState<DashboardSummary | null>(null);
    const [loading, setLoading] = React.useState(false);
    const [error, setError] = React.useState<string | null>(null);

    // Drilldown popover
    const [anchorEl, setAnchorEl] = React.useState<HTMLElement | null>(null);
    const [metric, setMetric] = React.useState<Metric | null>(null);
    const [drill, setDrill] = React.useState<DrilldownResponse | null>(null);
    const [drillLoading, setDrillLoading] = React.useState(false);
    const [drillError, setDrillError] = React.useState<string | null>(null);

    const [sendingId, setSendingId] = React.useState<number | null>(null);
    const [sendOk, setSendOk] = React.useState<string | null>(null);
    const [sendFail, setSendFail] = React.useState<string | null>(null);

    const load = React.useCallback(async (r: Range) => {
        setLoading(true);
        setError(null);
        try {
            const resp = await apiGet<DashboardSummary>(`/dashboard/summary?range=${r}`);
            setData(resp);
        } catch (e: any) {
            const msg =
                e?.response?.data?.detail ??
                e?.response?.data?.message ??
                e?.message ??
                "Error cargando dashboard";
            setError(String(msg));
            setData(null);
        } finally {
            setLoading(false);
        }
    }, []);

    React.useEffect(() => {
        load(range);
    }, [range, load]);

    const kpis =
        data?.kpis ?? {
            saldoTotal: 0,
            vencidasMonto: 0,
            vencidasCount: 0,
            porVencerMonto: 0,
            porVencerCount: 0,
            vencenHoyMonto: 0,
            vencenHoyCount: 0,
            recuperadoMes: 0,
        };

    const denom = Math.max(1, kpis.saldoTotal);
    const vencidoRatio = (kpis.vencidasMonto / denom) * 100;
    const porVencerRatio = (kpis.porVencerMonto / denom) * 100;
    const vencenHoyRatio = (kpis.vencenHoyMonto / denom) * 100;
    const recuperadoRatio = (kpis.recuperadoMes / denom) * 100;

    const alerts = data?.alerts ?? [];
    const cashflow = data?.cashflow ?? [];
    const estadoPie = data?.estadoPie ?? [];
    const vendedores = data?.vendedores ?? [];
    const topVencidas = data?.topVencidas ?? [];
    const topPorVencer = data?.topPorVencer ?? [];

    const chartMinH = smDown ? 220 : 260;
    const barAspect = smDown ? 16 / 10 : 16 / 7;

    const openDrill = async (m: Metric, el: HTMLElement) => {
        setAnchorEl(el);
        setMetric(m);
        setDrill(null);
        setDrillError(null);
        setDrillLoading(true);
        try {
            const resp = await apiGet<DrilldownResponse>(`/dashboard/drilldown?metric=${m}&limit=80`);
            setDrill(resp);
        } catch (e: any) {
            const msg =
                e?.response?.data?.detail ??
                e?.response?.data?.message ??
                e?.message ??
                "Error cargando detalle";
            setDrillError(String(msg));
        } finally {
            setDrillLoading(false);
        }
    };

    const closeDrill = () => {
        setAnchorEl(null);
        setMetric(null);
        setDrill(null);
        setDrillError(null);
        setDrillLoading(false);
        setSendOk(null);
        setSendFail(null);
        setSendingId(null);
    };

    const popOpen = Boolean(anchorEl);

    const drillSumShown = React.useMemo(() => {
        if (!drill?.items?.length) return 0;
        const isRec = drill.metric === "recuperadoMes";
        return drill.items.reduce((acc, it) => acc + Number(isRec ? it.importe ?? 0 : it.saldo ?? 0), 0);
    }, [drill]);

    // Banks
    const [banks, setBanks] = React.useState<BanksRankingResponse | null>(null);
    const [banksLoading, setBanksLoading] = React.useState(false);
    const [banksError, setBanksError] = React.useState<string | null>(null);

    const loadBanks = React.useCallback(async () => {
        setBanksLoading(true);
        setBanksError(null);
        try {
            const resp = await apiGet<BanksRankingResponse>("/dashboard/banks?metric=ingresos&scope=all&limit=10");
            setBanks(resp);
        } catch (e: any) {
            const msg =
                e?.response?.data?.detail ??
                e?.response?.data?.message ??
                e?.message ??
                "Error cargando bancos";
            setBanksError(String(msg));
            setBanks(null);
        } finally {
            setBanksLoading(false);
        }
    }, []);

    React.useEffect(() => {
        loadBanks();
    }, [loadBanks]);

    const handleSendEmail = async (it: any) => {
        try {
            setSendOk(null);
            setSendFail(null);
            setSendingId(it.id);

            await sendEmailFromDrill(it);

            setSendOk(`✅ Correo enviado a ${it.cliente_email}`);
        } catch (e: any) {
            const msg = e?.response?.data?.detail ?? e?.message ?? "Error enviando correo";
            setSendFail(`❌ ${msg}`);
        } finally {
            setSendingId(null);
        }
    };

    return (
        <Container maxWidth="xl" sx={{ py: 2.5 }}>
            <Stack spacing={2.2} sx={{ pb: 4, minWidth: 0 }}>
                {/* Header */}
                <Stack
                    direction={{ xs: "column", md: "row" }}
                    justifyContent="space-between"
                    alignItems={{ xs: "flex-start", md: "center" }}
                    gap={1.2}
                    sx={{ minWidth: 0 }}
                >
                    <Box sx={{ minWidth: 0 }}>
                        <Typography fontWeight={950} sx={{ lineHeight: 1.05, fontSize: "clamp(26px, 3vw, 40px)" }}>
                            Dashboard
                        </Typography>
                        <Typography variant="body2" color="text.secondary">
                            Resumen de cobranzas: riesgo, tendencias y próximos vencimientos.
                        </Typography>
                    </Box>
                </Stack>

                {/* Loading + Error */}
                {loading ? (
                    <Box sx={{ mt: -0.5 }}>
                        <LinearProgress />
                    </Box>
                ) : null}

                {error ? (
                    <Alert
                        severity="error"
                        variant="outlined"
                        sx={{ borderRadius: 2 }}
                        action={
                            <Button color="inherit" size="small" onClick={() => load(range)}>
                                Reintentar
                            </Button>
                        }
                    >
                        {error}
                    </Alert>
                ) : null}

                {/* KPIs */}
                <Box
                    sx={{
                        display: "grid",
                        gap: 1.6,
                        gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
                        alignItems: "stretch",
                        minWidth: 0,
                    }}
                >
                    <StatCard
                        title="Saldo total por cobrar"
                        value={`S/ ${fmtMoney(kpis.saldoTotal)}`}
                        subtitle="Pendiente total (saldo > 0)"
                        tone="info"
                        trend={4.2}
                        progress={100}
                        icon={<AccountBalanceRoundedIcon sx={{ fontSize: 22 }} />}
                        onClick={(e) => openDrill("saldoTotal", e.currentTarget as HTMLElement)}
                    />

                    <StatCard
                        title="Vencidas"
                        value={`S/ ${fmtMoney(kpis.vencidasMonto)}`}
                        subtitle={`${kpis.vencidasCount} docs · ${vencidoRatio.toFixed(1)}% del total`}
                        tone="error"
                        trend={-2.1}
                        progress={vencidoRatio}
                        icon={<ErrorOutlineRoundedIcon sx={{ fontSize: 22 }} />}
                        onClick={(e) => openDrill("vencidas", e.currentTarget as HTMLElement)}
                    />

                    <StatCard
                        title="Por vencer (7 días)"
                        value={`S/ ${fmtMoney(kpis.porVencerMonto)}`}
                        subtitle={`${kpis.porVencerCount} docs · ${porVencerRatio.toFixed(1)}% del total`}
                        tone="warning"
                        trend={3.7}
                        progress={porVencerRatio}
                        icon={<WarningAmberRoundedIcon sx={{ fontSize: 22 }} />}
                        onClick={(e) => openDrill("porVencer", e.currentTarget as HTMLElement)}
                    />

                    <StatCard
                        title="Vencen hoy"
                        value={`S/ ${fmtMoney(kpis.vencenHoyMonto)}`}
                        subtitle={`${kpis.vencenHoyCount} docs · ${vencenHoyRatio.toFixed(1)}% del total`}
                        tone="info"
                        trend={1.2}
                        progress={vencenHoyRatio}
                        icon={<CalendarTodayRoundedIcon sx={{ fontSize: 22 }} />}
                        onClick={(e) => openDrill("vencenHoy", e.currentTarget as HTMLElement)}
                    />

                    <StatCard
                        title="Recuperado (mes)"
                        value={`S/ ${fmtMoney(kpis.recuperadoMes)}`}
                        subtitle="Pagos registrados este mes"
                        tone="success"
                        trend={12.4}
                        progress={recuperadoRatio}
                        icon={<PaidRoundedIcon sx={{ fontSize: 22 }} />}
                        onClick={(e) => openDrill("recuperadoMes", e.currentTarget as HTMLElement)}
                    />
                </Box>

                {/* Drilldown Popover */}
                <DrilldownPopover
                    open={popOpen}
                    anchorEl={anchorEl}
                    metric={metric}
                    drill={drill}
                    drillLoading={drillLoading}
                    drillError={drillError}
                    onClose={closeDrill}
                    drillSumShown={drillSumShown}
                    sendingId={sendingId}
                    sendOk={sendOk}
                    sendFail={sendFail}
                    onWhatsApp={openWhatsAppShareFromDrill}
                    onSendEmail={handleSendEmail}
                />

                {/* Notificaciones + Trend */}
                <NotificationsTrend
                    mdDown={mdDown}
                    smDown={smDown}
                    loading={loading}
                    error={error}
                    alerts={alerts}
                    cashflow={cashflow}
                    range={range}
                    setRange={setRange}
                    onOpenDrill={openDrill}
                />

                {/* Donut + Ranking + Banks */}
                <Box
                    sx={{
                        display: "grid",
                        gap: 1.6,
                        gridTemplateColumns: mdDown ? "1fr" : "minmax(320px, 1fr) minmax(520px, 1.35fr)",
                        alignItems: "stretch",
                        minWidth: 0,
                    }}
                >
                    <EstadoPieCard estadoPie={estadoPie} loading={loading} error={error} smDown={smDown} />

                    <VendedoresCard
                        vendedores={vendedores}
                        loading={loading}
                        error={error}
                        chartMinH={chartMinH}
                        barAspect={barAspect}
                    />

                    <BanksCard banks={banks} banksLoading={banksLoading} banksError={banksError} barAspect={barAspect} />
                </Box>

                {/* Top lists */}
                <TopLists
                    mdDown={mdDown}
                    loading={loading}
                    error={error}
                    topVencidas={topVencidas}
                    topPorVencer={topPorVencer}
                />
            </Stack>
        </Container>
    );
}