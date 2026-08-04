import { ValueTransformer } from "typeorm";

/**
 * `startDate` / `closeDate` are calendar days, not instants. The shared zod
 * schemas parse "2026-05-01" as UTC midnight, so the column has to serialize
 * with UTC parts too — TypeORM's own `date` handling uses *local* parts, which
 * shifts the day by one on every write in any timezone behind UTC and compounds
 * each time the row is saved again.
 *
 * Passing a string through `to` also bypasses that local-time conversion, since
 * TypeORM only reformats values that are still `Date` instances.
 */
export const dateOnlyTransformer: ValueTransformer = {
    to: (value: Date | string | null | undefined): string | null => {
        if (value === null || value === undefined) return null;
        if (typeof value === "string") return value.slice(0, 10);
        return value.toISOString().slice(0, 10);
    },
    from: (value: string | Date | null | undefined): Date | null => {
        if (value === null || value === undefined) return null;
        if (value instanceof Date) return value;
        return new Date(`${value.slice(0, 10)}T00:00:00.000Z`);
    },
};
