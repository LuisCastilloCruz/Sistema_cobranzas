import type { ReactNode } from "react";

export function downloadBlob(blob: Blob, filename: string) {
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
}

export function TabPanel(props: { value: number; index: number; children: ReactNode }) {
    const { value, index, children } = props;
    if (value !== index) return null;
    return <div style={{ paddingTop: 16 }}>{children}</div>;
}