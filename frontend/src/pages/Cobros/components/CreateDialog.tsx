import React, { useEffect, useMemo, useState } from "react";
import {
    Alert,
    Button,
    CircularProgress,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    MenuItem,
    Stack,
    Tab,
    Tabs,
    TextField,
} from "@mui/material";
import Autocomplete from "@mui/material/Autocomplete";

import type { Account, ClientOption, Vendor } from "../types";
import { fetchClients, http } from "../api";
import { CURRENCY_OPTIONS, STATUS_OPTIONS, optionLabel, toNumber, vendorLabel } from "../utils";

function TabPanel(props: { value: number; index: number; children: React.ReactNode }) {
    const { value, index, children } = props;
    if (value !== index) return null;
    return <div style={{ paddingTop: 12 }}>{children}</div>;
}

export default function CreateDialog({
    open,
    onClose,
    vendorOptions,
    vendorLoading,
    onCreated,
}: {
    open: boolean;
    onClose: () => void;
    vendorOptions: Vendor[];
    vendorLoading: boolean;
    onCreated: () => Promise<void> | void;
}) {
    const [tab, setTab] = useState(0);
    const [creating, setCreating] = useState(false);
    const [msg, setMsg] = useState("");

    const [form, setForm] = useState<Partial<Account> & { client_ruc?: string }>({});
    const [selectedClient, setSelectedClient] = useState<ClientOption | null>(null);

    const [clientQuery, setClientQuery] = useState("");
    const [clientOptions, setClientOptions] = useState<ClientOption[]>([]);
    const [clientLoading, setClientLoading] = useState(false);

    const selectedVendor = useMemo(() => {
        const vid = Number(form.vendedor_id);
        if (!Number.isFinite(vid) || vid <= 0) return null;
        return vendorOptions.find((v) => v.id === vid) ?? null;
    }, [form.vendedor_id, vendorOptions]);

    useEffect(() => {
        if (!open) return;
        setMsg("");
        setTab(0);
        setSelectedClient(null);
        setClientQuery("");
        setClientOptions([]);
        setForm({
            client_id: null,
            client_ruc: "",
            nombre_aceptante: "",
            banco: "",
            condicion: "",
            vendedor_id: null,
            vendedores: "",
            nro_unico: "",
            nro_letra_factura: "",
            vencimiento: "",
            moneda: "",
            importe: "",
            saldo: "",
            estado: "",
            observaciones: "",
        });
    }, [open]);

    useEffect(() => {
        let alive = true;
        const q = clientQuery.trim();
        if (q.length < 2) {
            setClientOptions([]);
            setClientLoading(false);
            return;
        }

        setClientLoading(true);
        const t = setTimeout(async () => {
            try {
                const opts = await fetchClients(q);
                if (!alive) return;
                setClientOptions(opts);
            } catch {
                if (!alive) return;
                setClientOptions([]);
            } finally {
                if (!alive) return;
                setClientLoading(false);
            }
        }, 250);

        return () => {
            alive = false;
            clearTimeout(t);
        };
    }, [clientQuery]);

    async function handleCreate() {
        setCreating(true);
        setMsg("");

        try {
            const { client_ruc, ...payload } = form as any;

            const cliente = String(payload.nombre_aceptante ?? "").trim();
            const cid = payload.client_id;

            if (!cliente && !cid) {
                setMsg("⚠️ Selecciona un cliente (RUC) o escribe el nombre del cliente.");
                setCreating(false);
                return;
            }

            const est = String(payload.estado ?? "").trim();
            const estadoFinal = est.toLowerCase() === "pagado" || est.toLowerCase() === "anulado" ? est : null;

            await http.post("/accounts-receivable", {
                ...payload,
                estado: estadoFinal,
                importe: payload.importe === "" ? null : toNumber(payload.importe),
                saldo: payload.saldo === "" ? null : toNumber(payload.saldo),
            });

            setMsg("✅ Creado correctamente");
            onClose();
            await onCreated();
        } catch (e: any) {
            setMsg(e?.response?.data?.detail ?? e?.message ?? "Error creando cuenta");
        } finally {
            setCreating(false);
        }
    }

    return (
        <Dialog open={open} onClose={() => (creating ? null : onClose())} fullWidth maxWidth="md">
            <DialogTitle sx={{ fontWeight: 900 }}>Nueva cuenta</DialogTitle>

            <DialogContent dividers>
                {msg ? (
                    <Alert sx={{ mb: 2 }} severity={msg.toLowerCase().includes("error") || msg.includes("⚠️") ? "error" : "success"}>
                        {msg}
                    </Alert>
                ) : null}

                <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ mb: 1 }}>
                    <Tab label="Cliente" />
                    <Tab label="Documento" />
                    <Tab label="Montos" />
                    <Tab label="Seguimiento" />
                </Tabs>

                <TabPanel value={tab} index={0}>
                    <Stack gap={1.5}>
                        <Autocomplete
                            freeSolo
                            options={clientOptions}
                            loading={clientLoading}
                            filterOptions={(x) => x}
                            getOptionLabel={optionLabel as any}
                            isOptionEqualToValue={(a: any, b: any) => a.id === b.id}
                            value={selectedClient}
                            onChange={(_, opt: any) => {
                                setSelectedClient(opt);
                                if (!opt) return;
                                setForm((p) => ({ ...p, client_id: opt.id, client_ruc: opt.ruc, nombre_aceptante: opt.nombre }));
                            }}
                            inputValue={(form.client_ruc ?? "") as any}
                            onInputChange={(_, v, reason) => {
                                if (reason !== "input") return;
                                setForm((p) => ({ ...p, client_ruc: v }));
                                setClientQuery(v);
                            }}
                            renderInput={(params) => (
                                <TextField
                                    {...params}
                                    size="small"
                                    label="RUC"
                                    placeholder="Escribe RUC... (te sugiere)"
                                    InputProps={{
                                        ...params.InputProps,
                                        endAdornment: (
                                            <>
                                                {clientLoading ? <CircularProgress size={16} /> : null}
                                                {params.InputProps.endAdornment}
                                            </>
                                        ),
                                    }}
                                />
                            )}
                        />

                        <Autocomplete
                            freeSolo
                            options={clientOptions}
                            loading={clientLoading}
                            filterOptions={(x) => x}
                            getOptionLabel={optionLabel as any}
                            isOptionEqualToValue={(a: any, b: any) => a.id === b.id}
                            value={selectedClient}
                            onChange={(_, opt: any) => {
                                setSelectedClient(opt);
                                if (!opt) return;
                                setForm((p) => ({ ...p, client_id: opt.id, client_ruc: opt.ruc, nombre_aceptante: opt.nombre }));
                            }}
                            inputValue={form.nombre_aceptante ?? ""}
                            onInputChange={(_, v, reason) => {
                                if (reason !== "input") return;
                                setForm((p) => ({ ...p, nombre_aceptante: v }));
                                setClientQuery(v);
                            }}
                            renderInput={(params) => (
                                <TextField
                                    {...params}
                                    size="small"
                                    label="Cliente"
                                    placeholder="Escribe nombre... (te sugiere)"
                                    InputProps={{
                                        ...params.InputProps,
                                        endAdornment: (
                                            <>
                                                {clientLoading ? <CircularProgress size={16} /> : null}
                                                {params.InputProps.endAdornment}
                                            </>
                                        ),
                                    }}
                                />
                            )}
                        />

                        <Stack direction={{ xs: "column", sm: "row" }} gap={1.2}>
                            <TextField size="small" label="Banco" value={form.banco ?? ""} onChange={(e) => setForm((p) => ({ ...p, banco: e.target.value }))} fullWidth />
                            <TextField size="small" label="Condición" value={form.condicion ?? ""} onChange={(e) => setForm((p) => ({ ...p, condicion: e.target.value }))} fullWidth />
                        </Stack>
                    </Stack>
                </TabPanel>

                <TabPanel value={tab} index={1}>
                    <Stack gap={1.5}>
                        <Stack direction={{ xs: "column", sm: "row" }} gap={1.2}>
                            <TextField size="small" label="N° Único" value={form.nro_unico ?? ""} onChange={(e) => setForm((p) => ({ ...p, nro_unico: e.target.value }))} fullWidth />
                            <TextField size="small" label="Letra/Factura" value={form.nro_letra_factura ?? ""} onChange={(e) => setForm((p) => ({ ...p, nro_letra_factura: e.target.value }))} fullWidth />
                        </Stack>

                        <Stack direction={{ xs: "column", sm: "row" }} gap={1.2}>
                            <TextField
                                size="small"
                                type="date"
                                label="Vencimiento"
                                value={(form.vencimiento as any) ?? ""}
                                onChange={(e) => setForm((p) => ({ ...p, vencimiento: e.target.value }))}
                                InputLabelProps={{ shrink: true }}
                                fullWidth
                            />

                            <TextField
                                size="small"
                                label="Moneda"
                                select
                                value={(form.moneda as any) ?? ""}
                                onChange={(e) => setForm((p) => ({ ...p, moneda: e.target.value }))}
                                fullWidth
                            >
                                {CURRENCY_OPTIONS.map((c) => (
                                    <MenuItem key={c} value={c}>
                                        {c || "Todas"}
                                    </MenuItem>
                                ))}
                            </TextField>
                        </Stack>
                    </Stack>
                </TabPanel>

                <TabPanel value={tab} index={2}>
                    <Stack gap={1.5}>
                        <Stack direction={{ xs: "column", sm: "row" }} gap={1.2}>
                            <TextField size="small" label="Importe" value={(form.importe as any) ?? ""} onChange={(e) => setForm((p) => ({ ...p, importe: e.target.value }))} fullWidth />
                            <TextField size="small" label="Saldo" value={(form.saldo as any) ?? ""} onChange={(e) => setForm((p) => ({ ...p, saldo: e.target.value }))} fullWidth />
                        </Stack>

                        <Alert severity="info">Si dejas <b>Saldo</b> vacío, en el backend puedes calcularlo igual a Importe.</Alert>
                    </Stack>
                </TabPanel>

                <TabPanel value={tab} index={3}>
                    <Stack gap={1.5}>
                        <Autocomplete
                            options={vendorOptions}
                            loading={vendorLoading}
                            getOptionLabel={(v) => vendorLabel(v)}
                            isOptionEqualToValue={(a, b) => a.id === b.id}
                            value={selectedVendor}
                            onChange={(_, v) => setForm((p) => ({ ...p, vendedor_id: v?.id ?? null }))}
                            renderInput={(params) => (
                                <TextField
                                    {...params}
                                    size="small"
                                    label="Vendedor (WhatsApp)"
                                    placeholder="Busca por código, nombre, teléfono..."
                                    InputProps={{
                                        ...params.InputProps,
                                        endAdornment: (
                                            <>
                                                {vendorLoading ? <CircularProgress size={16} /> : null}
                                                {params.InputProps.endAdornment}
                                            </>
                                        ),
                                    }}
                                />
                            )}
                        />

                        <TextField size="small" label="Vendedor (texto legacy)" value={form.vendedores ?? ""} onChange={(e) => setForm((p) => ({ ...p, vendedores: e.target.value }))} />

                        <TextField
                            size="small"
                            label="Estado (opcional)"
                            select
                            value={(form.estado as any) ?? ""}
                            onChange={(e) => setForm((p) => ({ ...p, estado: e.target.value }))}
                            helperText="Solo usa Pagado/Anulado. Si no, queda automático."
                        >
                            {STATUS_OPTIONS.filter((x) => x !== "").map((s) => (
                                <MenuItem key={s} value={s}>
                                    {s}
                                </MenuItem>
                            ))}
                        </TextField>

                        <TextField
                            size="small"
                            label="Observaciones"
                            value={(form.observaciones as any) ?? ""}
                            onChange={(e) => setForm((p) => ({ ...p, observaciones: e.target.value }))}
                            multiline
                            minRows={3}
                        />

                        {selectedVendor ? (
                            <Alert severity="info">
                                WhatsApp saldrá con: <b>{vendorLabel(selectedVendor)}</b>
                            </Alert>
                        ) : (
                            <Alert severity="warning">Sin vendedor asignado (WhatsApp abrirá modo genérico).</Alert>
                        )}
                    </Stack>
                </TabPanel>
            </DialogContent>

            <DialogActions>
                <Button onClick={onClose} disabled={creating} sx={{ textTransform: "none" }}>
                    Cancelar
                </Button>
                <Button
                    variant="contained"
                    onClick={handleCreate}
                    disabled={creating || (!String(form.nombre_aceptante ?? "").trim() && !form.client_id)}
                    sx={{ fontWeight: 900, textTransform: "none", borderRadius: 2 }}
                >
                    {creating ? "Creando…" : "Crear"}
                </Button>
            </DialogActions>
        </Dialog>
    );
}