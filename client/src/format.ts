export const integer = (value: number | null | undefined) => value == null ? 'N/A' : new Intl.NumberFormat('en-US').format(value);
export const compact = (value: number | null | undefined) => value == null ? 'N/A' : new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 }).format(value);
export const usd = (value: number | null | undefined) => value == null ? 'N/A' : new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 }).format(value);
export const percent = (value: number | null | undefined) => value == null ? 'N/A' : `${value.toFixed(2)}%`;
export const ms = (value: number | null | undefined) => value == null ? 'N/A' : `${Math.round(value).toLocaleString('en-US')} ms`;
export const dateLabel = (value: string | null | undefined, year = false) => value ? new Date(`${value}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(year ? { year: 'numeric' } : {}), timeZone: 'UTC' }) : 'N/A';
export const rangeLabel = (start: string | null | undefined, end: string | null | undefined) => `${dateLabel(start)} – ${dateLabel(end, true)}`;
