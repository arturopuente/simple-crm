import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DataSource } from "typeorm";
import { Stage } from "../../entity/Stage";
import { HttpError } from "../../shared/http-error";
import { createTestDataSource, makeLead, makeStage, seedSettings } from "../../test/fixtures";
import { createOpportunity } from "../opportunities/opportunities.service";
import { monthlyReport, pipelineReport, statusReport, summaryReport } from "./reports.service";

describe("reports service", () => {
    let dataSource: DataSource;

    beforeEach(async () => {
        dataSource = await createTestDataSource();
        await seedSettings(dataSource);
    });

    afterEach(async () => {
        await dataSource.destroy();
    });

    const buildPipeline = async () => {
        const lead = await makeLead(dataSource, { firstName: "Ada", lastName: "Lovelace" });
        const other = await makeLead(dataSource, { firstName: "Grace", lastName: "Hopper" });
        const pending = await makeStage(dataSource, { name: "Demo", conversionLikelihood: 0.5, order: 1 });
        const won = await makeStage(dataSource, { name: "Signed", status: "won", order: 2 });
        const lost = await makeStage(dataSource, { name: "Ghosted", status: "lost", order: 3 });

        await createOpportunity(dataSource, { leadId: lead.id, stageId: pending.id, value: 10_000 });
        await createOpportunity(dataSource, { leadId: other.id, stageId: won.id, value: 40_000 });
        await createOpportunity(dataSource, { leadId: other.id, stageId: lost.id, value: 8_000 });

        return { lead, other, pending, won, lost };
    };

    describe("pipelineReport", () => {
        it("totals value and expected value per stage, in pipeline order", async () => {
            const { pending, won, lost } = await buildPipeline();

            const report = await pipelineReport(dataSource.manager);

            expect(report.totalValue).toBe(58_000);
            expect(report.expectedValue).toBe(45_000);
            expect(report.byStage.map(row => row.stage.id)).toEqual([pending.id, won.id, lost.id]);
            expect(report.byStage.map(row => row.expectedValue)).toEqual([5_000, 40_000, 0]);
            expect(report.byStage.map(row => row.count)).toEqual([1, 1, 1]);
        });

        it("reports zeroes for an empty pipeline", async () => {
            const report = await pipelineReport(dataSource.manager);
            expect(report).toEqual({ totalValue: 0, expectedValue: 0, byStage: [] });
        });

        it("agrees with the cached stage totals", async () => {
            await buildPipeline();

            const report = await pipelineReport(dataSource.manager);
            const stages = await dataSource.manager.find(Stage);

            for (const row of report.byStage) {
                const stage = stages.find(s => s.id === row.stage.id)!;
                expect(stage.expectedValue).toBeCloseTo(row.expectedValue, 6);
            }
        });
    });

    describe("summaryReport", () => {
        it("breaks the pipeline down by status and ranks the biggest deals", async () => {
            await buildPipeline();

            const report = await summaryReport(dataSource.manager);

            expect(report.leads).toEqual({ total: 2, withOpportunities: 2 });
            expect(report.opportunities).toEqual({
                total: 3,
                totalValue: 58_000,
                expectedValue: 45_000,
                averageValue: 19_333.33,
            });
            expect(report.byStatus.pending).toEqual({ count: 1, totalValue: 10_000, expectedValue: 5_000 });
            expect(report.byStatus.won).toEqual({ count: 1, totalValue: 40_000, expectedValue: 40_000 });
            expect(report.byStatus.lost).toEqual({ count: 1, totalValue: 8_000, expectedValue: 0 });
            expect(report.winRate).toBe(0.5);
            expect(report.topOpportunities[0]).toMatchObject({ value: 40_000, stage: "Signed", lead: "Grace Hopper" });
            expect(report.driftingStages).toEqual([]);
        });

        it("returns a null win rate when nothing has closed", async () => {
            const lead = await makeLead(dataSource);
            const pending = await makeStage(dataSource);
            await createOpportunity(dataSource, { leadId: lead.id, stageId: pending.id, value: 10_000 });

            const report = await summaryReport(dataSource.manager);

            expect(report.winRate).toBeNull();
            expect(report.leads).toEqual({ total: 1, withOpportunities: 1 });
        });

        it("flags a stage whose cached total was corrupted outside the services", async () => {
            const { pending } = await buildPipeline();
            await dataSource.manager.update(Stage, pending.id, { expectedValue: 999 });

            const report = await summaryReport(dataSource.manager);

            expect(report.driftingStages).toEqual([
                { id: pending.id, name: "Demo", cached: 999, actual: 5_000 },
            ]);
        });
    });

    /**
     * Dates are derived from the current UTC month rather than hard-coded, so the
     * suite keeps passing next month. All parts are UTC to match the date-only
     * columns, which hydrate at UTC midnight.
     */
    const now = new Date();
    const currentMonthIndex = now.getUTCFullYear() * 12 + now.getUTCMonth();
    const partsOf = (offset: number) => {
        const index = currentMonthIndex + offset;
        const year = Math.floor(index / 12);
        return { year, month: index - year * 12 };
    };
    /** `yyyy-MM` for the month `offset` months from the current one. */
    const monthKey = (offset: number) => {
        const { year, month } = partsOf(offset);
        return `${String(year).padStart(4, "0")}-${String(month + 1).padStart(2, "0")}`;
    };
    const dayIn = (offset: number, day: number) => `${monthKey(offset)}-${String(day).padStart(2, "0")}`;
    const lastDayIn = (offset: number) => {
        const { year, month } = partsOf(offset);
        return dayIn(offset, new Date(Date.UTC(year, month + 1, 0)).getUTCDate());
    };

    describe("monthlyReport", () => {
        it("buckets by the UTC month of closeDate, including the first and last day", async () => {
            const lead = await makeLead(dataSource);
            const stage = await makeStage(dataSource, { conversionLikelihood: 0.5 });

            await createOpportunity(dataSource, {
                leadId: lead.id,
                stageId: stage.id,
                value: 1_000,
                closeDate: dayIn(1, 1),
            });
            await createOpportunity(dataSource, {
                leadId: lead.id,
                stageId: stage.id,
                value: 3_000,
                closeDate: lastDayIn(1),
            });
            await createOpportunity(dataSource, {
                leadId: lead.id,
                stageId: stage.id,
                value: 5_000,
                closeDate: dayIn(2, 15),
            });

            const report = await monthlyReport(dataSource.manager);

            expect(report.months.map(m => m.month)).toEqual([0, 1, 2, 3, 4, 5].map(monthKey));
            expect(report.months[1]).toMatchObject({
                month: monthKey(1),
                count: 2,
                totalValue: 4_000,
                expectedValue: 2_000,
            });
            expect(report.months[2]).toMatchObject({ count: 1, totalValue: 5_000, expectedValue: 2_500 });
        });

        it("spans monthsBack through monthsForward inclusive of the current month", async () => {
            const report = await monthlyReport(dataSource.manager, { monthsBack: "3", monthsForward: "8" });

            expect(report.months).toHaveLength(12);
            expect(report.months[0].month).toBe(monthKey(-3));
            expect(report.months[3].month).toBe(monthKey(0));
            expect(report.months[11].month).toBe(monthKey(8));
        });

        it("returns zeroed months for a range with no opportunities", async () => {
            const report = await monthlyReport(dataSource.manager);

            expect(report.months).toHaveLength(6);
            for (const month of report.months) {
                expect(month).toEqual({
                    month: month.month,
                    totalValue: 0,
                    expectedValue: 0,
                    deltaExpectedVsTotal: 0,
                    deltaTotalVsPreviousMonth: 0,
                    deltaExpectedVsPreviousMonth: 0,
                    count: 0,
                });
            }
        });

        it("computes deltas against the previous month, with zeroes for the first entry", async () => {
            const lead = await makeLead(dataSource);
            const stage = await makeStage(dataSource, { conversionLikelihood: 0.5 });

            await createOpportunity(dataSource, {
                leadId: lead.id,
                stageId: stage.id,
                value: 10_000,
                closeDate: dayIn(0, 10),
            });
            await createOpportunity(dataSource, {
                leadId: lead.id,
                stageId: stage.id,
                value: 4_000,
                closeDate: dayIn(1, 10),
            });

            const report = await monthlyReport(dataSource.manager);

            expect(report.months[0]).toEqual({
                month: monthKey(0),
                totalValue: 10_000,
                expectedValue: 5_000,
                deltaExpectedVsTotal: -5_000,
                deltaTotalVsPreviousMonth: 0,
                deltaExpectedVsPreviousMonth: 0,
                count: 1,
            });
            expect(report.months[1]).toMatchObject({
                deltaTotalVsPreviousMonth: -6_000,
                deltaExpectedVsPreviousMonth: -3_000,
                deltaExpectedVsTotal: -2_000,
            });
            expect(report.months[2]).toMatchObject({
                totalValue: 0,
                deltaTotalVsPreviousMonth: -4_000,
                deltaExpectedVsPreviousMonth: -2_000,
            });
        });

        it("excludes opportunities without a close date", async () => {
            const lead = await makeLead(dataSource);
            const stage = await makeStage(dataSource, { conversionLikelihood: 0.5 });

            await createOpportunity(dataSource, { leadId: lead.id, stageId: stage.id, value: 20_000 });
            await createOpportunity(dataSource, {
                leadId: lead.id,
                stageId: stage.id,
                value: 2_000,
                closeDate: dayIn(0, 5),
            });

            const report = await monthlyReport(dataSource.manager);

            expect(report.months.reduce((total, month) => total + month.count, 0)).toBe(1);
            expect(report.months[0].totalValue).toBe(2_000);
        });

        it("rejects out-of-range or non-numeric month counts", async () => {
            await expect(monthlyReport(dataSource.manager, { monthsBack: -1 })).rejects.toMatchObject({
                status: 400,
            });
            await expect(monthlyReport(dataSource.manager, { monthsForward: 37 })).rejects.toMatchObject({
                status: 400,
            });
            await expect(monthlyReport(dataSource.manager, { monthsBack: "1.5" })).rejects.toMatchObject({
                status: 400,
            });
            await expect(monthlyReport(dataSource.manager, { monthsForward: "soon" })).rejects.toBeInstanceOf(
                HttpError,
            );
        });
    });

    describe("statusReport", () => {
        const buildStatusFixtures = async () => {
            const lead = await makeLead(dataSource);
            const pending = await makeStage(dataSource, { name: "Demo", conversionLikelihood: 0.5 });
            const won = await makeStage(dataSource, { name: "Signed", status: "won" });
            const lost = await makeStage(dataSource, { name: "Ghosted", status: "lost" });

            const make = (stageId: number, value: number, closeDate?: string) =>
                createOpportunity(dataSource, { leadId: lead.id, stageId, value, closeDate });

            return {
                undatedSmall: await make(pending.id, 5_000),
                undatedBig: await make(pending.id, 9_000),
                overdueOld: await make(pending.id, 3_000, dayIn(-2, 15)),
                overdueRecent: await make(pending.id, 4_000, dayIn(-1, 15)),
                upcoming: await make(pending.id, 7_000, dayIn(1, 15)),
                wonDated: await make(won.id, 20_000, dayIn(-1, 20)),
                lostUndated: await make(lost.id, 6_000),
            };
        };

        it("selects the right rows per bucket without overlapping", async () => {
            const rows = await buildStatusFixtures();

            const undated = await statusReport(dataSource.manager, { status: "undated" });
            const past = await statusReport(dataSource.manager, { status: "past" });
            const closed = await statusReport(dataSource.manager, { status: "closed" });

            expect(undated.opportunities.map(o => o.id).sort()).toEqual(
                [rows.undatedSmall.id, rows.undatedBig.id].sort(),
            );
            expect(past.opportunities.map(o => o.id).sort()).toEqual(
                [rows.overdueOld.id, rows.overdueRecent.id].sort(),
            );
            expect(closed.opportunities.map(o => o.id).sort()).toEqual(
                [rows.wonDated.id, rows.lostUndated.id].sort(),
            );

            const all = [...undated.opportunities, ...past.opportunities, ...closed.opportunities].map(
                o => o.id,
            );
            expect(new Set(all).size).toBe(all.length);
            // The one opportunity closing in the future belongs to no bucket.
            expect(all).not.toContain(rows.upcoming.id);
        });

        it("orders undated by value and the dated buckets by close date, nulls last", async () => {
            const rows = await buildStatusFixtures();

            const undated = await statusReport(dataSource.manager, { status: "undated" });
            const past = await statusReport(dataSource.manager, { status: "past" });
            const closed = await statusReport(dataSource.manager, { status: "closed" });

            expect(undated.opportunities.map(o => o.id)).toEqual([rows.undatedBig.id, rows.undatedSmall.id]);
            expect(past.opportunities.map(o => o.id)).toEqual([rows.overdueRecent.id, rows.overdueOld.id]);
            expect(closed.opportunities.map(o => o.id)).toEqual([rows.wonDated.id, rows.lostUndated.id]);
        });

        it("totals every match while the page respects limit", async () => {
            await buildStatusFixtures();

            const report = await statusReport(dataSource.manager, { status: "undated", limit: 1 });

            expect(report).toMatchObject({
                status: "undated",
                limit: 1,
                total: 2,
                totalValue: 14_000,
                expectedValue: 7_000,
                deltaExpectedVsTotal: -7_000,
                hasMore: true,
            });
            expect(report.opportunities).toHaveLength(1);

            const full = await statusReport(dataSource.manager, { status: "undated", limit: 10 });
            expect(full.hasMore).toBe(false);
            expect(full.opportunities).toHaveLength(2);
            expect(full.totalValue).toBe(report.totalValue);
        });

        it("eager-loads lead and stage on every returned opportunity", async () => {
            await buildStatusFixtures();

            const report = await statusReport(dataSource.manager, { status: "closed" });

            for (const opportunity of report.opportunities) {
                expect(opportunity.lead?.id).toBeGreaterThan(0);
                expect(opportunity.stage?.id).toBeGreaterThan(0);
            }
        });

        it("returns an empty bucket rather than failing when nothing matches", async () => {
            const report = await statusReport(dataSource.manager, { status: "past" });

            expect(report).toEqual({
                status: "past",
                limit: 10,
                total: 0,
                totalValue: 0,
                expectedValue: 0,
                deltaExpectedVsTotal: 0,
                hasMore: false,
                opportunities: [],
            });
        });

        it("rejects an unknown status or an out-of-range limit", async () => {
            await expect(statusReport(dataSource.manager, { status: "nope" })).rejects.toMatchObject({
                status: 400,
            });
            await expect(
                statusReport(dataSource.manager, { status: "undated", limit: 0 }),
            ).rejects.toMatchObject({ status: 400 });
            await expect(
                statusReport(dataSource.manager, { status: "undated", limit: 501 }),
            ).rejects.toBeInstanceOf(HttpError);
        });
    });
});
