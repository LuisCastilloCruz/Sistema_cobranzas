// frontend/src/pages/Vendedores.tsx
import { useMemo, useState } from "react";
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
  MenuItem,
  Stack,
  TextField,
  Typography,
  Chip,
  CircularProgress,
  Tooltip,
  useMediaQuery,
  useTheme,
} from "@mui/material";

import AddIcon from "@mui/icons-material/Add";
import RefreshIcon from "@mui/icons-material/Refresh";
import CloseIcon from "@mui/icons-material/Close";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import VisibilityIcon from "@mui/icons-material/Visibility";
import EditIcon from "@mui/icons-material/Edit";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import ToggleOnIcon from "@mui/icons-material/ToggleOn";
import ToggleOffIcon from "@mui/icons-material/ToggleOff";
import FilterAltOutlinedIcon from "@mui/icons-material/FilterAltOutlined";

import { DataGrid } from "@mui/x-data-grid";
import type { GridColDef } from "@mui/x-data-grid";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { http } from "../api/http";

// ✅ Ajusta si tu backend usa otro path:
// const BASE = "/api/v1/vendedores";
const BASE = "/vendedores";

type Vendedor = {
  id: number;
  codigo?: string | null;
  nombres: string;
  apellidos: string;
  telefono?: string | null;
  email?: string | null;
  activo: boolean;
  created_at?: string | null;
  updated_at?: string | null;
};

// ===== API =====
async function fetchVendedores(): Promise<Vendedor[]> {
  const res = await http.get(BASE);
  return res.data;
}

async function createVendedor(payload: Partial<Vendedor>) {
  const res = await http.post(BASE, payload);
  return res.data;
}

async function updateVendedor(args: { id: number; payload: Partial<Vendedor> }) {
  const res = await http.put(`${BASE}/${args.id}`, args.payload);
  return res.data;
}

async function deleteVendedor(id: number) {
  const res = await http.delete(`${BASE}/${id}`);
  return res.data;
}

// ===== UI helpers =====
function TabPanel(props: { value: number; index: number; children: React.ReactNode }) {
  const { value, index, children } = props;
  if (value !== index) return null;
  return <Box sx={{ pt: 2 }}>{children}</Box>;
}

