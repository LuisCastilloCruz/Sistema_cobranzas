import { useEffect, useMemo, useState } from "react";
import {
    Alert,
    Box,
    Button,
    Card,
    CardContent,
    CircularProgress,
    Dialog,
    DialogActions,
    DialogContent,
    DialogContentText,
    DialogTitle,
    Divider,
    Stack,
    Typography,
    useMediaQuery,
    useTheme,
} from "@mui/material";

import { DataGrid, GridActionsCellItem, type GridColDef } from "@mui/x-data-grid";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import WhatsAppIcon from "@mui/icons-material/WhatsApp";
import DownloadOutlinedIcon from "@mui/icons-material/DownloadOutlined";
import FilterAltOutlinedIcon from "@mui/icons-material/FilterAltOutlined";
import DeleteForeverOutlinedIcon from "@mui/icons-material/DeleteForeverOutlined";
import EmailOutlinedIcon from "@mui/icons-material/EmailOutlined";

import { useNavigate, useSearchParams } from "react-router-dom";

import type { Account, Vendor } from "./types";
import { fetchAccounts, fetchVendors, deleteAllAccounts } from "./api";
import { computeDisplayStatus, fmtMoney, getBankColor, toISODate, toNumber, vendorFullName } from "./utils";
import { openWhatsAppShare } from "./whatsapp";
import { exportAccountsExcel } from "./excel";

import StatusChipAuto from "./components/StatusChipAuto";
import FiltersBar from "./components/FiltersBar";
import DrawerFilters from "./components/DrawerFilters";
import ViewDialog from "./components/ViewDialog";
import EditDialog from "./components/EditDialog";
import CreateDialog from "./components/CreateDialog";
import ImportDialog from "./components/ImportDialog";
import StatementDialog from "./components/StatementDialog";

