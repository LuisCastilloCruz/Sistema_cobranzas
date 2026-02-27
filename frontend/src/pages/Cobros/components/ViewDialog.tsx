import React from "react";
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, Typography } from "@mui/material";
import { ymdToDMY } from "../../../utils/dateFormat";
import type { Account } from "../types";
import { fmtMoney, toNumber } from "../utils";
import StatusChipAuto from "./StatusChipAuto";

export default function ViewDialog({
    open,
    onClose,
    isXs,
    selected,
    onEdit,
}: {
    open: boolean;
    onClose: () => void;
    isXs: boolean;
    selected: Account | null;
    onEdit: () => void;
}) {
    return (
        <Dialog open={open} onClose={onClose} fullWidth maxWidth="md" fullScreen={isXs}>
            <DialogTitle>Ver cuenta</DialogTitle>
            <DialogContent dividers>
                {selected ? (
                    <Stack gap={1.2}>
                        <Typography variant="body2"><b>ID:</b> {selected.id}</Typography>
                        <Typography variant="body2"><b>RUC:</b> {(selected.client_ruc ?? "") || (selected.client_id ?? "-")}</Typography>
                        <Typography variant="body2"><b>Cliente:</b> {selected.nombre_aceptante ?? "-"}</Typography>
                        <Typography variant="body2"><b>Banco:</b> {selected.banco ?? "-"}</Typography>
                        <Typography variant="body2"><b>Vencimiento:</b> {ymdToDMY(selected?.vencimiento ?? "")}</Typography>
                        <Typography variant="body2"><b>Estado:</b> <StatusChipAuto row={selected} /></Typography>
                        <Typography variant="body2"><b>Importe:</b> {fmtMoney(toNumber(selected.importe))}</Typography>
                        <Typography variant="body2"><b>Saldo:</b> {fmtMoney(selected.saldo == null ? toNumber(selected.importe) : toNumber(selected.saldo))}</Typography>
                    </Stack>
                ) : (
                    <Typography variant="body2" color="text.secondary">Sin selección</Typography>
                )}
            </DialogContent>
            <DialogActions sx={{ px: 2, py: 1.5 }}>
                <Button onClick={onClose}>Cerrar</Button>
                <Button variant="contained" onClick={onEdit} disabled={!selected}>
                    Editar
                </Button>
            </DialogActions>
        </Dialog>
    );
}