import React from "react";
import { Alert, Box, CardContent, Divider, Stack, Typography } from "@mui/material";
import DonutSmallRoundedIcon from "@mui/icons-material/DonutSmallRounded";
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip } from "recharts";
import SoftCard from "./SoftCard";
import CardHeaderRow from "./CardHeaderRow";
import { fmtMoney } from "../utils";

export default function EstadoPieCard({
    estadoPie,
    loading,
    error,
    smDown,
}: {
    estadoPie: { name: string; value: number }[];
    loading: boolean;
    error: string | null;
    smDown: boolean;
}) {
    const PIE_COLORS = ["#6BCB77", "#FFB020", "#FF4D4F"];
    const pieAspect = smDown ? 16 / 11 : 16 / 10;

    return (
        <SoftCard>
            <CardContent sx={{ p: 2, flex: 1, minWidth: 0 }}>
                <CardHeaderRow
                    title="Distribución por estado"
                    subtitle="Monto agrupado (S/)"
                    icon={<DonutSmallRoundedIcon fontSize="small" />}
                />
                <Divider sx={{ my: 1.2 }} />

                <Box sx={{ width: "100%", minWidth: 0, minHeight: 220 }}>
                    <ResponsiveContainer width="100%" aspect={pieAspect} minHeight={220}>
                        <PieChart>
                            <Pie
                                data={estadoPie}
                                dataKey="value"
                                nameKey="name"
                                innerRadius="62%"
                                outerRadius="85%"
                                paddingAngle={4}
                            >
                                {estadoPie.map((_, idx) => (
                                    <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                                ))}
                            </Pie>
                            <Tooltip formatter={(v: any) => `S/ ${fmtMoney(Number(v))}`} />
                        </PieChart>
                    </ResponsiveContainer>
                </Box>

                <Divider sx={{ my: 1.2 }} />
                <Stack spacing={0.8}>
                    {estadoPie.map((s, i) => (
                        <Stack key={s.name} direction="row" justifyContent="space-between" alignItems="center">
                            <Stack direction="row" alignItems="center" gap={1}>
                                <Box sx={{ width: 10, height: 10, borderRadius: 99, bgcolor: PIE_COLORS[i % PIE_COLORS.length] }} />
                                <Typography variant="body2" fontWeight={800}>
                                    {s.name}
                                </Typography>
                            </Stack>
                            <Typography variant="body2" color="text.secondary">
                                S/ {fmtMoney(s.value)}
                            </Typography>
                        </Stack>
                    ))}

                    {!loading && !error && estadoPie.length === 0 ? (
                        <Alert severity="info" variant="outlined" sx={{ borderRadius: 2 }}>
                            No hay datos para el donut.
                        </Alert>
                    ) : null}
                </Stack>
            </CardContent>
        </SoftCard>
    );
}