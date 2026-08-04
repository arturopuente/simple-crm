export const formatCurrency = (value: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(value);

/**
 * `closeDate` arrives from the API as a `YYYY-MM-DD` string, but tolerate a full
 * ISO timestamp too. Returns the `YYYY-MM-DD` prefix, or "" when there is no date.
 */
export const toDateOnly = (value?: string | Date | null) => {
    if (!value) return "";
    if (value instanceof Date) return Number.isNaN(value.getTime()) ? "" : value.toISOString().slice(0, 10);
    return value.slice(0, 10);
};

export const formatDate = (value?: string | Date | null) => {
    const dateOnly = toDateOnly(value);
    if (!dateOnly) return "—";
    const date = new Date(`${dateOnly}T00:00:00`);
    if (Number.isNaN(date.getTime())) return dateOnly;
    return date.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
};

const today = () => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};

/** An opportunity is "past" once its close date is before today. Undated ones never are. */
export const isPastCloseDate = (value?: string | Date | null) => {
    const dateOnly = toDateOnly(value);
    return dateOnly !== "" && dateOnly < today();
};
