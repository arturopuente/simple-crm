/**
 * `vitest.config.ts` pins `TZ=UTC`. `format.ts` converts between UTC-midnight dates
 * and local calendar fields, so a drifting timezone would quietly change what these
 * suites prove. Fail loudly rather than let the pin lapse unnoticed.
 */
const offset = new Date().getTimezoneOffset();
if (offset !== 0) {
    throw new Error(
        `Tests must run in UTC (TZ=${process.env.TZ ?? "unset"}, offset ${offset} minutes). ` +
            `Check the \`env.TZ\` setting in vitest.config.ts.`,
    );
}
