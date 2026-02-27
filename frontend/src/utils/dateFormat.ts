export function ymdToDMY(v?: string | null) {
  const s = String(v ?? "").trim();
  if (!s) return "-";

  const ymd = s.length >= 10 ? s.slice(0, 10) : s;

  if (ymd.includes("/")) return ymd;

  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!m) return s;

  const [, yyyy, mm, dd] = m;
  return `${dd}/${mm}/${yyyy}`;
}