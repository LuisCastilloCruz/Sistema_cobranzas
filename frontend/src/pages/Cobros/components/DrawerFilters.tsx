import React from "react";
import { Box, Divider, Drawer, IconButton, Stack, Typography } from "@mui/material";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import FiltersBar from "./FiltersBar";

export default function DrawerFilters({
    open,
    onClose,
    isXs,
    filters,
    setFilter,
    clearFilters,
}: {
    open: boolean;
    onClose: () => void;
    isXs: boolean;
    filters: any;
    setFilter: (k: string, v: string) => void;
    clearFilters: () => void;
}) {
    return (
        <Drawer anchor="right" open={open} onClose={onClose}>
            <Box sx={{ width: { xs: 320, sm: 360 }, p: 2 }}>
                <Stack direction="row" alignItems="center" justifyContent="space-between" mb={1}>
                    <Typography fontWeight={900}>Filtros</Typography>
                    <IconButton onClick={onClose}>
                        <CloseRoundedIcon />
                    </IconButton>
                </Stack>
                <Divider sx={{ mb: 2 }} />
                <FiltersBar
                    isXs={isXs}
                    filters={filters}
                    setFilter={setFilter}
                    clearFilters={clearFilters}
                    onCloseMobile={onClose}
                />
            </Box>
        </Drawer>
    );
}