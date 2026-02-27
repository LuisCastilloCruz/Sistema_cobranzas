import React from "react";
import { Card } from "@mui/material";

export default function SoftCard({
    children,
    sx,
    onClick,
}: {
    children: React.ReactNode;
    sx?: any;
    onClick?: React.MouseEventHandler;
}) {
    return (
        <Card
            variant="outlined"
            onClick={onClick}
            sx={{
                borderRadius: 3,
                height: "100%",
                display: "flex",
                flexDirection: "column",
                overflow: "hidden",
                ...(onClick
                    ? {
                        cursor: "pointer",
                        transition: "transform .12s ease, box-shadow .12s ease",
                        "&:hover": { transform: "translateY(-1px)" },
                    }
                    : null),
                ...sx,
            }}
        >
            {children}
        </Card>
    );
}