export default function AccountsReceivableList() {
    const nav = useNavigate();
    const [sp, setSp] = useSearchParams();

    const theme = useTheme();
    const isXs = useMediaQuery(theme.breakpoints.down("sm"));
    const isSmDown = useMediaQuery(theme.breakpoints.down("md"));

    const [rows, setRows] = useState<Account[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string>("");
    const [success, setSuccess] = useState<string>("");

    const [openFilters, setOpenFilters] = useState(false);

    const [openView, setOpenView] = useState(false);
    const [openEdit, setOpenEdit] = useState(false);
    const [openCreate, setOpenCreate] = useState(false);
    const [openImport, setOpenImport] = useState(false);
    const [openStatement, setOpenStatement] = useState(false);

    const [openDeleteAll, setOpenDeleteAll] = useState(false);
    const [deletingAll, setDeletingAll] = useState(false);

    const [selected, setSelected] = useState<Account | null>(null);

    const [vendorOptions, setVendorOptions] = useState<Vendor[]>([]);
    const [vendorLoading, setVendorLoading] = useState(false);

    const filters = useMemo(() => {
        return {
            q: sp.get("q") ?? "",
            status: sp.get("status") ?? "",
            bank: sp.get("bank") ?? "",
            currency: sp.get("currency") ?? "",
            seller: sp.get("seller") ?? "",
            dueFrom: sp.get("dueFrom") ?? "",
            dueTo: sp.get("dueTo") ?? "",
            minAmount: sp.get("minAmount") ?? "",
            maxAmount: sp.get("maxAmount") ?? "",
        };
    }, [sp]);

    function setFilter(key: string, value: string) {
        const next = new URLSearchParams(sp);
        if (!value) next.delete(key);
        else next.set(key, value);
        setSp(next, { replace: true });
    }

    function clearFilters() {
        setSp(new URLSearchParams(), { replace: true });
    }

    async function loadVendorsIfNeeded() {
        if (vendorOptions.length > 0) return;
        setVendorLoading(true);
        try {
            const arr = await fetchVendors();
            setVendorOptions(arr as Vendor[]);
        } catch {
            setVendorOptions([]);
        } finally {
            setVendorLoading(false);
        }
    }

    async function fetchData() {
        setLoading(true);
        setError("");
        setSuccess("");

        try {
            const arr = await fetchAccounts(filters);

            const normalized: Account[] = (arr as any[])
                .map((r: any, idx: number) => {
                    const idNum = Number(r?.id);
                    return {
                        ...r,
                        id: Number.isFinite(idNum) && idNum > 0 ? idNum : -(idx + 1),
                        vencimiento: toISODate(
                            r.vencimiento ??
                                r.venc ??
                                r.fecha_vencimiento ??
                                r.fechaVencimiento ??
                                r.due_date ??
                                r.dueDate ??
                                r.vencimiento_fecha ??
                                ""
                        ),
                    } as Account;
                })
                .filter((x) => typeof x.id === "number");

            setRows(normalized);
        } catch (e: any) {
            setError(e?.response?.data?.detail ?? e?.message ?? "Error cargando cuentas por cobrar");
        } finally {
            setLoading(false);
        }
    }

    async function handleDeleteAll() {
        setDeletingAll(true);
        setError("");
        setSuccess("");

        try {
            const res = await deleteAllAccounts();
            setSuccess(res?.message ?? "Todos los registros fueron eliminados correctamente.");
            setOpenDeleteAll(false);
            await fetchData();
        } catch (e: any) {
            setError(e?.response?.data?.detail ?? e?.message ?? "No se pudo eliminar toda la data.");
        } finally {
            setDeletingAll(false);
        }
    }

    useEffect(() => {
        fetchData();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [sp.toString()]);

    const totals = useMemo(() => {
        const totalImporte = rows.reduce((a, r) => a + toNumber(r.importe), 0);
        const totalSaldo = rows.reduce(
            (a, r) => a + (r.saldo == null ? toNumber(r.importe) : toNumber(r.saldo)),
            0
        );
        const vencidos = rows.filter(
            (r) => computeDisplayStatus(r).label.toLowerCase() === "vencido"
        ).length;
        return { totalImporte, totalSaldo, count: rows.length, vencidos };
    }, [rows]);

    function handleOpenView(row: Account) {
        setSelected(row);
        setOpenView(true);
    }

    async function handleOpenEdit(row: Account) {
        await loadVendorsIfNeeded();
        setSelected(row);
        setOpenEdit(true);
    }

    async function handleOpenCreate() {
        await loadVendorsIfNeeded();
        setOpenCreate(true);
    }

    const columns: GridColDef[] = useMemo(() => {
        const cols: GridColDef[] = [
            {
                field: "client_id",
                headerName: "RUC",
                minWidth: 170,
                flex: 1,
                valueGetter: (_value, row) => (row?.client_ruc ?? "") || (row?.client_id ?? ""),
            },
            { field: "nombre_aceptante", headerName: "Cliente", minWidth: 220, flex: 1.4 },
            {
                field: "banco",
                headerName: "Banco",
                minWidth: 130,
                flex: 0.8,
                renderCell: (p) => {
                    const label = String(p.value ?? "-");
                    const bg = getBankColor(p.value);
                    return (
                        <Box
                            sx={{
                                px: 1,
                                py: 0.5,
                                borderRadius: 1,
                                width: "100%",
                                textAlign: "center",
                                fontWeight: 700,
                                bgcolor: bg || "transparent",
                                border: "1px solid",
                                borderColor: bg ? "transparent" : "divider",
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                                whiteSpace: "nowrap",
                            }}
                        >
                            {label}
                        </Box>
                    );
                },
            },
            { field: "condicion", headerName: "Cond.", minWidth: 110, flex: 0.7 },
            { field: "nro_unico", headerName: "N° Único", minWidth: 120, flex: 0.7 },
            { field: "nro_letra_factura", headerName: "Letra/Factura", minWidth: 140, flex: 0.8 },
            { field: "vencimiento", headerName: "Venc.", minWidth: 110, flex: 0.6 },
            { field: "moneda", headerName: "Mon.", minWidth: 90, flex: 0.5 },
            {
                field: "importe",
                headerName: "Importe",
                minWidth: 120,
                flex: 0.6,
                align: "right",
                headerAlign: "right",
                valueGetter: (_value, row) => toNumber(row?.importe),
                valueFormatter: (value) => fmtMoney(toNumber(value)),
            },
            {
                field: "saldo",
                headerName: "Saldo",
                minWidth: 120,
                flex: 0.6,
                align: "right",
                headerAlign: "right",
                valueGetter: (_value, row) =>
                    row?.saldo == null ? toNumber(row?.importe) : toNumber(row?.saldo),
                valueFormatter: (value) => fmtMoney(toNumber(value)),
            },
            {
                field: "estado_auto",
                headerName: "Estado",
                minWidth: 160,
                flex: 0.8,
                sortable: false,
                filterable: false,
                valueGetter: (_value, row) => computeDisplayStatus(row as Account).label,
                renderCell: (p) => <StatusChipAuto row={p.row as Account} />,
            },
            { field: "observaciones", headerName: "Obs.", minWidth: 180, flex: 1.1 },
            {
                field: "vendedor_show",
                headerName: "Vendedor",
                minWidth: 180,
                flex: 1,
                sortable: false,
                valueGetter: (_value, row: Account) => {
                    if (row?.vendedor) return vendorFullName(row.vendedor) || "-";
                    if (row?.vendedores) return String(row.vendedores);
                    return "-";
                },
            },
            {
                field: "actions",
                type: "actions",
                headerName: "Acciones",
                width: 120,
                getActions: (params) => {
                    const row = params.row as Account;
                    return [
                        <GridActionsCellItem
                            key="view"
                            icon={<VisibilityOutlinedIcon />}
                            label="Ver"
                            onClick={() => handleOpenView(row)}
                            showInMenu={false}
                        />,
                        <GridActionsCellItem
                            key="edit"
                            icon={<EditOutlinedIcon />}
                            label="Editar"
                            onClick={() => handleOpenEdit(row)}
                            showInMenu={false}
                        />,
                        <GridActionsCellItem
                            key="whatsapp"
                            icon={<WhatsAppIcon />}
                            label="Enviar WhatsApp"
                            onClick={() => openWhatsAppShare(row, vendorOptions)}
                            showInMenu={false}
                        />,
                    ];
                },
            },
        ];

        if (isXs) {
            const hide = new Set([
                "condicion",
                "nro_unico",
                "nro_letra_factura",
                "observaciones",
                "moneda",
                "vendedores",
            ]);
            return cols.map((c) => (hide.has(c.field) ? ({ ...c, hide: true } as any) : c));
        }
        if (isSmDown) {
            return cols.map((c) =>
                c.field === "observaciones" ? ({ ...c, hide: true } as any) : c
            );
        }
        return cols;
    }, [isXs, isSmDown, vendorOptions]);

    return (
        <Box p={{ xs: 1.5, sm: 2, md: 3 }}>
            <Stack mb={2} gap={1.5}>
                <Box sx={{ width: "100%" }}>
                    <Typography variant={isXs ? "h6" : "h5"} fontWeight={900}>
                        Cuentas por Cobrar
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                        {totals.count} registros · Importe: {fmtMoney(totals.totalImporte)} · Saldo:{" "}
                        {fmtMoney(totals.totalSaldo)} · Vencidos: {totals.vencidos}
                    </Typography>
                </Box>

                <Stack
                    direction="row"
                    gap={1}
                    flexWrap="wrap"
                    justifyContent="flex-start"
                    sx={{ width: "100%" }}
                >
                    {isXs ? (
                        <Button
                            variant="outlined"
                            startIcon={<FilterAltOutlinedIcon />}
                            onClick={() => setOpenFilters(true)}
                            fullWidth
                        >
                            Filtros
                        </Button>
                    ) : null}

                    <Button
                        variant="outlined"
                        startIcon={<DownloadOutlinedIcon />}
                        onClick={() => exportAccountsExcel(rows)}
                        disabled={loading || rows.length === 0}
                        sx={{ flex: isXs ? 1 : "unset" }}
                    >
                        Exportar
                    </Button>

                    <Button
                        variant="outlined"
                        onClick={() => setOpenImport(true)}
                        sx={{ flex: isXs ? 1 : "unset" }}
                    >
                        Importar
                    </Button>

                    <Button
                        variant="contained"
                        onClick={handleOpenCreate}
                        sx={{ flex: isXs ? 1 : "unset" }}
                    >
                        Nueva
                    </Button>

                    <Button
                        variant="outlined"
                        startIcon={<EmailOutlinedIcon />}
                        onClick={() => setOpenStatement(true)}
                        sx={{ flex: isXs ? 1 : "unset" }}
                    >
                        Estado de cuenta
                    </Button>

                    <Button
                        variant="contained"
                        color="error"
                        startIcon={<DeleteForeverOutlinedIcon />}
                        onClick={() => setOpenDeleteAll(true)}
                        disabled={loading || rows.length === 0}
                        sx={{ flex: isXs ? 1 : "unset" }}
                    >
                        Eliminar todo
                    </Button>
                </Stack>
            </Stack>

            <Card>
                <CardContent sx={{ p: { xs: 1.5, sm: 2 } }}>
                    {!isXs ? (
                        <>
                            <FiltersBar
                                isXs={isXs}
                                filters={filters}
                                setFilter={setFilter}
                                clearFilters={clearFilters}
                            />
                            <Divider sx={{ my: 2 }} />
                        </>
                    ) : null}

                    {error ? (
                        <Alert severity="error" sx={{ mb: 2 }}>
                            {error}
                        </Alert>
                    ) : null}

                    {success ? (
                        <Alert severity="success" sx={{ mb: 2 }}>
                            {success}
                        </Alert>
                    ) : null}

                    {loading ? (
                        <Box sx={{ py: 4, display: "flex", justifyContent: "center" }}>
                            <CircularProgress />
                        </Box>
                    ) : (
                        <Box sx={{ width: "100%" }}>
                            <DataGrid
                                autoHeight
                                rows={rows}
                                columns={columns}
                                getRowId={(row) => row.id}
                                pageSizeOptions={[10, 20, 50, 100]}
                                initialState={{
                                    pagination: { paginationModel: { page: 0, pageSize: 100 } },
                                }}
                                disableRowSelectionOnClick
                                density={isXs ? "compact" : "standard"}
                                onRowDoubleClick={(p) => nav(`/cuentas/${p.id}`)}
                                sx={{
                                    "& .MuiDataGrid-cell": { outline: "none" },
                                    "& .MuiDataGrid-columnHeaders": {
                                        minHeight: isXs ? 44 : 56,
                                    },
                                }}
                            />
                        </Box>
                    )}
                </CardContent>
            </Card>

            <DrawerFilters
                open={openFilters}
                onClose={() => setOpenFilters(false)}
                isXs={isXs}
                filters={filters}
                setFilter={setFilter}
                clearFilters={clearFilters}
            />

            <ViewDialog
                open={openView}
                onClose={() => setOpenView(false)}
                isXs={isXs}
                selected={selected}
                onEdit={() => {
                    if (selected) handleOpenEdit(selected);
                    setOpenView(false);
                }}
            />

            <EditDialog
                open={openEdit}
                onClose={() => setOpenEdit(false)}
                selected={selected}
                vendorOptions={vendorOptions}
                vendorLoading={vendorLoading}
                onSaved={fetchData}
            />

            <CreateDialog
                open={openCreate}
                onClose={() => setOpenCreate(false)}
                vendorOptions={vendorOptions}
                vendorLoading={vendorLoading}
                onCreated={fetchData}
            />

            <ImportDialog
                open={openImport}
                onClose={() => setOpenImport(false)}
                onImported={fetchData}
            />

            <StatementDialog
                open={openStatement}
                onClose={() => setOpenStatement(false)}
            />

            <Dialog
                open={openDeleteAll}
                onClose={() => !deletingAll && setOpenDeleteAll(false)}
                maxWidth="xs"
                fullWidth
            >
                <DialogTitle>Eliminar toda la data</DialogTitle>
                <DialogContent>
                    <DialogContentText>
                        Esta acción eliminará todos los registros de cuentas por cobrar cargados en
                        la base de datos. Esta operación no se puede deshacer.
                    </DialogContentText>
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setOpenDeleteAll(false)} disabled={deletingAll}>
                        Cancelar
                    </Button>
                    <Button
                        onClick={handleDeleteAll}
                        color="error"
                        variant="contained"
                        disabled={deletingAll}
                    >
                        {deletingAll ? "Eliminando..." : "Sí, eliminar todo"}
                    </Button>
                </DialogActions>
            </Dialog>
        </Box>
    );
}