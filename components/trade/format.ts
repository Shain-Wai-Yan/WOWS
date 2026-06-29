export const fmtUSD = (n?: number | null) =>
  n == null
    ? "—"
    : n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });

export const fmtPct = (n?: number | null) =>
  n == null ? "—" : `${n >= 0 ? "+" : ""}${n.toFixed(2)}%`;

export const fmtQty = (n: number) =>
  Number.isInteger(n) ? String(n) : parseFloat(n.toFixed(6)).toString();

export const pnlColor = (n?: number | null) =>
  n == null || n === 0 ? "text-zinc-300" : n > 0 ? "text-emerald-400" : "text-rose-400";
