import { useMemo, useRef, useState } from "react";
import {
    Alert,
    Box,
    Button,
    Card,
    CardContent,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    Divider,
    Drawer,
    IconButton,
    Stack,
    TextField,
    Typography,
    Chip,
    CircularProgress,
    Tabs,
    Tab,
    MenuItem,
    useMediaQuery,
    useTheme,
} from "@mui/material";

import UploadFileIcon from "@mui/icons-material/UploadFile";
import DownloadIcon from "@mui/icons-material/Download";
import AddIcon from "@mui/icons-material/Add";
import RefreshIcon from "@mui/icons-material/Refresh";
import CloseIcon from "@mui/icons-material/Close";
import VisibilityIcon from "@mui/icons-material/Visibility";
import EditIcon from "@mui/icons-material/Edit";
import FilterAltOutlinedIcon from "@mui/icons-material/FilterAltOutlined";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import Tooltip from "@mui/material/Tooltip";

import { DataGrid } from "@mui/x-data-grid";
import type { GridColDef } from "@mui/x-data-grid";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { Client, EmailsJSON } from "./types";
import { fetchClients, createClient, updateClient, importClientsExcel, exportClientsExcel } from "./api";
import { downloadBlob, TabPanel } from "./utils";

export default function Clientes() {
    const qc = useQueryClient();
    const fileRef = useRef<HTMLInputElement | null>(null);

    const theme = useTheme();
    const isXs = useMediaQuery(theme.breakpoints.down("sm"));

    const [openCreate, setOpenCreate] = useState(false);
    const [tab, setTab] = useState(0);
    const [openView, setOpenView] = useState(false);
    const [openEdit, setOpenEdit] = useState(false);
    const [selected, setSelected] = useState<Client | null>(null);

    const [msg, setMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

    // ✅ Drawer filtros mobile
    const [openFilters, setOpenFilters] = useState(false);

    // ====== FILTROS ======
    const STATUS_OPTIONS = ["", "ACTIVO", "INACTIVO"];
    const CURRENCY_OPTIONS = ["", "PEN", "USD", "EUR"];
    const DOC_OPTIONS = ["", "RUC", "DNI", "CE", "PASAPORTE"];

    const [filters, setFilters] = useState({
        q: "",
        status: "",
        bank: "",
        seller: "",
        currency: "",
        dateFrom: "",
        dateTo: "",
        docType: "",
        departamento: "",
    });

    const setFilter = (k: keyof typeof filters, v: string) => setFilters((s) => ({ ...s, [k]: v }));

    const clearFilters = () =>
        setFilters({
            q: "",
            status: "",
            bank: "",
            seller: "",
            currency: "",
            dateFrom: "",
            dateTo: "",
            docType: "",
            departamento: "",
        });

    const FiltersUI = (
        <Stack direction={{ xs: "column", md: "row" }} gap={1.2} flexWrap="wrap" sx={{ p: isXs ? 2 : 0 }}>
            <TextField
                size="small"
                label="Buscar (razón, código, ruc, dni...)"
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
                label="Moneda crédito"
                select
                value={filters.currency}
                onChange={(e) => setFilter("currency", e.target.value)}
                sx={{ minWidth: isXs ? "100%" : 170 }}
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
                label="Registro desde"
                value={filters.dateFrom}
                onChange={(e) => setFilter("dateFrom", e.target.value)}
                InputLabelProps={{ shrink: true }}
            />

            <TextField
                size="small"
                type="date"
                label="Registro hasta"
                value={filters.dateTo}
                onChange={(e) => setFilter("dateTo", e.target.value)}
                InputLabelProps={{ shrink: true }}
            />

            <TextField
                size="small"
                label="Tipo Doc"
                select
                value={filters.docType}
                onChange={(e) => setFilter("docType", e.target.value)}
                sx={{ minWidth: isXs ? "100%" : 150 }}
            >
                {DOC_OPTIONS.map((d) => (
                    <MenuItem key={d} value={d}>
                        {d || "Todos"}
                    </MenuItem>
                ))}
            </TextField>

            <TextField
                size="small"
                label="Departamento"
                value={filters.departamento}
                onChange={(e) => setFilter("departamento", e.target.value)}
                sx={{ minWidth: isXs ? "100%" : 170 }}
            />

            <Button
                variant="text"
                onClick={() => {
                    clearFilters();
                    if (isXs) setOpenFilters(false);
                }}
                sx={{ ml: { md: "auto" } }}
            >
                Limpiar filtros
            </Button>
        </Stack>
    );

    // ====== FORM ======
    const emptyForm: Partial<Client> = {
        code: "",
        razon_social: "",
        tipo_documento: "",
        ruc: "",
        dni: "",
        direccion: "",
        telefono: "",
        fax: "",
        email_raw: "",
        web: "",
        cta_cte: "",
        banco: "",
        banco_desc: "",
        forma_pago: "",
        forma_pago_desc: "",
        vendedor: "",
        vendedor_desc: "",
        giro_negocio: "",
        giro_negocio_desc: "",
        tipo_precio: "",
        tipo_precio_desc: "",
        descuento: "",
        moneda_credito: "",
        moneda_nacional: "",
        moneda_extranjera: "",
        representante: "",
        transportista: "",
        transportista_desc: "",
        zona: "",
        zona_desc: "",
        auto_digemid: "",
        estado: "ACTIVO",
        fecha_estado: "",
        fecha_registro: "",
        fecha_ultima_venta: "",
        distrito: "",
        provincia: "",
        departamento: "",
    };

    const [form, setForm] = useState<Partial<Client>>(emptyForm);
    const setField = (k: keyof Client, v: any) => setForm((s) => ({ ...s, [k]: v }));

    const { data = [], isLoading, isFetching, error, refetch } = useQuery({
        queryKey: ["clients"],
        queryFn: fetchClients,
    });

    // ====== FILTRADO FRONT ======
    const filteredRows = useMemo(() => {
        const q = filters.q.trim().toLowerCase();
        const from = filters.dateFrom ? new Date(filters.dateFrom + "T00:00:00") : null;
        const to = filters.dateTo ? new Date(filters.dateTo + "T23:59:59") : null;

        return (data ?? []).filter((c) => {
            const matchesQ =
                !q ||
                [
                    c.razon_social,
                    c.razon_social_norm,
                    c.code,
                    c.ruc,
                    c.dni,
                    c.email_raw,
                    c.telefono,
                    c.direccion,
                    c.banco,
                    c.vendedor,
                    c.departamento,
                    c.provincia,
                    c.distrito,
                ]
                    .filter(Boolean)
                    .some((x) => String(x).toLowerCase().includes(q));

            const matchesStatus = !filters.status || (c.estado ?? "") === filters.status;
            const matchesBank = !filters.bank || String(c.banco ?? "").toLowerCase().includes(filters.bank.toLowerCase());
            const matchesSeller = !filters.seller || String(c.vendedor ?? "").toLowerCase().includes(filters.seller.toLowerCase());
            const matchesCurrency = !filters.currency || (c.moneda_credito ?? "") === filters.currency;
            const matchesDocType = !filters.docType || (c.tipo_documento ?? "") === filters.docType;
            const matchesDepartamento =
                !filters.departamento || String(c.departamento ?? "").toLowerCase().includes(filters.departamento.toLowerCase());

            const cReg = c.fecha_registro ? new Date(c.fecha_registro + "T00:00:00") : null;
            const matchesDateFrom = !from || (!!cReg && cReg >= from);
            const matchesDateTo = !to || (!!cReg && cReg <= to);

            return (
                matchesQ &&
                matchesStatus &&
                matchesBank &&
                matchesSeller &&
                matchesCurrency &&
                matchesDocType &&
                matchesDepartamento &&
                matchesDateFrom &&
                matchesDateTo
            );
        });
    }, [data, filters]);

    // ====== HANDLERS ======
    const handleView = (row: Client) => {
        setSelected(row);
        setOpenView(true);
    };

    const handleEdit = (row: Client) => {
        setSelected(row);
        setForm({ ...emptyForm, ...row });
        setTab(0);
        setOpenEdit(true);
    };

    // ====== MUTATIONS ======
    const createMut = useMutation({
        mutationFn: createClient,
        onSuccess: () => {
            setMsg({ type: "success", text: "Cliente creado ✅" });
            setOpenCreate(false);
            setTab(0);
            setForm(emptyForm);
            qc.invalidateQueries({ queryKey: ["clients"] });
        },
        onError: (e: any) => setMsg({ type: "error", text: e?.response?.data?.detail ?? "Error creando cliente" }),
    });

    const updateMut = useMutation({
        mutationFn: updateClient,
        onSuccess: () => {
            setMsg({ type: "success", text: "Cliente actualizado ✅" });
            setOpenEdit(false);
            setTab(0);
            setSelected(null);
            setForm(emptyForm);
            qc.invalidateQueries({ queryKey: ["clients"] });
        },
        onError: (e: any) => setMsg({ type: "error", text: e?.response?.data?.detail ?? "Error actualizando cliente" }),
    });

    const importMut = useMutation({
        mutationFn: importClientsExcel,
        onSuccess: (r: any) => {
            setMsg({ type: "success", text: `Import listo ✅ Insertados: ${r?.inserted ?? 0} | Actualizados: ${r?.updated ?? 0}` });
            qc.invalidateQueries({ queryKey: ["clients"] });
        },
        onError: (e: any) => setMsg({ type: "error", text: e?.response?.data?.detail ?? "Error importando Excel" }),
    });

    const exportMut = useMutation({
        mutationFn: exportClientsExcel,
        onSuccess: (blob) => {
            downloadBlob(blob, "clientes.xlsx");
            setMsg({ type: "success", text: "Excel descargado ✅" });
        },
        onError: (e: any) => setMsg({ type: "error", text: e?.response?.data?.detail ?? "Error descargando Excel" }),
    });

    const columns: GridColDef[] = useMemo(
        () => [
            { field: "id", headerName: "ID", width: 90 },
            { field: "code", headerName: "Código", width: 120 },
            { field: "razon_social", headerName: "Razón Social", flex: 1, minWidth: 280 },
            { field: "razon_social_norm", headerName: "Razón (Norm)", width: 200 },
            { field: "tipo_documento", headerName: "Tipo Doc", width: 140 },
            { field: "ruc", headerName: "RUC", width: 150 },
            { field: "dni", headerName: "DNI", width: 140 },
            { field: "telefono", headerName: "Teléfono", width: 140 },
            { field: "fax", headerName: "Fax", width: 140 },
            { field: "email_raw", headerName: "Email (raw)", flex: 1, minWidth: 260 },
            {
                field: "emails",
                headerName: "Emails (JSON)",
                flex: 1,
                minWidth: 260,
                valueGetter: (params: any) => {
                    const v: EmailsJSON = params?.value;
                    if (!v) return "";
                    const primary = v.primary ? `Primary: ${v.primary}` : "";
                    const all = Array.isArray(v.all) ? v.all.join(", ") : "";
                    return [primary, all].filter(Boolean).join(" | ");
                },
            },
            { field: "web", headerName: "Web", width: 220 },
            { field: "direccion", headerName: "Dirección", flex: 1, minWidth: 260 },

            { field: "cta_cte", headerName: "Cta.Cte.", width: 120 },
            { field: "banco", headerName: "Banco", width: 140 },
            { field: "banco_desc", headerName: "Banco Desc", width: 220 },
            { field: "forma_pago", headerName: "Forma Pago", width: 160 },
            { field: "forma_pago_desc", headerName: "Forma Pago Desc", width: 220 },
            { field: "vendedor", headerName: "Vendedor", width: 140 },
            { field: "vendedor_desc", headerName: "Vendedor Desc", width: 220 },
            { field: "giro_negocio", headerName: "Giro", width: 140 },
            { field: "giro_negocio_desc", headerName: "Giro Desc", width: 220 },
            { field: "tipo_precio", headerName: "Tipo Precio", width: 160 },
            { field: "tipo_precio_desc", headerName: "Tipo Precio Desc", width: 220 },
            { field: "descuento", headerName: "Descuento", width: 120 },
            { field: "moneda_credito", headerName: "Moneda Crédito", width: 160 },
            { field: "moneda_nacional", headerName: "Moneda Nacional", width: 170 },
            { field: "moneda_extranjera", headerName: "Moneda Extranjera", width: 180 },
            { field: "representante", headerName: "Representante", width: 220 },
            { field: "transportista", headerName: "Transportista", width: 160 },
            { field: "transportista_desc", headerName: "Transportista Desc", width: 220 },
            { field: "zona", headerName: "Zona", width: 140 },
            { field: "zona_desc", headerName: "Zona Desc", width: 220 },
            { field: "auto_digemid", headerName: "Auto.Digemid", width: 150 },

            {
                field: "estado",
                headerName: "Estado",
                width: 130,
                renderCell: (p) => (
                    <Chip
                        size="small"
                        label={p.value ?? "—"}
                        sx={{
                            bgcolor: p.value === "ACTIVO" ? "rgba(0,188,211,0.18)" : "rgba(255,255,255,0.10)",
                            color: p.value === "ACTIVO" ? "#00bcd3" : "text.secondary",
                            border: "1px solid rgba(0,0,0,0.08)",
                            fontWeight: 700,
                        }}
                    />
                ),
            },

            { field: "fecha_estado", headerName: "Fecha Estado", width: 150 },
            { field: "fecha_registro", headerName: "Fecha Registro", width: 160 },
            { field: "fecha_ultima_venta", headerName: "Últ. Venta", width: 150 },

            { field: "distrito", headerName: "Distrito", width: 160 },
            { field: "provincia", headerName: "Provincia", width: 160 },
            { field: "departamento", headerName: "Departamento", width: 170 },

            { field: "created_at", headerName: "Creado", width: 190 },
            { field: "updated_at", headerName: "Actualizado", width: 190 },

            {
                field: "actions",
                headerName: "Acciones",
                width: 100,
                sortable: false,
                filterable: false,
                disableColumnMenu: true,
                align: "center",
                headerAlign: "center",
                renderCell: (params) => {
                    const row = params.row as Client;
                    return (
                        <Stack direction="row" spacing={0.5}>
                            <Tooltip title="Ver">
                                <IconButton size="small" onClick={() => handleView(row)}>
                                    <VisibilityIcon fontSize="small" />
                                </IconButton>
                            </Tooltip>

                            <Tooltip title="Editar">
                                <IconButton size="small" onClick={() => handleEdit(row)}>
                                    <EditIcon fontSize="small" />
                                </IconButton>
                            </Tooltip>
                        </Stack>
                    );
                },
            },
        ],
        []
    );

    const columnVisibilityModel = useMemo(
        () => ({
            razon_social_norm: false,
            tipo_documento: false,
        }),
        []
    );

    const renderClientForm = () => (
        <>
            <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ mb: 1 }}>
                <Tab label="Identidad" />
                <Tab label="Contacto" />
                <Tab label="Comercial" />
                <Tab label="Ubicación" />
                <Tab label="Fechas/Estado" />
            </Tabs>

            <TabPanel value={tab} index={0}>
                <Stack spacing={2}>
                    <Stack direction="row" spacing={2}>
                        <TextField label="Código" value={form.code ?? ""} onChange={(e) => setField("code", e.target.value)} fullWidth />
                        <TextField
                            select
                            label="Tipo Documento"
                            value={form.tipo_documento ?? ""}
                            onChange={(e) => setField("tipo_documento", e.target.value)}
                            fullWidth
                        >
                            <MenuItem value="">—</MenuItem>
                            <MenuItem value="RUC">RUC</MenuItem>
                            <MenuItem value="DNI">DNI</MenuItem>
                            <MenuItem value="CE">CE</MenuItem>
                            <MenuItem value="PASAPORTE">PASAPORTE</MenuItem>
                        </TextField>
                    </Stack>

                    <TextField
                        label="Razón Social *"
                        value={form.razon_social ?? ""}
                        onChange={(e) => setField("razon_social", e.target.value)}
                        required
                        fullWidth
                    />

                    <Stack direction="row" spacing={2}>
                        <TextField label="RUC" value={form.ruc ?? ""} onChange={(e) => setField("ruc", e.target.value)} fullWidth />
                        <TextField label="DNI" value={form.dni ?? ""} onChange={(e) => setField("dni", e.target.value)} fullWidth />
                    </Stack>
                </Stack>
            </TabPanel>

            <TabPanel value={tab} index={1}>
                <Stack spacing={2}>
                    <Stack direction="row" spacing={2}>
                        <TextField label="Teléfono" value={form.telefono ?? ""} onChange={(e) => setField("telefono", e.target.value)} fullWidth />
                        <TextField label="Fax" value={form.fax ?? ""} onChange={(e) => setField("fax", e.target.value)} fullWidth />
                    </Stack>
                    <TextField label="Email (raw)" value={form.email_raw ?? ""} onChange={(e) => setField("email_raw", e.target.value)} fullWidth />
                    <TextField label="Web" value={form.web ?? ""} onChange={(e) => setField("web", e.target.value)} fullWidth />
                    <TextField label="Dirección" value={form.direccion ?? ""} onChange={(e) => setField("direccion", e.target.value)} fullWidth multiline minRows={3} />
                </Stack>
            </TabPanel>

            <TabPanel value={tab} index={2}>
                <Stack spacing={2}>
                    <Stack direction="row" spacing={2}>
                        <TextField label="Banco" value={form.banco ?? ""} onChange={(e) => setField("banco", e.target.value)} fullWidth />
                        <TextField label="Vendedor" value={form.vendedor ?? ""} onChange={(e) => setField("vendedor", e.target.value)} fullWidth />
                    </Stack>
                    <Stack direction="row" spacing={2}>
                        <TextField label="Moneda Crédito" value={form.moneda_credito ?? ""} onChange={(e) => setField("moneda_credito", e.target.value)} fullWidth />
                        <TextField label="Moneda Nacional" value={form.moneda_nacional ?? ""} onChange={(e) => setField("moneda_nacional", e.target.value)} fullWidth />
                        <TextField label="Moneda Extranjera" value={form.moneda_extranjera ?? ""} onChange={(e) => setField("moneda_extranjera", e.target.value)} fullWidth />
                    </Stack>
                </Stack>
            </TabPanel>

            <TabPanel value={tab} index={3}>
                <Stack spacing={2}>
                    <Stack direction="row" spacing={2}>
                        <TextField label="Departamento" value={form.departamento ?? ""} onChange={(e) => setField("departamento", e.target.value)} fullWidth />
                        <TextField label="Provincia" value={form.provincia ?? ""} onChange={(e) => setField("provincia", e.target.value)} fullWidth />
                        <TextField label="Distrito" value={form.distrito ?? ""} onChange={(e) => setField("distrito", e.target.value)} fullWidth />
                    </Stack>
                </Stack>
            </TabPanel>

            <TabPanel value={tab} index={4}>
                <Stack spacing={2}>
                    <Stack direction="row" spacing={2}>
                        <TextField label="Estado" value={form.estado ?? ""} onChange={(e) => setField("estado", e.target.value)} fullWidth />
                        <TextField
                            type="date"
                            label="Fecha Registro"
                            value={form.fecha_registro ?? ""}
                            onChange={(e) => setField("fecha_registro", e.target.value)}
                            fullWidth
                            InputLabelProps={{ shrink: true }}
                        />
                    </Stack>
                </Stack>
            </TabPanel>
        </>
    );

    return (
        <Box sx={{ p: 3 }}>
            <Stack direction="row" justifyContent="space-between" alignItems="center" gap={2} flexWrap="wrap">
                <Box>
                    <Typography variant="h5" fontWeight={900}>
                        Clientes
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                        Tabla completa (según tu modelo) + filtros avanzados
                    </Typography>
                </Box>

                <Stack direction="row" gap={1.2} alignItems="center" flexWrap="wrap">
                    {isXs ? (
                        <Button variant="outlined" startIcon={<FilterAltOutlinedIcon />} onClick={() => setOpenFilters(true)}>
                            Filtros
                        </Button>
                    ) : null}

                    <input
                        ref={fileRef}
                        type="file"
                        accept=".xlsx"
                        hidden
                        onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) importMut.mutate(f);
                            if (fileRef.current) fileRef.current.value = "";
                        }}
                    />

                    <Button
                        variant="contained"
                        startIcon={importMut.isPending ? <CircularProgress size={16} sx={{ color: "white" }} /> : <UploadFileIcon />}
                        onClick={() => fileRef.current?.click()}
                        disabled={importMut.isPending}
                        sx={{ fontWeight: 900, textTransform: "none", borderRadius: 2 }}
                    >
                        Importar Excel
                    </Button>

                    <Button
                        variant="contained"
                        startIcon={exportMut.isPending ? <CircularProgress size={16} sx={{ color: "white" }} /> : <DownloadIcon />}
                        onClick={() => exportMut.mutate()}
                        disabled={exportMut.isPending}
                        sx={{ fontWeight: 900, textTransform: "none", borderRadius: 2 }}
                    >
                        Descargar Excel
                    </Button>

                    <Button
                        variant="outlined"
                        startIcon={<AddIcon />}
                        onClick={() => {
                            setForm(emptyForm);
                            setTab(0);
                            setOpenCreate(true);
                        }}
                        sx={{ fontWeight: 900, textTransform: "none", borderRadius: 2 }}
                    >
                        Nuevo cliente
                    </Button>

                    <IconButton onClick={() => refetch()} disabled={isFetching}>
                        <RefreshIcon />
                    </IconButton>
                </Stack>
            </Stack>

            <Divider sx={{ my: 2 }} />

            {msg && (
                <Alert
                    severity={msg.type}
                    sx={{ mb: 2 }}
                    action={
                        <IconButton size="small" onClick={() => setMsg(null)}>
                            <CloseIcon fontSize="small" />
                        </IconButton>
                    }
                >
                    {msg.text}
                </Alert>
            )}

            {error && <Alert severity="error">Error cargando clientes</Alert>}

            <Card>
                <CardContent>
                    {!isXs ? (
                        <>
                            {FiltersUI}
                            <Divider sx={{ my: 2 }} />
                        </>
                    ) : null}

                    <Box sx={{ height: 650, width: "100%" }}>
                        <DataGrid
                            rows={filteredRows}
                            columns={columns}
                            loading={isLoading || isFetching}
                            pageSizeOptions={[10, 25, 50, 100]}
                            initialState={{
                                pagination: { paginationModel: { pageSize: 100, page: 0 } },
                                columns: { columnVisibilityModel },
                            }}
                            disableRowSelectionOnClick
                            sortingOrder={["asc", "desc"]}
                        />
                    </Box>
                </CardContent>
            </Card>

            {/* Drawer filtros móvil */}
            <Drawer anchor="right" open={openFilters} onClose={() => setOpenFilters(false)}>
                <Box sx={{ width: { xs: 320, sm: 360 }, p: 2 }}>
                    <Stack direction="row" alignItems="center" justifyContent="space-between" mb={1}>
                        <Typography fontWeight={900}>Filtros</Typography>
                        <IconButton onClick={() => setOpenFilters(false)}>
                            <CloseRoundedIcon />
                        </IconButton>
                    </Stack>
                    <Divider sx={{ mb: 2 }} />
                    {FiltersUI}
                </Box>
            </Drawer>

            {/* Modal Crear */}
            <Dialog open={openCreate} onClose={() => setOpenCreate(false)} fullWidth maxWidth="md">
                <DialogTitle sx={{ fontWeight: 900 }}>Nuevo Cliente</DialogTitle>
                <DialogContent dividers>{renderClientForm()}</DialogContent>
                <DialogActions>
                    <Button onClick={() => setOpenCreate(false)} sx={{ textTransform: "none" }}>
                        Cancelar
                    </Button>
                    <Button
                        variant="contained"
                        onClick={() => createMut.mutate(form)}
                        disabled={!String(form.razon_social ?? "").trim() || createMut.isPending}
                        sx={{ fontWeight: 900, textTransform: "none", borderRadius: 2 }}
                    >
                        {createMut.isPending ? "Guardando…" : "Crear"}
                    </Button>
                </DialogActions>
            </Dialog>

            {/* Modal Ver */}
            <Dialog open={openView} onClose={() => setOpenView(false)} fullWidth maxWidth="md">
                <DialogTitle sx={{ fontWeight: 900 }}>Ver Cliente {selected ? `#${selected.id}` : ""}</DialogTitle>
                <DialogContent dividers>
                    {!selected ? (
                        <Typography variant="body2">No hay cliente seleccionado.</Typography>
                    ) : (
                        <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 2 }}>
                            <TextField label="Código" value={selected.code ?? ""} fullWidth disabled />
                            <TextField label="Razón Social" value={selected.razon_social ?? ""} fullWidth disabled />
                            <TextField label="Tipo Documento" value={selected.tipo_documento ?? ""} fullWidth disabled />
                            <TextField label="RUC" value={selected.ruc ?? ""} fullWidth disabled />
                            <TextField label="DNI" value={selected.dni ?? ""} fullWidth disabled />
                            <TextField label="Teléfono" value={selected.telefono ?? ""} fullWidth disabled />
                            <TextField label="Email (raw)" value={selected.email_raw ?? ""} fullWidth disabled />
                            <TextField label="Banco" value={selected.banco ?? ""} fullWidth disabled />
                            <TextField label="Vendedor" value={selected.vendedor ?? ""} fullWidth disabled />
                            <TextField label="Estado" value={selected.estado ?? ""} fullWidth disabled />
                            <TextField label="Departamento" value={selected.departamento ?? ""} fullWidth disabled />
                        </Box>
                    )}
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setOpenView(false)} sx={{ textTransform: "none" }}>
                        Cerrar
                    </Button>
                </DialogActions>
            </Dialog>

            {/* Modal Editar */}
            <Dialog open={openEdit} onClose={() => setOpenEdit(false)} fullWidth maxWidth="md">
                <DialogTitle sx={{ fontWeight: 900 }}>Editar Cliente {selected ? `#${selected.id}` : ""}</DialogTitle>
                <DialogContent dividers>{renderClientForm()}</DialogContent>
                <DialogActions>
                    <Button onClick={() => setOpenEdit(false)} sx={{ textTransform: "none" }}>
                        Cancelar
                    </Button>
                    <Button
                        variant="contained"
                        onClick={() => {
                            if (!selected?.id) return;
                            updateMut.mutate({ id: selected.id, payload: form });
                        }}
                        disabled={!selected?.id || !String(form.razon_social ?? "").trim() || updateMut.isPending}
                        sx={{ fontWeight: 900, textTransform: "none", borderRadius: 2 }}
                    >
                        {updateMut.isPending ? "Guardando…" : "Guardar"}
                    </Button>
                </DialogActions>
            </Dialog>
        </Box>
    );
}