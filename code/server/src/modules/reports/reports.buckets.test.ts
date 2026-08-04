import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DataSource } from "typeorm";
import { CustomField } from "../../entity/CustomField";
import { Opportunity } from "../../entity/Opportunity";
import { createTestDataSource, makeLead, makeStage, seedSettings } from "../../test/fixtures";
import { createOpportunity } from "../opportunities/opportunities.service";
import { monthlyReport, statusReport } from "./reports.service";

/**
 * Cross-checks the report buckets from the outside: month boundaries, the three
 * status buckets staying disjoint, and totals covering every match while the
 * returned page stays capped.
 */
describe("report buckets", () => {
    let dataSource: DataSource;

    beforeEach(async () => {
        dataSource = await createTestDataSource();
        await seedSettings(dataSource);
    });

    afterEach(async () => {
        await dataSource.destroy();
    });

    const monthKey = (offset: number) => {
        const now = new Date();
        const index = now.getUTCFullYear() * 12 + now.getUTCMonth() + offset;
        const year = Math.floor(index / 12);
        const month = index - year * 12 + 1;
        return `${year}-${String(month).padStart(2, "0")}`;
    };

    const lastDayOf = (monthOffset: number) => {
        const now = new Date();
        // Day 0 of the *next* month is the last day of the target month.
        const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + monthOffset + 1, 0));
        return date.toISOString().slice(0, 10);
    };

    const firstDayOf = (monthOffset: number) => `${monthKey(monthOffset)}-01`;

    it("puts first-day and last-day opportunities in the same month", async () => {
        const lead = await makeLead(dataSource);
        const stage = await makeStage(dataSource, { conversionLikelihood: 0.5 });

        await createOpportunity(dataSource, {
            leadId: lead.id,
            stageId: stage.id,
            value: 10_000,
            closeDate: firstDayOf(1),
        });
        await createOpportunity(dataSource, {
            leadId: lead.id,
            stageId: stage.id,
            value: 20_000,
            closeDate: lastDayOf(1),
        });

        const report = await monthlyReport(dataSource.manager, {});
        const target = report.months.find(month => month.month === monthKey(1));

        expect(target).toBeDefined();
        expect(target!.count).toBe(2);
        expect(target!.totalValue).toBe(30_000);
        // Neither leaked into the neighbouring months.
        expect(report.months.find(month => month.month === monthKey(0))!.count).toBe(0);
        expect(report.months.find(month => month.month === monthKey(2))!.count).toBe(0);
    });

    it("keeps the three status buckets disjoint and complete", async () => {
        const lead = await makeLead(dataSource);
        const pending = await makeStage(dataSource, { conversionLikelihood: 0.5 });
        const won = await makeStage(dataSource, { status: "won" });
        const lost = await makeStage(dataSource, { status: "lost" });

        await createOpportunity(dataSource, { leadId: lead.id, stageId: pending.id, value: 10_000 });
        await createOpportunity(dataSource, {
            leadId: lead.id,
            stageId: pending.id,
            value: 11_000,
            closeDate: lastDayOf(-2),
        });
        await createOpportunity(dataSource, {
            leadId: lead.id,
            stageId: pending.id,
            value: 12_000,
            closeDate: firstDayOf(2),
        });
        // A won deal with a past close date must be "closed", never "past".
        await createOpportunity(dataSource, {
            leadId: lead.id,
            stageId: won.id,
            value: 13_000,
            closeDate: lastDayOf(-2),
        });
        // A lost deal with no close date must be "closed", never "undated".
        await createOpportunity(dataSource, { leadId: lead.id, stageId: lost.id, value: 14_000 });

        const buckets = await Promise.all(
            (["undated", "past", "closed"] as const).map(status =>
                statusReport(dataSource.manager, { status, limit: 500 }),
            ),
        );

        const ids = buckets.map(bucket => bucket.opportunities.map(opportunity => opportunity.id));
        const flat = ids.flat();

        // Disjoint: no opportunity appears in two buckets.
        expect(new Set(flat).size).toBe(flat.length);

        expect(ids[0]).toHaveLength(1); // undated: only the pending one
        expect(ids[1]).toHaveLength(1); // past: only the pending overdue one
        expect(ids[2]).toHaveLength(2); // closed: the won and the lost

        // The future-dated pending opportunity belongs to none of them.
        expect(await dataSource.manager.count(Opportunity)).toBe(5);
        expect(flat).toHaveLength(4);
    });

    describe("grouping by a custom field", () => {
        const defineRegionField = async () => {
            await dataSource.manager.save(
                Object.assign(new CustomField(), {
                    name: "region",
                    label: "Region",
                    entity: "opportunity",
                    type: "text",
                }),
            );
        };

        it("splits a month by the custom field's value", async () => {
            await defineRegionField();
            const lead = await makeLead(dataSource);
            const stage = await makeStage(dataSource, { conversionLikelihood: 0.5 });
            const closeDate = firstDayOf(1);

            await createOpportunity(dataSource, {
                leadId: lead.id,
                stageId: stage.id,
                value: 10_000,
                closeDate,
                customFields: { region: "EMEA" },
            });
            await createOpportunity(dataSource, {
                leadId: lead.id,
                stageId: stage.id,
                value: 30_000,
                closeDate,
                customFields: { region: "NA" },
            });
            await createOpportunity(dataSource, {
                leadId: lead.id,
                stageId: stage.id,
                value: 5_000,
                closeDate,
                customFields: { region: "NA" },
            });

            const report = await monthlyReport(dataSource.manager, { groupBy: "region" });
            const target = report.months.find(month => month.month === monthKey(1))!;

            expect(report.groupBy).toBe("region");
            expect(report.groupKeys).toEqual(["EMEA", "NA"]);
            // Largest first.
            expect(target.groups).toEqual([
                { key: "NA", totalValue: 35_000, expectedValue: 17_500, count: 2 },
                { key: "EMEA", totalValue: 10_000, expectedValue: 5_000, count: 1 },
            ]);
            // The group totals reconcile with the month's own totals.
            expect(target.groups!.reduce((total, group) => total + group.totalValue, 0)).toBe(
                target.totalValue,
            );
        });

        it("collects blank and missing values into one bucket, sorted last", async () => {
            await defineRegionField();
            const lead = await makeLead(dataSource);
            const stage = await makeStage(dataSource);
            const closeDate = firstDayOf(1);

            await createOpportunity(dataSource, { leadId: lead.id, stageId: stage.id, value: 1_000, closeDate });
            await createOpportunity(dataSource, {
                leadId: lead.id,
                stageId: stage.id,
                value: 2_000,
                closeDate,
                customFields: { region: "   " },
            });
            await createOpportunity(dataSource, {
                leadId: lead.id,
                stageId: stage.id,
                value: 3_000,
                closeDate,
                customFields: { region: "APAC" },
            });

            const report = await monthlyReport(dataSource.manager, { groupBy: "region" });
            const target = report.months.find(month => month.month === monthKey(1))!;

            expect(report.groupKeys).toEqual(["APAC", "Unset"]);
            expect(target.groups).toContainEqual({
                key: "Unset",
                totalValue: 3_000,
                expectedValue: 1_500,
                count: 2,
            });
        });

        it("omits groups entirely when no grouping was asked for", async () => {
            const report = await monthlyReport(dataSource.manager, {});
            expect(report.groupBy).toBeUndefined();
            expect(report.months.every(month => month.groups === undefined)).toBe(true);
        });

        it("rejects a field that is not an opportunity custom field", async () => {
            await defineRegionField();
            await expect(monthlyReport(dataSource.manager, { groupBy: "nope" })).rejects.toMatchObject({
                status: 400,
            });
        });
    });

    it("treats an empty limit as the default rather than rejecting it", async () => {
        const lead = await makeLead(dataSource);
        const stage = await makeStage(dataSource);
        for (let index = 0; index < 12; index++) {
            await createOpportunity(dataSource, { leadId: lead.id, stageId: stage.id, value: 1_000 });
        }

        const report = await statusReport(dataSource.manager, { status: "undated", limit: "" });

        expect(report.limit).toBe(10);
        expect(report.opportunities).toHaveLength(10);
        expect(report.total).toBe(12);
    });

    it("reports at risk as booked minus expected, never negative", async () => {
        const lead = await makeLead(dataSource);
        const stage = await makeStage(dataSource, { conversionLikelihood: 0.25 });
        await createOpportunity(dataSource, { leadId: lead.id, stageId: stage.id, value: 10_000 });

        const report = await statusReport(dataSource.manager, { status: "undated" });

        expect(report.totalValue).toBe(10_000);
        expect(report.expectedValue).toBe(2_500);
        expect(report.atRisk).toBe(7_500);
    });

    it("reports totals over all matches while capping the page", async () => {
        const lead = await makeLead(dataSource);
        const pending = await makeStage(dataSource);
        for (let index = 0; index < 5; index++) {
            await createOpportunity(dataSource, { leadId: lead.id, stageId: pending.id, value: 10_000 });
        }

        const report = await statusReport(dataSource.manager, { status: "undated", limit: 2 });

        expect(report.total).toBe(5);
        expect(report.totalValue).toBe(50_000);
        expect(report.opportunities).toHaveLength(2);
        expect(report.hasMore).toBe(true);
    });
});
