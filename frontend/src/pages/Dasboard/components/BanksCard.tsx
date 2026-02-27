import React from "react";
import {
    Alert,
    Avatar,
    Box,
    CardContent,
    Chip,
    Divider,
    LinearProgress,
    List,
    ListItem,
    ListItemAvatar,
    ListItemText,
    Stack,
    Typography,
} from "@mui/material";

import AccountBalanceRoundedIcon from "@mui/icons-material/AccountBalanceRounded";
import { ResponsiveContainer, BarChart, Bar, CartesianGrid, Tooltip, XAxis, YAxis } from "recharts";
import SoftCard from "./SoftCard";
import CardHeaderRow from "./CardHeaderRow";
import { fmtMoney } from "../utils";
import type { BanksRankingResponse } from "../types";

export default function BanksCard({
    banks,
    banksLoading,
    banksError,
    barAspect,
}: {
    banks: BanksRankingResponse | null;
    banksLoading: boolean;
    banksError: string | null;
    barAspect: number;
}) {
    return (
        <SoftCard>
            <CardContent sx={{ p: 2, flex: 1, minWidth: 0 }}>
                <CardHeaderRow
                    title="Bancos"
                    subtitle="Top ingresos (pagados) - general"
                    icon={<AccountBalanceRoundedIcon fontSize="small" />}
                    right={<Chip size="small" label="Ingresos" variant="outlined" />}
                />
                <Divider sx={{ my: 1.2 }} />

                {banksLoading ? <LinearProgress /> : null}

                {banksError ? (
                    <Alert severity="error" variant="outlined" sx={{ borderRadius: 2, mt: 1 }}>
                        {banksError}
                    </Alert>
                ) : null}

                {banks && !banksLoading && !banksError ? (
                    <>
                        <Box sx={{ width: "100%", minWidth: 0, minHeight: 240 }}>
                            <ResponsiveContainer width="100%" aspect={barAspect} minHeight={240}>
                                <BarChart data={banks.items} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                                    <CartesianGrid strokeDasharray="3 3" />
                                    <XAxis dataKey="banco" />
                                    <YAxis />
                                    <Tooltip formatter={(v: any) => `S/ ${fmtMoney(Number(v))}`} />
                                    <Bar dataKey="monto" />
                                </BarChart>
                            </ResponsiveContainer>
                        </Box>

                        <Divider sx={{ my: 1.2 }} />

                        <List dense disablePadding>
                            {banks.items.map((b) => (
                                <ListItem key={b.banco} sx={{ px: 0 }}>
                                    <ListItemAvatar>
                                        <Avatar>
                                            <AccountBalanceRoundedIcon />
                                        </Avatar>
                                    </ListItemAvatar>
                                    <ListItemText
                                        primary={
                                            <Stack direction="row" justifyContent="space-between" alignItems="center" gap={1}>
                                                <Typography fontWeight={900}>{b.banco}</Typography>
                                                <Chip size="small" label={`${b.docs} docs`} variant="outlined" />
                                            </Stack>
                                        }
                                        secondary={
                                            <Typography variant="caption" color="text.secondary">
                                                Ingresos: S/ {fmtMoney(b.monto)}
                                            </Typography>
                                        }
                                    />
                                </ListItem>
                            ))}

                            {banks.items.length === 0 ? (
                                <Alert severity="info" variant="outlined" sx={{ borderRadius: 2, mt: 1 }}>
                                    No hay pagos para calcular ingresos por banco.
                                </Alert>
                            ) : null}
                        </List>
                    </>
                ) : null}
            </CardContent>
        </SoftCard>
    );
}