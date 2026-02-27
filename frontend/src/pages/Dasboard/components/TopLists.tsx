import React from "react";
import { Alert, Box, Card, CardContent, Chip, LinearProgress, Stack, Typography } from "@mui/material";
import SoftCard from "./SoftCard";
import { clamp, fmtMoney } from "../utils";

export default function TopLists({
    mdDown,
    loading,
    error,
    topVencidas,
    topPorVencer,
}: {
    mdDown: boolean;
    loading: boolean;
    error: string | null;
    topVencidas: {
        id: number;
        cliente: string;
        banco?: string | null;
        venc?: string | null;
        saldo: number;
        vendedor?: string | null;
    }[];
    topPorVencer: {
        id: number;
        cliente: string;
        banco?: string | null;
        venc?: string | null;
        saldo: number;
        vendedor?: string | null;
    }[];
}) {
    return (
        <Box
            sx={{
                display: "grid",
                gap: 1.6,
                gridTemplateColumns: mdDown ? "1fr" : "1fr 1fr",
                alignItems: "stretch",
                minWidth: 0,
            }}
        >
            <SoftCard>
                <CardContent sx={{ p: 2, flex: 1, minWidth: 0 }}>
                    <Stack spacing={1}>
                        {topVencidas.map((r, i) => (
                            <Card key={r.id ?? i} variant="outlined" sx={{ borderRadius: 2 }}>
                                <CardContent sx={{ p: 1.4 }}>
                                    <Stack direction="row" justifyContent="space-between" alignItems="flex-start" gap={1}>
                                        <Box sx={{ minWidth: 0 }}>
                                            <Typography fontWeight={900} variant="body2" noWrap title={r.cliente}>
                                                {r.cliente}
                                            </Typography>
                                            <Typography variant="caption" color="text.secondary">
                                                {(r.banco ?? "—")} · Venc.: {(r.venc ?? "—")}
                                            </Typography>
                                        </Box>

                                        <Stack alignItems="flex-end" spacing={0.5} sx={{ flex: "0 0 auto" }}>
                                            <Typography fontWeight={900}>S/ {fmtMoney(r.saldo)}</Typography>
                                            <Chip size="small" label={r.vendedor ?? "SIN VENDEDOR"} variant="outlined" />
                                        </Stack>
                                    </Stack>

                                    <Box sx={{ mt: 1 }}>
                                        <LinearProgress variant="determinate" value={clamp((r.saldo / 40000) * 100, 0, 100)} />
                                    </Box>
                                </CardContent>
                            </Card>
                        ))}

                        {!loading && !error && topVencidas.length === 0 ? (
                            <Alert severity="info" variant="outlined" sx={{ borderRadius: 2 }}>
                                No hay documentos vencidos.
                            </Alert>
                        ) : null}
                    </Stack>
                </CardContent>
            </SoftCard>

            <SoftCard>
                <CardContent sx={{ p: 2, flex: 1, minWidth: 0 }}>
                    <Stack spacing={1}>
                        {topPorVencer.map((r, i) => (
                            <Card key={r.id ?? i} variant="outlined" sx={{ borderRadius: 2 }}>
                                <CardContent sx={{ p: 1.4 }}>
                                    <Stack direction="row" justifyContent="space-between" alignItems="flex-start" gap={1}>
                                        <Box sx={{ minWidth: 0 }}>
                                            <Typography fontWeight={900} variant="body2" noWrap title={r.cliente}>
                                                {r.cliente}
                                            </Typography>
                                            <Typography variant="caption" color="text.secondary">
                                                {(r.banco ?? "—")} · Venc.: {(r.venc ?? "—")}
                                            </Typography>
                                        </Box>

                                        <Stack alignItems="flex-end" spacing={0.5} sx={{ flex: "0 0 auto" }}>
                                            <Typography fontWeight={900}>S/ {fmtMoney(r.saldo)}</Typography>
                                            <Chip size="small" label={r.vendedor ?? "SIN VENDEDOR"} variant="outlined" />
                                        </Stack>
                                    </Stack>

                                    <Box sx={{ mt: 1 }}>
                                        <LinearProgress variant="determinate" value={clamp((r.saldo / 20000) * 100, 0, 100)} />
                                    </Box>
                                </CardContent>
                            </Card>
                        ))}

                        {!loading && !error && topPorVencer.length === 0 ? (
                            <Alert severity="info" variant="outlined" sx={{ borderRadius: 2 }}>
                                No hay documentos por vencer en 7 días.
                            </Alert>
                        ) : null}
                    </Stack>
                </CardContent>
            </SoftCard>
        </Box>
    );
}