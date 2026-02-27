import React from "react";
import { Box, CardContent, Chip, LinearProgress, Stack, Typography } from "@mui/material";
import TrendingUpRoundedIcon from "@mui/icons-material/TrendingUpRounded";
import TrendingDownRoundedIcon from "@mui/icons-material/TrendingDownRounded";
import SoftCard from "./SoftCard";
import { clamp } from "../utils";

export default function StatCard({
    title,
    value,
    subtitle,
    tone = "default",
    trend = 0,
    progress,
    icon,
    onClick,
}: {
    title: string;
    value: string;
    subtitle?: string;
    tone?: "default" | "success" | "warning" | "error" | "info";
    trend?: number;
    progress?: number; // 0..100
    icon?: React.ReactNode;
    onClick?: React.MouseEventHandler;
}) {
    const borderColor =
        tone === "success"
            ? "success.light"
            : tone === "warning"
                ? "warning.light"
                : tone === "error"
                    ? "error.light"
                    : tone === "info"
                        ? "info.light"
                        : "divider";

    const chipColor =
        tone === "success"
            ? "success"
            : tone === "warning"
                ? "warning"
                : tone === "error"
                    ? "error"
                    : tone === "info"
                        ? "info"
                        : "default";

    const TrendIcon = trend >= 0 ? TrendingUpRoundedIcon : TrendingDownRoundedIcon;

    return (
        <SoftCard
            onClick={onClick}
            sx={{
                borderColor,
                borderWidth: 1.5,
                borderStyle: "solid",
                position: "relative",
                ...(onClick ? { "&:active": { transform: "translateY(0px)" } } : null),
            }}
        >
            <CardContent sx={{ p: 2, flex: 1, minWidth: 0 }}>
                <Stack
                    direction="row"
                    justifyContent="space-between"
                    alignItems="flex-start"
                    gap={1.5}
                    sx={{ minWidth: 0 }}
                >
                    <Box sx={{ minWidth: 0 }}>
                        <Typography variant="overline" sx={{ color: "text.secondary", letterSpacing: 0.8 }}>
                            {title}
                        </Typography>

                        <Typography
                            fontWeight={950}
                            sx={{
                                mt: 0.4,
                                lineHeight: 1.05,
                                fontSize: "clamp(18px, 2.2vw, 26px)",
                                whiteSpace: "nowrap",
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                            }}
                            title={value}
                        >
                            {value}
                        </Typography>

                        {subtitle ? (
                            <Typography
                                variant="body2"
                                color="text.secondary"
                                sx={{
                                    mt: 0.35,
                                    display: "-webkit-box",
                                    WebkitLineClamp: 2,
                                    WebkitBoxOrient: "vertical",
                                    overflow: "hidden",
                                }}
                            >
                                {subtitle}
                            </Typography>
                        ) : null}

                        {onClick ? (
                            <Typography variant="caption" color="text.secondary" sx={{ mt: 0.4, display: "block" }}>
                                Click para ver detalle
                            </Typography>
                        ) : null}
                    </Box>

                    <Stack alignItems="flex-end" spacing={0.8} sx={{ flex: "0 0 auto" }}>
                        <Chip size="small" label={tone.toUpperCase()} color={chipColor as any} variant="outlined" />
                        <Box sx={{ display: "flex", alignItems: "center", gap: 0.6 }}>
                            <TrendIcon fontSize="small" />
                            <Typography variant="caption" fontWeight={800}>
                                {trend >= 0 ? "+" : ""}
                                {trend.toFixed(1)}%
                            </Typography>
                        </Box>
                    </Stack>
                </Stack>

                {typeof progress === "number" ? (
                    <Box sx={{ mt: 1.2 }}>
                        <LinearProgress variant="determinate" value={clamp(progress, 0, 100)} />
                    </Box>
                ) : null}

                {icon ? (
                    <Box
                        sx={{
                            position: "absolute",
                            right: 10,
                            bottom: 10,
                            opacity: 0.12,
                            transform: "scale(1.2)",
                            pointerEvents: "none",
                        }}
                    >
                        {icon}
                    </Box>
                ) : null}
            </CardContent>
        </SoftCard>
    );
}