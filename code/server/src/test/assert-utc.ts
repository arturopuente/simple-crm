/**
 * `vitest.config.ts` pins `TZ=UTC`, and every date assertion in this suite depends
 * on it: the transformer in `shared/date-only.ts` and the monthly report both treat
 * `startDate` / `closeDate` as UTC calendar days. If the pin ever stops taking
 * effect, the date tests would keep passing on a UTC machine and start failing on
 * everyone else's — so fail loudly here instead.
 */
const offset = new Date().getTimezoneOffset();
if (offset !== 0) {
    throw new Error(
        `Tests must run in UTC (TZ=${process.env.TZ ?? "unset"}, offset ${offset} minutes). ` +
            `Check the \`env.TZ\` setting in vitest.config.ts.`,
    );
}
