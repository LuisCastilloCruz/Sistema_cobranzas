import React from "react";
import { Chip } from "@mui/material";
import type { Account } from "../types";
import { computeDisplayStatus } from "../utils";

export default function StatusChipAuto({ row }: { row: Account }) {
    const s = computeDisplayStatus(row);
    return <Chip size="small" label={s.label} color={s.color as any} variant="outlined" />;
}