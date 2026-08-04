import { describe, expect, it, vi } from "vitest";
import {
    formatCurrency,
    formatDate,
    formatDelta,
    formatMonth,
    isPastCloseDate,
    toDateInputValue,
    toMonthKey,
} from "./format";

/**
 * The suite runs pinned to UTC, which makes it deterministic but also blind to the
 * bug these helpers exist to prevent: reading a UTC-midnight date with local getters
 * lands on the previous day west of Greenwich. Node re-reads `TZ` at runtime, so the
 * calendar-day cases below are checked from a zone behind UTC and one ahead of it.
 */
const ZONES = ["UTC", "America/Los_Angeles", "Asia/Tokyo"];

const inTimeZone = (timeZone: string, assert: () => void) => {
    vi.stubEnv("TZ", timeZone);
    try {
        assert();
    } finally {
        vi.unstubAllEnvs();
    }
};

/** How the API sends a calendar day: `yyyy-MM-dd` parsed to UTC midnight. */
const apiDate = (day: string) => new Date(`${day}T00:00:00.000Z`);

describe("formatCurrency", () => {
    it("renders whole dollars", () => {
        expect(formatCurrency(1200)).toBe("$1,200.00");
        expect(formatCurrency(0)).toBe("$0.00");
    });
});

describe("formatDelta", () => {
    it("signs a gain and a loss explicitly", () => {
        expect(formatDelta(1200)).toBe("+$1,200.00");
        expect(formatDelta(-1200)).toBe("-$1,200.00");
    });

    it("leaves zero unsigned", () => {
        expect(formatDelta(0)).toBe("$0.00");
    });

    it("never renders a loss as a negative currency figure", () => {
        // Intl would give "-$1,200.00" on its own; the sign has to come from the
        // prefix so the two never double up.
        expect(formatDelta(-1200).startsWith("-$")).toBe(true);
        expect(formatDelta(-1200)).not.toContain("--");
    });
});

describe("formatDate", () => {
    it("renders a calendar day", () => {
        expect(formatDate(apiDate("2026-10-23"))).toBe("Oct 23, 2026");
        expect(formatDate("2026-10-23")).toBe("Oct 23, 2026");
    });

    it("renders an em dash when there is no date", () => {
        expect(formatDate(null)).toBe("—");
        expect(formatDate(undefined)).toBe("—");
        expect(formatDate("")).toBe("—");
    });

    it("renders an em dash rather than 'Invalid Date'", () => {
        expect(formatDate("not-a-date")).toBe("—");
        expect(formatDate(new Date("not-a-date"))).toBe("—");
    });

    it.each(ZONES)("keeps the day the API sent when the browser is in %s", timeZone => {
        inTimeZone(timeZone, () => {
            // The 1st is the case that breaks first: local getters west of Greenwich
            // read UTC midnight as the last day of the previous month.
            expect(formatDate(apiDate("2026-10-01"))).toBe("Oct 1, 2026");
            expect(formatDate(apiDate("2026-10-31"))).toBe("Oct 31, 2026");
        });
    });

    it.each(ZONES)("agrees between the API's Date and a date input's string in %s", timeZone => {
        inTimeZone(timeZone, () => {
            expect(formatDate(apiDate("2026-10-01"))).toBe(formatDate("2026-10-01"));
        });
    });
});

describe("toDateInputValue", () => {
    it("formats for an <input type=\"date\">", () => {
        expect(toDateInputValue(apiDate("2026-10-23"))).toBe("2026-10-23");
        expect(toDateInputValue("2026-10-23")).toBe("2026-10-23");
    });

    it("is empty when there is no date, so the input renders blank", () => {
        expect(toDateInputValue(null)).toBe("");
        expect(toDateInputValue(undefined)).toBe("");
        expect(toDateInputValue("not-a-date")).toBe("");
    });

    it.each(ZONES)("round-trips a day into the form without shifting it in %s", timeZone => {
        inTimeZone(timeZone, () => {
            // Loading an opportunity into the form and saving it unchanged must not
            // walk the date backwards a day at a time.
            expect(toDateInputValue(apiDate("2026-10-01"))).toBe("2026-10-01");
        });
    });
});

describe("toMonthKey", () => {
    it("keys a date by its UTC month", () => {
        expect(toMonthKey(apiDate("2026-08-15"))).toBe("2026-08");
    });

    it("is null without a date", () => {
        expect(toMonthKey(null)).toBeNull();
        expect(toMonthKey(undefined)).toBeNull();
        expect(toMonthKey(new Date("not-a-date"))).toBeNull();
    });

    it.each(ZONES)("puts the first and last day in the same month in %s", timeZone => {
        inTimeZone(timeZone, () => {
            // This has to match how the server's monthly report buckets closeDate
            // (also UTC), or the client and the API disagree about which month a
            // deal closed in.
            expect(toMonthKey(apiDate("2026-10-01"))).toBe("2026-10");
            expect(toMonthKey(apiDate("2026-10-31"))).toBe("2026-10");
        });
    });

    it("pads single-digit months to match the API's yyyy-MM keys", () => {
        expect(toMonthKey(apiDate("2026-01-05"))).toBe("2026-01");
        expect(toMonthKey(apiDate("2026-12-05"))).toBe("2026-12");
    });
});

describe("formatMonth", () => {
    it("labels a month key", () => {
        expect(formatMonth("2026-08")).toBe("Aug 2026");
        expect(formatMonth("2026-01")).toBe("Jan 2026");
    });

    it("passes an unparseable key straight through", () => {
        expect(formatMonth("not-a-month")).toBe("not-a-month");
    });
});

describe("isPastCloseDate", () => {
    const daysFromToday = (days: number) => {
        const date = new Date();
        date.setUTCHours(0, 0, 0, 0);
        date.setUTCDate(date.getUTCDate() + days);
        return date;
    };

    it("is true only once the day has passed", () => {
        expect(isPastCloseDate(daysFromToday(-1))).toBe(true);
        expect(isPastCloseDate(daysFromToday(1))).toBe(false);
    });

    it("does not count today as past", () => {
        // An opportunity closing today is still open; the comparison is against the
        // start of today, not the current instant.
        expect(isPastCloseDate(daysFromToday(0))).toBe(false);
    });

    it("never flags an undated opportunity", () => {
        expect(isPastCloseDate(null)).toBe(false);
        expect(isPastCloseDate(undefined)).toBe(false);
        expect(isPastCloseDate("not-a-date")).toBe(false);
    });
});
