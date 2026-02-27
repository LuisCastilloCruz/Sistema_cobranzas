import React, { useMemo, useState } from "react";
import {
    Alert,
    Box,
    Button,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    FormControl,
    InputLabel,
    MenuItem,
    Select,
    Stack,
    TextField,
    Typography,
    useMediaQuery,
    useTheme,
} from "@mui/material";
import { DataGrid, type GridColDef } from "@mui/x-data-grid";

import type { PreviewRow } from "../types";
import { buildPreviewExcel } from "../excel";
import { http } from "../api";

export default function ImportDialog({
    open,
    onClose,
    onImported,
}: {
    open: boolean;
    onClose: () => void;
    onImported: () => Promise<void> | void;
}) {
    const theme = useTheme();
    const isXs = useMediaQuery(theme.breakpoints.down("sm"));

    const [file, setFile] = useState<File | null>(null);
    const [importing, setImporting] = useState(false);
    const [msg, setMsg] = useState("");

    const [previewLoading, setPreviewLoading] = useState(false);
    const [previewError, setPreviewError] = useState("");
    const [previewRows, setPreviewRows] = useState<PreviewRow[]>([]);
    const [previewCols, setPreviewCols] = useState<string[]>([]);
    const [headerRow, setHeaderRow] = useState<number>(11);
    const [startCol, setStartCol] = useState<number>(0);
    const [vendorColumn, setVendorColumn] = useState<string>("");

    function reset() {
        setFile(null);
        setMsg("");
        setPreviewError("");
        setPreviewRows([]);
        setPreviewCols([]);
        setVendorColumn("");
        setHeaderRow(11);
        setStartCol(0);
    }

    async function makePreview(f: File, hdrRowIndex: number) {
        setPreviewLoading(true);
        setPreviewError("");
        setPreviewRows([]);
        setPreviewCols([]);
        setVendorColumn("");

        try {
            const p = await buildPreviewExcel(f, hdrRowIndex);
            setHeaderRow(p.headerRow);
            setStartCol(p.startCol);
            setPreviewCols(p.previewCols);
            setPreviewRows(p.previewRows);
            setVendorColumn(p.vendorColumnGuess);
        } catch (e: any) {
            setPreviewError(e?.message ?? "Error leyendo Excel");
        } finally {
            setPreviewLoading(false);
        }
    }

    async function doImport() {
        if (!file) return;
        if (previewCols.length === 0) {
            setMsg("Primero genera la vista previa (preview).");
            return;
        }

        setImporting(true);
        setMsg("");

        try {
            const fd = new FormData();
            fd.append("file", file);
            fd.append("header_row", String(headerRow));
            fd.append("vendor_column", vendorColumn || "");

            const res = await http.post("/accounts-receivable/import-excel", fd, {
                headers: { "Content-Type": "multipart/form-data" },
            });

            const inserted = res.data?.inserted ?? 0;
            const updated = res.data?.updated ?? 0;
            const skipped = res.data?.skipped ?? 0;
            const usedVendor = res.data?.columns_used?.vendedores ?? "NONE";
            const usedStartCol = res.data?.start_col;

            setMsg(
                `${res.data?.message ?? "Importación completada"} | inserted=${inserted} updated=${updated} skipped=${skipped} | vendedores_col=${usedVendor} | start_col=${usedStartCol}`
            );

            await onImported();
        } catch (e: any) {
            setMsg(e?.response?.data?.detail ?? e?.message ?? "Error importando Excel");
        } finally {
            setImporting(false);
        }
    }

    const previewGridCols: GridColDef[] = useMemo(() => {
        const base: GridColDef[] = [{ field: "__idx", headerName: "#", width: 60 }];
        const dyn = previewCols.slice(0, 12).map(
            (c): GridColDef => ({
                field: c,
                headerName: c,
                width: 160,
                valueGetter: (_value, row) => (row?.[c] == null ? "" : String((row as any)[c])),
            })
        );
        return base.concat(dyn);
    }, [previewCols]);

    return (
        <Dialog
            open={open}
            onClose={() => (importing ? null : (onClose(), reset()))}
            fullWidth
            maxWidth="lg"
            fullScreen={isXs}
        >
            <DialogTitle>Importar Excel (Por Cobrar) - Vista previa</DialogTitle>

            <DialogContent>
                <Stack gap={1.5} mt={1}>
                    {file ? <Alert severity="info">Archivo: {file.name}</Alert> : <Alert severity="warning">Aún no seleccionas archivo</Alert>}
                    {previewError ? <Alert severity="error">{previewError}</Alert> : null}

                    <Stack direction={{ xs: "column", md: "row" }} gap={1.2} alignItems={{ xs: "stretch", md: "center" }} flexWrap="wrap">
                        <Button variant="outlined" component="label" fullWidth={isXs}>
                            Seleccionar archivo .xlsx
                            <input
                                hidden
                                type="file"
                                accept=".xlsx,.xls"
                                onChange={(e) => {
                                    const f = e.target.files?.[0] ?? null;
                                    setFile(f);
                                    setMsg("");
                                    setPreviewError("");
                                    setPreviewRows([]);
                                    setPreviewCols([]);
                                    setVendorColumn("");
                                    if (f) makePreview(f, -1);
                                }}
                            />
                        </Button>

                        <TextField
                            size="small"
                            label="Header row (0-based)"
                            type="number"
                            value={headerRow}
                            onChange={(e) => setHeaderRow(Number(e.target.value))}
                            sx={{ width: isXs ? "100%" : 220 }}
                            helperText="Fila 12 del Excel => 11"
                        />

                        <Button
                            variant="contained"
                            disabled={!file || previewLoading}
                            onClick={() => file && makePreview(file, headerRow)}
                            fullWidth={isXs}
                        >
                            {previewLoading ? "Leyendo..." : "Regenerar Preview"}
                        </Button>

                        <Alert severity="info" sx={{ flex: 1 }}>
                            Detectado header_row: <b>{headerRow}</b> | start_col: <b>{startCol}</b>
                        </Alert>
                    </Stack>

                    {previewCols.length > 0 ? (
                        <Stack direction={{ xs: "column", md: "row" }} gap={2} alignItems={{ xs: "stretch", md: "center" }}>
                            <FormControl size="small" sx={{ minWidth: isXs ? "100%" : 320 }}>
                                <InputLabel>Columna de Vendedor(es)</InputLabel>
                                <Select
                                    label="Columna de Vendedor(es)"
                                    value={vendorColumn}
                                    onChange={(e) => setVendorColumn(String(e.target.value))}
                                >
                                    <MenuItem value="">(Ninguna)</MenuItem>
                                    {previewCols.map((c) => (
                                        <MenuItem key={c} value={c}>
                                            {c}
                                        </MenuItem>
                                    ))}
                                </Select>
                            </FormControl>
                        </Stack>
                    ) : null}

                    {previewCols.length > 0 ? (
                        <Box>
                            <Typography variant="subtitle2" sx={{ mb: 1 }}>
                                Vista previa (primeras {previewRows.length} filas) — mostrando hasta 12 columnas
                            </Typography>
                            <DataGrid
                                autoHeight
                                rows={previewRows}
                                columns={previewGridCols}
                                getRowId={(r) => (r as any).__idx}
                                pageSizeOptions={[10, 25]}
                                disableRowSelectionOnClick
                                density={isXs ? "compact" : "standard"}
                            />
                        </Box>
                    ) : null}

                    {msg ? <Alert severity={msg.toLowerCase().includes("error") ? "error" : "success"}>{msg}</Alert> : null}
                </Stack>
            </DialogContent>

            <DialogActions sx={{ px: 2, py: 1.5 }}>
                <Button onClick={() => (importing ? null : (onClose(), reset()))} disabled={importing}>
                    Cerrar
                </Button>
                <Button variant="contained" onClick={doImport} disabled={!file || importing || previewCols.length === 0}>
                    {importing ? "Importando..." : "Importar a BD"}
                </Button>
            </DialogActions>
        </Dialog>
    );
}