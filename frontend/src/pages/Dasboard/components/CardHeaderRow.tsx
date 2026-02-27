import React from "react";
import { Box, Stack, Typography } from "@mui/material";

export default function CardHeaderRow({
    title,
    subtitle,
    right,
    icon,
}: {
    title: string;
    subtitle?: string;
    right?: React.ReactNode;
    icon?: React.ReactNode;
}) {
    return (
        <Stack
            direction="row"
            justifyContent="space-between"
            alignItems="flex-start"
            gap={2}
            sx={{ minWidth: 0 }}
        >
            <Stack direction="row" gap={1.2} sx={{ minWidth: 0, flex: 1 }}>
                {icon ? (
                    <Box
                        sx={{
                            width: 36,
                            height: 36,
                            borderRadius: 2,
                            display: "grid",
                            placeItems: "center",
                            border: "1px solid",
                            borderColor: "divider",
                            flex: "0 0 auto",
                        }}
                    >
                        {icon}
                    </Box>
                ) : null}

                <Box sx={{ minWidth: 0 }}>
                    <Typography fontWeight={900} sx={{ lineHeight: 1.1 }}>
                        {title}
                    </Typography>
                    {subtitle ? (
                        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.3 }}>
                            {subtitle}
                        </Typography>
                    ) : null}
                </Box>
            </Stack>

            <Box sx={{ flex: "0 0 auto" }}>{right}</Box>
        </Stack>
    );
}