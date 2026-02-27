import React from "react";
import { Button, MenuItem, Stack, TextField } from "@mui/material";
import { CURRENCY_OPTIONS, STATUS_OPTIONS } from "../utils";

export default function FiltersBar({
    isXs,
    filters,
    setFilter,
    clearFilters,
    onCloseMobile,
}: {
    isXs: boolean;
    filters: any;
    setFilter: (key: string, value: string) => void;
    clearFilters: () => void;
    onCloseMobile?: () => void;
}) {
    return (
        <Stack direction={{ xs: "column", md: "row" }} gap={1.2} flexWrap="wrap" sx={{ p: isXs ? 2 : 0 }}>
            <TextField
                size="small"
                label="Buscar (cliente, doc, único...)"
                value={filters.q}
                onChange={(e) => setFilter("q", e.target.value)}
                sx={{ minWidth: isXs ? "100%" : 260 }}
            />

            <TextField
                size="small"
                label="Estado"
                select
                value={filters.status}
                onChange={(e) => setFilter("status", e.target.value)}
                sx={{ minWidth: isXs ? "100%" : 160 }}
            >
                {STATUS_OPTIONS.map((s) => (
                    <MenuItem key={s} value={s}>
                        {s || "Todos"}
                    </MenuItem>
                ))}
            </TextField>

            <TextField
                size="small"
                label="Banco"
                value={filters.bank}
                onChange={(e) => setFilter("bank", e.target.value)}
                sx={{ minWidth: isXs ? "100%" : 160 }}
            />

            <TextField
                size="small"
                label="Vendedor"
                value={filters.seller}
                onChange={(e) => setFilter("seller", e.target.value)}
                sx={{ minWidth: isXs ? "100%" : 160 }}
            />

            <TextField
                size="small"
                label="Moneda"
                select
                value={filters.currency}
                onChange={(e) => setFilter("currency", e.target.value)}
                sx={{ minWidth: isXs ? "100%" : 140 }}
            >
                {CURRENCY_OPTIONS.map((c) => (
                    <MenuItem key={c} value={c}>
                        {c || "Todas"}
                    </MenuItem>
                ))}
            </TextField>

            <TextField
                size="small"
                type="date"
                label="Venc. desde"
                value={filters.dueFrom}
                onChange={(e) => setFilter("dueFrom", e.target.value)}
                InputLabelProps={{ shrink: true }}
            />

            <TextField
                size="small"
                type="date"
                label="Venc. hasta"
                value={filters.dueTo}
                onChange={(e) => setFilter("dueTo", e.target.value)}
                InputLabelProps={{ shrink: true }}
            />

            <TextField
                size="small"
                label="Monto mín."
                value={filters.minAmount}
                onChange={(e) => setFilter("minAmount", e.target.value)}
                sx={{ width: isXs ? "100%" : 130 }}
            />

            <TextField
                size="small"
                label="Monto máx."
                value={filters.maxAmount}
                onChange={(e) => setFilter("maxAmount", e.target.value)}
                sx={{ width: isXs ? "100%" : 130 }}
            />

            <Button
                variant="text"
                onClick={() => {
                    clearFilters();
                    if (isXs) onCloseMobile?.();
                }}
                sx={{ ml: { md: "auto" } }}
            >
                Limpiar filtros
            </Button>
        </Stack>
    );
}