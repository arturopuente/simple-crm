import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DataSource } from "typeorm";
import { Stage } from "../../entity/Stage";
import { createTestDataSource, makeLead, makeStage, seedSettings } from "../../test/fixtures";
import { createOpportunity } from "../opportunities/opportunities.service";
import { pipelineReport, summaryReport } from "./reports.service";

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
});