export default function Vendedores() {
  const qc = useQueryClient();

  const theme = useTheme();
  const isXs = useMediaQuery(theme.breakpoints.down("sm"));

  const [msg, setMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Dialogs
  const [openCreate, setOpenCreate] = useState(false);
  const [openView, setOpenView] = useState(false);
  const [openEdit, setOpenEdit] = useState(false);
  const [selected, setSelected] = useState<Vendedor | null>(null);

  // Drawer filtros mobile
  const [openFilters, setOpenFilters] = useState(false);

  // ===== FILTROS =====
  const ACTIVE_OPTIONS = ["", "true", "false"] as const;

  const [filters, setFilters] = useState({
    q: "",
    activo: "" as "" | "true" | "false",
  });

  const setFilter = (k: keyof typeof filters, v: string) => setFilters((s) => ({ ...s, [k]: v as any }));
  const clearFilters = () => setFilters({ q: "", activo: "" });

  const FiltersUI = (
    <Stack direction={{ xs: "column", md: "row" }} gap={1.2} flexWrap="wrap" sx={{ p: isXs ? 2 : 0 }}>
      <TextField
        size="small"
        label="Buscar (nombres, apellidos, código, email, teléfono)"
        value={filters.q}
        onChange={(e) => setFilter("q", e.target.value)}
        sx={{ minWidth: isXs ? "100%" : 320 }}
      />

      <TextField
        size="small"
        label="Activo"
        select
        value={filters.activo}
        onChange={(e) => setFilter("activo", e.target.value)}
        sx={{ minWidth: isXs ? "100%" : 160 }}
      >
        {ACTIVE_OPTIONS.map((v) => (
          <MenuItem key={v} value={v}>
            {v === "" ? "Todos" : v === "true" ? "Activos" : "Inactivos"}
          </MenuItem>
        ))}
      </TextField>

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

  // ===== FORM =====
  const emptyForm: Partial<Vendedor> = {
    codigo: "",
    nombres: "",
    apellidos: "",
    telefono: "",
    email: "",
    activo: true,
  };

  const [form, setForm] = useState<Partial<Vendedor>>(emptyForm);
  const setField = (k: keyof Vendedor, v: any) => setForm((s) => ({ ...s, [k]: v }));

  // ===== QUERY =====
  const { data = [], isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ["vendedores"],
    queryFn: fetchVendedores,
  });

  // ===== FILTRADO FRONT =====
  const filteredRows = useMemo(() => {
    const q = filters.q.trim().toLowerCase();
    const act = filters.activo;

    return (data ?? []).filter((v) => {
      const matchesQ =
        !q ||
        [v.nombres, v.apellidos, v.codigo, v.email, v.telefono]
          .filter(Boolean)
          .some((x) => String(x).toLowerCase().includes(q));

      const matchesActivo = !act || String(!!v.activo) === act;

      return matchesQ && matchesActivo;
    });
  }, [data, filters]);

  // ===== HANDLERS =====
  const handleView = (row: Vendedor) => {
    setSelected(row);
    setOpenView(true);
  };

  const handleEdit = (row: Vendedor) => {
    setSelected(row);
    setForm({ ...emptyForm, ...row });
    setOpenEdit(true);
  };

  // ===== MUTATIONS =====
  const createMut = useMutation({
    mutationFn: createVendedor,
    onSuccess: () => {
      setMsg({ type: "success", text: "Vendedor creado ✅" });
      setOpenCreate(false);
      setForm(emptyForm);
      qc.invalidateQueries({ queryKey: ["vendedores"] });
    },
    onError: (e: any) => setMsg({ type: "error", text: e?.response?.data?.detail ?? "Error creando vendedor" }),
  });

  const updateMut = useMutation({
    mutationFn: updateVendedor,
    onSuccess: () => {
      setMsg({ type: "success", text: "Vendedor actualizado ✅" });
      setOpenEdit(false);
      setSelected(null);
      setForm(emptyForm);
      qc.invalidateQueries({ queryKey: ["vendedores"] });
    },
    onError: (e: any) => setMsg({ type: "error", text: e?.response?.data?.detail ?? "Error actualizando vendedor" }),
  });

  const deleteMut = useMutation({
    mutationFn: deleteVendedor,
    onSuccess: () => {
      setMsg({ type: "success", text: "Vendedor eliminado ✅" });
      qc.invalidateQueries({ queryKey: ["vendedores"] });
    },
    onError: (e: any) => setMsg({ type: "error", text: e?.response?.data?.detail ?? "Error eliminando vendedor" }),
  });

  const toggleActivoMut = useMutation({
    mutationFn: async (row: Vendedor) => {
      return updateVendedor({ id: row.id, payload: { activo: !row.activo } });
    },
    onSuccess: () => {
      setMsg({ type: "success", text: "Estado actualizado ✅" });
      qc.invalidateQueries({ queryKey: ["vendedores"] });
    },
    onError: (e: any) => setMsg({ type: "error", text: e?.response?.data?.detail ?? "Error cambiando estado" }),
  });

  // ===== COLUMNS =====
  const columns: GridColDef[] = useMemo(
    () => [
      { field: "id", headerName: "ID", width: 90 },

      { field: "codigo", headerName: "Código", width: 140 },

      {
        field: "nombre",
        headerName: "Nombre",
        flex: 1,
        minWidth: 260,
        sortable: false,
        renderCell: (params) => {
          const r = params.row as Vendedor;
          const full = `${r.nombres ?? ""} ${r.apellidos ?? ""}`.trim();
          return full || "—";
        },
      },

      { field: "email", headerName: "Email", flex: 1, minWidth: 220 },
      { field: "telefono", headerName: "Teléfono", width: 160 },

      {
        field: "activo",
        headerName: "Estado",
        width: 130,
        renderCell: (p) => (
          <Chip
            size="small"
            label={p.value ? "ACTIVO" : "INACTIVO"}
            sx={{
              bgcolor: p.value ? "rgba(0,188,211,0.18)" : "rgba(255,152,0,0.14)",
              color: p.value ? "#00bcd3" : "text.secondary",
              border: "1px solid rgba(0,0,0,0.08)",
              fontWeight: 900,
            }}
          />
        ),
      },

      { field: "created_at", headerName: "Creado", width: 190 },
      { field: "updated_at", headerName: "Actualizado", width: 190 },

      {
        field: "actions",
        headerName: "Acciones",
        width: 150,
        sortable: false,
        filterable: false,
        disableColumnMenu: true,
        align: "center",
        headerAlign: "center",
        renderCell: (params) => {
          const row = params.row as Vendedor;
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

              <Tooltip title={row.activo ? "Desactivar" : "Activar"}>
                <IconButton size="small" onClick={() => toggleActivoMut.mutate(row)} disabled={toggleActivoMut.isPending}>
                  {row.activo ? <ToggleOffIcon fontSize="small" /> : <ToggleOnIcon fontSize="small" />}
                </IconButton>
              </Tooltip>

              <Tooltip title="Borrar">
                <IconButton
                  size="small"
                  onClick={() => {
                    const ok = confirm(`¿Borrar a ${row.nombres} ${row.apellidos}?`);
                    if (ok) deleteMut.mutate(row.id);
                  }}
                  disabled={deleteMut.isPending}
                >
                  <DeleteOutlineIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            </Stack>
          );
        },
      },
    ],
    [deleteMut, toggleActivoMut]
  );

  const columnVisibilityModel = useMemo(
    () => ({
      created_at: !isXs, // en mobile lo ocultamos
      updated_at: false,
      email: !isXs,
    }),
    [isXs]
  );

  const renderForm = () => (
    <Stack spacing={2} sx={{ mt: 1 }}>
      <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
        <TextField
          label="Código"
          value={form.codigo ?? ""}
          onChange={(e) => setField("codigo", e.target.value)}
          fullWidth
        />
        <TextField
          label="Teléfono"
          value={form.telefono ?? ""}
          onChange={(e) => setField("telefono", e.target.value)}
          fullWidth
        />
      </Stack>

      <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
        <TextField
          label="Nombres *"
          value={form.nombres ?? ""}
          onChange={(e) => setField("nombres", e.target.value)}
          fullWidth
          required
        />
        <TextField
          label="Apellidos *"
          value={form.apellidos ?? ""}
          onChange={(e) => setField("apellidos", e.target.value)}
          fullWidth
          required
        />
      </Stack>

      <TextField
        label="Email"
        value={form.email ?? ""}
        onChange={(e) => setField("email", e.target.value)}
        fullWidth
      />

      <TextField
        label="Activo"
        select
        value={String(form.activo ?? true)}
        onChange={(e) => setField("activo", e.target.value === "true")}
        fullWidth
      >
        <MenuItem value="true">ACTIVO</MenuItem>
        <MenuItem value="false">INACTIVO</MenuItem>
      </TextField>
    </Stack>
  );

  return (
    <Box sx={{ p: 3 }}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" gap={2} flexWrap="wrap">
        <Box>
          <Typography variant="h5" fontWeight={900}>
            Vendedores
          </Typography>
          <Typography variant="body2" color="text.secondary">
            CRUD + filtros + responsive (MUI DataGrid)
          </Typography>
        </Box>

        <Stack direction="row" gap={1.2} alignItems="center" flexWrap="wrap">
          {isXs ? (
            <Button variant="outlined" startIcon={<FilterAltOutlinedIcon />} onClick={() => setOpenFilters(true)}>
              Filtros
            </Button>
          ) : null}

          <Button
            variant="outlined"
            startIcon={<AddIcon />}
            onClick={() => {
              setForm(emptyForm);
              setOpenCreate(true);
            }}
            sx={{ fontWeight: 900, textTransform: "none", borderRadius: 2 }}
          >
            Nuevo vendedor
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

      {error && <Alert severity="error">Error cargando vendedores</Alert>}

      <Card>
        <CardContent>
          {/* filtros desktop */}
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
                pagination: { paginationModel: { pageSize: 25, page: 0 } },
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
        <DialogTitle sx={{ fontWeight: 900 }}>Nuevo Vendedor</DialogTitle>
        <DialogContent dividers>{renderForm()}</DialogContent>
        <DialogActions>
          <Button onClick={() => setOpenCreate(false)} sx={{ textTransform: "none" }}>
            Cancelar
          </Button>
          <Button
            variant="contained"
            onClick={() => createMut.mutate(form)}
            disabled={!String(form.nombres ?? "").trim() || !String(form.apellidos ?? "").trim() || createMut.isPending}
            sx={{ fontWeight: 900, textTransform: "none", borderRadius: 2 }}
          >
            {createMut.isPending ? <CircularProgress size={16} sx={{ color: "white", mr: 1 }} /> : null}
            {createMut.isPending ? "Guardando…" : "Crear"}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Modal Ver */}
      <Dialog open={openView} onClose={() => setOpenView(false)} fullWidth maxWidth="md">
        <DialogTitle sx={{ fontWeight: 900 }}>
          Ver Vendedor {selected ? `#${selected.id}` : ""}
        </DialogTitle>
        <DialogContent dividers>
          {!selected ? (
            <Typography variant="body2">No hay vendedor seleccionado.</Typography>
          ) : (
            <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 2 }}>
              <TextField label="Código" value={selected.codigo ?? ""} fullWidth disabled />
              <TextField label="Activo" value={selected.activo ? "ACTIVO" : "INACTIVO"} fullWidth disabled />
              <TextField label="Nombres" value={selected.nombres ?? ""} fullWidth disabled />
              <TextField label="Apellidos" value={selected.apellidos ?? ""} fullWidth disabled />
              <TextField label="Teléfono" value={selected.telefono ?? ""} fullWidth disabled />
              <TextField label="Email" value={selected.email ?? ""} fullWidth disabled />
              <TextField label="Creado" value={selected.created_at ?? ""} fullWidth disabled />
              <TextField label="Actualizado" value={selected.updated_at ?? ""} fullWidth disabled />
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
        <DialogTitle sx={{ fontWeight: 900 }}>
          Editar Vendedor {selected ? `#${selected.id}` : ""}
        </DialogTitle>
        <DialogContent dividers>{renderForm()}</DialogContent>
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
            disabled={
              !selected?.id ||
              !String(form.nombres ?? "").trim() ||
              !String(form.apellidos ?? "").trim() ||
              updateMut.isPending
            }
            sx={{ fontWeight: 900, textTransform: "none", borderRadius: 2 }}
          >
            {updateMut.isPending ? <CircularProgress size={16} sx={{ color: "white", mr: 1 }} /> : null}
            {updateMut.isPending ? "Guardando…" : "Guardar"}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}