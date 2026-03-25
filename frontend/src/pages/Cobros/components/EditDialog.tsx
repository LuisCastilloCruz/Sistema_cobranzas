import React, { useEffect, useMemo, useState } from "react";
import {
    Alert,
    Button,
    Checkbox,
    CircularProgress,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    FormControlLabel,
    MenuItem,
    Stack,
    TextField,
} from "@mui/material";
import Autocomplete from "@mui/material/Autocomplete";

import type { Account, ClientOption, Vendor } from "../types";
import { fetchClients, http } from "../api";
import { CURRENCY_OPTIONS, STATUS_OPTIONS, optionLabel, toNumber, vendorLabel } from "../utils";

export default function EditDialog({
    open,
    onClose,
    selected,
    vendorOptions,
    vendorLoading,
    onSaved,
}: {
    open: boolean;
    onClose: () => void;
    selected: Account | null;
    vendorOptions: Vendor[];
    vendorLoading: boolean;
    onSaved: () => Promise<void> | void;
}) {
    const [saving, setSaving] = useState(false);
    const [msg, setMsg] = useState("");

    const [form, setForm] = useState<Partial<Account> & { client_ruc?: string }>({});
    const [selectedClient, setSelectedClient] = useState<ClientOption | null>(null);

    const [clientQuery, setClientQuery] = useState("");
    const [clientOptions, setClientOptions] = useState<ClientOption[]>([]);
    const [clientLoading, setClientLoading] = useState(false);

    const [applyToSimilar, setApplyToSimilar] = useState(true);
    const [clientRucInput, setClientRucInput] = useState("");
    const [clientNameInput, setClientNameInput] = useState("");

    const selectedVendor = useMemo(() => {
        const vid = Number(form.vendedor_id);
        if (!Number.isFinite(vid) || vid <= 0) return null;
        return vendorOptions.find((v) => v.id === vid) ?? null;
    }, [form.vendedor_id, vendorOptions]);

    useEffect(() => {
        if (!open) return;

        setMsg("");

        if (!selected) {
            setForm({});
            setSelectedClient(null);
            setApplyToSimilar(true);
            setClientQuery("");
            setClientOptions([]);
            setClientLoading(false);
            setClientRucInput("");
            setClientNameInput("");
            return;
        }

        const initialClient =
            selected.client_id
                ? {
                    id: Number(selected.client_id),
                    ruc: selected.client_ruc ?? "",
                    nombre: selected.nombre_aceptante ?? "",
                }
                : null;

        setForm({
            client_id: selected.client_id ?? null,
            client_ruc: selected.client_ruc ?? "",
            nombre_aceptante: selected.nombre_aceptante ?? "",
            banco: selected.banco ?? "",
            condicion: selected.condicion ?? "",
            vendedor_id: selected.vendedor_id ?? selected.vendedor?.id ?? null,
            vendedores: selected.vendedores ?? "",
            nro_unico: selected.nro_unico ?? "",
            nro_letra_factura: selected.nro_letra_factura ?? "",
            vencimiento: selected.vencimiento ? String(selected.vencimiento).slice(0, 10) : "",
            moneda: selected.moneda ?? "",
            importe: selected.importe ?? "",
            saldo: selected.saldo ?? "",
            estado: selected.estado ?? "",
            observaciones: selected.observaciones ?? "",
        });

        setSelectedClient(initialClient);
        setClientRucInput(selected.client_ruc ?? "");
        setClientNameInput(selected.nombre_aceptante ?? "");
        setClientQuery("");
        setClientOptions(initialClient ? [initialClient] : []);
        setApplyToSimilar(true);
    }, [open, selected]);

    useEffect(() => {
        let alive = true;
        const q = clientQuery.trim();

        console.log("[CLIENT SEARCH] query =", q);
        console.log("[CLIENT SEARCH] selectedClient =", selectedClient);

        if (q.length < 2) {
            setClientOptions((prev) => {
                if (selectedClient) {
                    const exists = prev.some((x) => x.id === selectedClient.id);
                    const next = exists ? prev : [selectedClient];
                    console.log("[CLIENT SEARCH] q<2, next options =", next);
                    return next;
                }
                console.log("[CLIENT SEARCH] q<2, clear options");
                return [];
            });
            setClientLoading(false);
            return;
        }

        setClientLoading(true);

        const t = setTimeout(async () => {
            try {
                const opts = await fetchClients(q);
                if (!alive) return;

                console.log("[CLIENT SEARCH] API opts =", opts);

                if (selectedClient) {
                    const exists = opts.some((x) => x.id === selectedClient.id);
                    const next = exists ? opts : [selectedClient, ...opts];
                    console.log("[CLIENT SEARCH] merged opts =", next);
                    setClientOptions(next);
                } else {
                    setClientOptions(opts);
                }
            } catch (err) {
                console.log("[CLIENT SEARCH] ERROR =", err);
                if (!alive) return;
                setClientOptions(selectedClient ? [selectedClient] : []);
            } finally {
                if (!alive) return;
                setClientLoading(false);
            }
        }, 250);

        return () => {
            alive = false;
            clearTimeout(t);
        };
    }, [clientQuery, selectedClient]);

    function applyClient(opt: ClientOption | null) {
        console.log("[APPLY CLIENT] opt =", opt);

        setSelectedClient(opt);

        if (!opt) {
            setForm((p) => ({
                ...p,
                client_id: null,
            }));
            return;
        }

        setForm((p) => {
            const next = {
                ...p,
                client_id: opt.id,
                client_ruc: opt.ruc ?? "",
                nombre_aceptante: opt.nombre ?? "",
            };
            console.log("[APPLY CLIENT] next form =", next);
            return next;
        });

        setClientRucInput(opt.ruc ?? "");
        setClientNameInput(opt.nombre ?? "");
        setClientOptions((prev) => {
            const exists = prev.some((x) => x.id === opt.id);
            const next = exists ? prev : [opt, ...prev];
            console.log("[APPLY CLIENT] next options =", next);
            return next;
        });
    }




    async function handleSave() {
        if (!selected) return;

        setSaving(true);
        setMsg("");

        try {
            const { client_ruc, ...payload } = form as any;

            const est = String(payload.estado ?? "").trim();
            const estadoFinal =
                est.toLowerCase() === "pagado" || est.toLowerCase() === "anulado" ? est : null;

            const res = await http.put(`/accounts-receivable/${selected.id}`, {
                ...payload,
                apply_to_similar: applyToSimilar && !!payload.client_id,
                estado: estadoFinal,
                importe: payload.importe === "" ? null : toNumber(payload.importe),
                saldo: payload.saldo === "" ? null : toNumber(payload.saldo),
            });

            const message = res?.data?.message ?? "✅ Cambios guardados";
            setMsg(message);

            onClose();
            await onSaved();
        } catch (e: any) {
            setMsg(e?.response?.data?.detail ?? e?.message ?? "Error guardando cambios");
        } finally {
            setSaving(false);
        }
    }

    return (
        <Dialog open={open} onClose={() => (saving ? null : onClose())} fullWidth maxWidth="md">
            <DialogTitle sx={{ fontWeight: 900 }}>Editar cuenta</DialogTitle>

            <DialogContent dividers>
                {msg ? (
                    <Alert sx={{ mb: 2 }} severity={msg.toLowerCase().includes("error") ? "error" : "success"}>
                        {msg}
                    </Alert>
                ) : null}

                <Stack gap={1.5}>
                    <Autocomplete
                        freeSolo
                        options={clientOptions}
                        loading={clientLoading}
                        filterOptions={(x) => x}
                        getOptionLabel={optionLabel as any}
                        isOptionEqualToValue={(a: any, b: any) => a?.id === b?.id}
                        value={selectedClient}
                        onChange={(_, opt: any) => {
                            applyClient(opt);
                        }}
                        inputValue={clientRucInput}
                        onInputChange={(_, v, reason) => {
                            console.log("[RUC INPUT CHANGE]", { v, reason });

                            setClientRucInput(v);

                            if (reason === "input") {
                                setForm((p) => ({
                                    ...p,
                                    client_ruc: v,
                                    client_id: null,
                                }));
                                setClientQuery(v);
                            }

                            if (reason === "clear") {
                                setSelectedClient(null);
                                setClientQuery("");
                            }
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
                        isOptionEqualToValue={(a: any, b: any) => a?.id === b?.id}
                        value={selectedClient}
                        onChange={(_, opt: any) => {
                            applyClient(opt);
                        }}
                        inputValue={clientNameInput}
                        onInputChange={(_, v, reason) => {
                            console.log("[NAME INPUT CHANGE]", { v, reason });

                            setClientNameInput(v);

                            if (reason === "input") {
                                setForm((p) => ({
                                    ...p,
                                    nombre_aceptante: v,
                                    client_id: null,
                                }));
                                setClientQuery(v);
                            }

                            if (reason === "clear") {
                                setSelectedClient(null);
                                setClientQuery("");
                            }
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

                    <FormControlLabel
                        control={
                            <Checkbox
                                checked={applyToSimilar}
                                onChange={(e) => setApplyToSimilar(e.target.checked)}
                                disabled={!form.client_id}
                            />
                        }
                        label="Aplicar este cliente a todos los registros similares"
                    />

                    {!form.client_id ? (
                        <Alert severity="warning">
                            Para actualización masiva primero selecciona un cliente real desde la búsqueda.
                        </Alert>
                    ) : (
                        <Alert severity="info">
                            Al guardar, se enlazará esta cuenta al cliente seleccionado y también se actualizarán los
                            registros con el mismo nombre base.
                        </Alert>
                    )}

                    <TextField
                        size="small"
                        label="Banco"
                        value={form.banco ?? ""}
                        onChange={(e) => setForm((p) => ({ ...p, banco: e.target.value }))}
                    />

                    <TextField
                        size="small"
                        label="Condición"
                        value={form.condicion ?? ""}
                        onChange={(e) => setForm((p) => ({ ...p, condicion: e.target.value }))}
                    />

                    <TextField
                        size="small"
                        label="Vendedor (texto)"
                        value={form.vendedores ?? ""}
                        onChange={(e) => setForm((p) => ({ ...p, vendedores: e.target.value }))}
                    />

                    <TextField
                        size="small"
                        label="N° Único"
                        value={form.nro_unico ?? ""}
                        onChange={(e) => setForm((p) => ({ ...p, nro_unico: e.target.value }))}
                    />

                    <TextField
                        size="small"
                        label="Letra/Factura"
                        value={form.nro_letra_factura ?? ""}
                        onChange={(e) => setForm((p) => ({ ...p, nro_letra_factura: e.target.value }))}
                    />

                    <TextField
                        size="small"
                        type="date"
                        label="Vencimiento"
                        value={(form.vencimiento as any) ?? ""}
                        onChange={(e) => setForm((p) => ({ ...p, vencimiento: e.target.value }))}
                        InputLabelProps={{ shrink: true }}
                    />

                    <TextField
                        size="small"
                        label="Moneda"
                        select
                        value={(form.moneda as any) ?? ""}
                        onChange={(e) => setForm((p) => ({ ...p, moneda: e.target.value }))}
                    >
                        {CURRENCY_OPTIONS.map((c) => (
                            <MenuItem key={c} value={c}>
                                {c || "Todas"}
                            </MenuItem>
                        ))}
                    </TextField>

                    <TextField
                        size="small"
                        label="Importe"
                        value={(form.importe as any) ?? ""}
                        onChange={(e) => setForm((p) => ({ ...p, importe: e.target.value }))}
                    />

                    <TextField
                        size="small"
                        label="Saldo"
                        value={(form.saldo as any) ?? ""}
                        onChange={(e) => setForm((p) => ({ ...p, saldo: e.target.value }))}
                    />

                    <TextField
                        size="small"
                        label="Estado"
                        select
                        value={(form.estado as any) ?? ""}
                        onChange={(e) => setForm((p) => ({ ...p, estado: e.target.value }))}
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

                    {selectedVendor ? (
                        <Alert severity="info">
                            WhatsApp saldrá con: <b>{vendorLabel(selectedVendor)}</b>
                        </Alert>
                    ) : (
                        <Alert severity="warning">Sin vendedor asignado (WhatsApp abrirá modo genérico).</Alert>
                    )}
                </Stack>
            </DialogContent>

            <DialogActions>
                <Button onClick={onClose} disabled={saving}>
                    Cancelar
                </Button>
                <Button variant="contained" onClick={handleSave} disabled={saving || !selected}>
                    {saving ? "Guardando..." : "Guardar"}
                </Button>
            </DialogActions>
        </Dialog>
    );
}