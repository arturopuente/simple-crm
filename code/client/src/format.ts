import { format, isValid, parse, parseISO, startOfDay } from "date-fns";

export const formatCurrency = (value: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(value);

/** Renders a delta with an explicit sign so a gain never reads as a loss, e.g. "+$1,200". */
export const formatDelta = (value: number) => `${value > 0 ? "+" : value < 0 ? "-" : ""}${formatCurrency(Math.abs(value))}`;

/**
 * Start/close dates are calendar days, not instants, but they reach us two ways:
 * `opportunitySchema` coerces the API's `yyyy-MM-dd` into a Date at **UTC** midnight,
 * while a date input hands us the raw string. Reading a UTC-midnight Date with local
 * getters lands on the previous day anywhere west of Greenwich, so pull the calendar
 * fields out in UTC and rebuild a local date from them.
 */
const toCalendarDate = (value?: string | Date | null) => {
    if (!value) return null;
    if (typeof value === "string") {
        const parsed = parseISO(value);
        return isValid(parsed) ? startOfDay(parsed) : null;
    }
    if (!isValid(value)) return null;
    return new Date(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate());
};

/** Renders a date for display, e.g. "Oct 23, 2026". Em dash when there is no date. */
export const formatDate = (value?: string | Date | null) => {
    const date = toCalendarDate(value);
    return date ? format(date, "MMM d, yyyy") : "—";
};

/** Formats a date for an `<input type="date">`, which only accepts `yyyy-MM-dd`. */
export const toDateInputValue = (value?: string | Date | null) => {
    const date = toCalendarDate(value);
    return date ? format(date, "yyyy-MM-dd") : "";
};

/**
 * The `yyyy-MM` bucket a close date belongs to. Read in **UTC** on purpose: the
 * schema parks these dates at UTC midnight and the monthly report buckets them the
 * same way, so reading them locally would shunt the 1st of a month into the previous one.
 */
export const toMonthKey = (value?: Date | null) =>
    value && isValid(value) ? `${value.getUTCFullYear()}-${String(value.getUTCMonth() + 1).padStart(2, "0")}` : null;

/** Turns a `yyyy-MM` month key into a readable label, e.g. "Aug 2026". */
export const formatMonth = (month: string) => {
    const parsed = parse(month, "yyyy-MM", new Date());
    return isValid(parsed) ? format(parsed, "MMM yyyy") : month;
};

/** An opportunity is "past" once its close date is before today. Undated ones never are. */
export const isPastCloseDate = (value?: string | Date | null) => {
    const date = toCalendarDate(value);
    return date !== null && date < startOfDay(new Date());
};
