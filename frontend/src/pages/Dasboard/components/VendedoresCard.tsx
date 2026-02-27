import React from "react";
import {
    Alert,
    Avatar,
    Box,
    CardContent,
    Chip,
    Divider,
    List,
    ListItem,
    ListItemAvatar,
    ListItemText,
    Stack,
    Typography,
} from "@mui/material";
import PersonRoundedIcon from "@mui/icons-material/PersonRounded";
import { ResponsiveContainer, BarChart, Bar, CartesianGrid, Tooltip, XAxis, YAxis } from "recharts";
import SoftCard from "./SoftCard";
import CardHeaderRow from "./CardHeaderRow";
import { fmtMoney } from "../utils";

export default function VendedoresCard({
    vendedores,
    loading,
    error,
    chartMinH,
    barAspect,
}: {
    vendedores: { vendedor: string; total: number; vencido: number }[];
    loading: boolean;
    error: string | null;
    chartMinH: number;
    barAspect: number;
}) {
    return (
        <SoftCard>
            <CardContent sx={{ p: 2, flex: 1, minWidth: 0 }}>
                <CardHeaderRow
                    title="Vendedores"
                    subtitle="Total vs vencido (S/)"
                    icon={<PersonRoundedIcon fontSize="small" />}
                    right={<Chip size="small" label="Ranking" variant="outlined" />}
                />
                <Divider sx={{ my: 1.2 }} />

                <Box sx={{ width: "100%", minWidth: 0, minHeight: chartMinH }}>
                    <ResponsiveContainer width="100%" aspect={barAspect} minHeight={chartMinH}>
                        <BarChart data={vendedores} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                            <CartesianGrid strokeDasharray="3 3" />
                            <XAxis dataKey="vendedor" />
                            <YAxis />
                            <Tooltip formatter={(v: any) => `S/ ${fmtMoney(Number(v))}`} />
                            <Bar dataKey="total" />
                            <Bar dataKey="vencido" />
                        </BarChart>
                    </ResponsiveContainer>
                </Box>

                <Divider sx={{ my: 1.2 }} />

                <List dense disablePadding>
                    {vendedores.map((v) => {
                        const ratio = (v.vencido / Math.max(1, v.total)) * 100;
                        return (
                            <ListItem key={v.vendedor} sx={{ px: 0 }}>
                                <ListItemAvatar>
                                    <Avatar>
                                        <PersonRoundedIcon />
                                    </Avatar>
                                </ListItemAvatar>
                                <ListItemText
                                    primary={
                                        <Stack direction="row" justifyContent="space-between" alignItems="center" gap={1}>
                                            <Typography fontWeight={900}>{v.vendedor}</Typography>
                                            <Chip size="small" label={`${ratio.toFixed(0)}% vencido`} variant="outlined" />
                                        </Stack>
                                    }
                                    secondary={
                                        <Typography variant="caption" color="text.secondary">
                                            Total: S/ {fmtMoney(v.total)} · Vencido: S/ {fmtMoney(v.vencido)}
                                        </Typography>
                                    }
                                />
                            </ListItem>
                        );
                    })}

                    {!loading && !error && vendedores.length === 0 ? (
                        <Alert severity="info" variant="outlined" sx={{ borderRadius: 2, mt: 1 }}>
                            No hay ranking por vendedor.
                        </Alert>
                    ) : null}
                </List>
            </CardContent>
        </SoftCard>
    );
}