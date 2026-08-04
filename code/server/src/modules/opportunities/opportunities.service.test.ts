import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DataSource } from "typeorm";
import { Opportunity } from "../../entity/Opportunity";
import { Stage } from "../../entity/Stage";
import {
    createTestDataSource,
    expectPipelineConsistent,
    makeLead,
    makeStage,
    seedSettings,
} from "../../test/fixtures";
import { createOpportunity, deleteOpportunity, updateOpportunity } from "./opportunities.service";

describe("opportunities service", () => {
    let dataSource: DataSource;

    beforeEach(async () => {
        dataSource = await createTestDataSource();
        await seedSettings(dataSource);
    });

    afterEach(async () => {
        await dataSource.destroy();
    });

    const stageTotal = async (id: number) =>
        (await dataSource.manager.findOneOrFail(Stage, { where: { id } })).expectedValue;

    describe("createOpportunity", () => {
        it("prices the opportunity and adds it to the stage total", async () => {
            const lead = await makeLead(dataSource);
            const stage = await makeStage(dataSource, { conversionLikelihood: 0.4 });

            const opportunity = await createOpportunity(dataSource, {
                leadId: lead.id,
                stageId: stage.id,
                value: 10_000,
            });

            expect(opportunity.expectedValue).toBe(4_000);
            expect(await stageTotal(stage.id)).toBe(4_000);
            await expectPipelineConsistent(dataSource);
        });

        it("rejects an unknown lead without writing an orphan row", async () => {
            const stage = await makeStage(dataSource);

            await expect(
                createOpportunity(dataSource, { leadId: 999, stageId: stage.id, value: 10_000 }),
            ).rejects.toMatchObject({ status: 400 });

            expect(await dataSource.manager.count(Opportunity)).toBe(0);
            expect(await stageTotal(stage.id)).toBe(0);
        });

        it("rejects an unknown stage without writing an orphan row", async () => {
            const lead = await makeLead(dataSource);

            await expect(
                createOpportunity(dataSource, { leadId: lead.id, stageId: 999, value: 10_000 }),
            ).rejects.toMatchObject({ status: 400 });

            expect(await dataSource.manager.count(Opportunity)).toBe(0);
        });

        it("enforces the minimum value setting and leaves the stage total alone", async () => {
            const lead = await makeLead(dataSource);
            const stage = await makeStage(dataSource);

            await expect(
                createOpportunity(dataSource, { leadId: lead.id, stageId: stage.id, value: 10 }),
            ).rejects.toMatchObject({ status: 400 });

            expect(await dataSource.manager.count(Opportunity)).toBe(0);
            expect(await stageTotal(stage.id)).toBe(0);
        });
    });

    describe("updateOpportunity", () => {
        it("moves value from the old stage to the new one", async () => {
            const lead = await makeLead(dataSource);
            const from = await makeStage(dataSource, { conversionLikelihood: 0.5 });
            const to = await makeStage(dataSource, { conversionLikelihood: 0.8 });
            const opportunity = await createOpportunity(dataSource, {
                leadId: lead.id,
                stageId: from.id,
                value: 10_000,
            });

            await updateOpportunity(dataSource, opportunity.id, { stageId: to.id });

            expect(await stageTotal(from.id)).toBe(0);
            expect(await stageTotal(to.id)).toBe(8_000);
            await expectPipelineConsistent(dataSource);
        });

        it("keeps sibling opportunities counted when one leaves the stage", async () => {
            const lead = await makeLead(dataSource);
            const from = await makeStage(dataSource, { conversionLikelihood: 0.5 });
            const to = await makeStage(dataSource, { conversionLikelihood: 0.5 });
            const moving = await createOpportunity(dataSource, {
                leadId: lead.id,
                stageId: from.id,
                value: 10_000,
            });
            await createOpportunity(dataSource, { leadId: lead.id, stageId: from.id, value: 4_000 });

            await updateOpportunity(dataSource, moving.id, { stageId: to.id });

            expect(await stageTotal(from.id)).toBe(2_000);
            expect(await stageTotal(to.id)).toBe(5_000);
            await expectPipelineConsistent(dataSource);
        });

        it("re-prices when only the value changes", async () => {
            const lead = await makeLead(dataSource);
            const stage = await makeStage(dataSource, { conversionLikelihood: 0.5 });
            const opportunity = await createOpportunity(dataSource, {
                leadId: lead.id,
                stageId: stage.id,
                value: 10_000,
            });

            await updateOpportunity(dataSource, opportunity.id, { value: 30_000 });

            expect(await stageTotal(stage.id)).toBe(15_000);
            await expectPipelineConsistent(dataSource);
        });

        it("rolls back a stage move when the value is below the minimum", async () => {
            const lead = await makeLead(dataSource);
            const from = await makeStage(dataSource, { conversionLikelihood: 0.5 });
            const to = await makeStage(dataSource, { conversionLikelihood: 0.8 });
            const opportunity = await createOpportunity(dataSource, {
                leadId: lead.id,
                stageId: from.id,
                value: 10_000,
            });

            await expect(
                updateOpportunity(dataSource, opportunity.id, { stageId: to.id, value: 5 }),
            ).rejects.toMatchObject({ status: 400 });

            const reloaded = await dataSource.manager.findOneOrFail(Opportunity, {
                where: { id: opportunity.id },
            });
            expect(reloaded.stage.id).toBe(from.id);
            expect(reloaded.value).toBe(10_000);
            expect(await stageTotal(from.id)).toBe(5_000);
            expect(await stageTotal(to.id)).toBe(0);
            await expectPipelineConsistent(dataSource);
        });

        it("404s on an unknown opportunity", async () => {
            await expect(updateOpportunity(dataSource, 999, { value: 10_000 })).rejects.toMatchObject({
                status: 404,
            });
        });
    });

    describe("deleteOpportunity", () => {
        it("removes the opportunity and its share of the stage total", async () => {
            const lead = await makeLead(dataSource);
            const stage = await makeStage(dataSource, { conversionLikelihood: 0.5 });
            const doomed = await createOpportunity(dataSource, {
                leadId: lead.id,
                stageId: stage.id,
                value: 10_000,
            });
            await createOpportunity(dataSource, { leadId: lead.id, stageId: stage.id, value: 6_000 });

            await deleteOpportunity(dataSource, doomed.id);

            expect(await dataSource.manager.count(Opportunity)).toBe(1);
            expect(await stageTotal(stage.id)).toBe(3_000);
            await expectPipelineConsistent(dataSource);
        });

        it("is a no-op for an id that does not exist", async () => {
            await expect(deleteOpportunity(dataSource, 999)).resolves.toEqual({ success: true });
        });
    });
    describe("start and close dates", () => {
        const setup = async () => {
            const lead = await makeLead(dataSource);
            const stage = await makeStage(dataSource, { conversionLikelihood: 0.5 });
            return { lead, stage };
        };

        it("stores the dates given on create", async () => {
            const { lead, stage } = await setup();

            const opportunity = await createOpportunity(dataSource, {
                leadId: lead.id,
                stageId: stage.id,
                value: 10_000,
                startDate: "2026-01-10",
                closeDate: "2026-03-20",
            });

            const stored = await dataSource.manager.findOneOrFail(Opportunity, {
                where: { id: opportunity.id },
            });
            expect(stored.startDate?.toISOString()).toBe("2026-01-10T00:00:00.000Z");
            expect(stored.closeDate?.toISOString()).toBe("2026-03-20T00:00:00.000Z");
        });

        it("defaults both dates to null when they are absent", async () => {
            const { lead, stage } = await setup();

            const opportunity = await createOpportunity(dataSource, {
                leadId: lead.id,
                stageId: stage.id,
                value: 10_000,
            });

            expect(opportunity.startDate).toBeNull();
            expect(opportunity.closeDate).toBeNull();
        });

        it("keeps the same calendar day across repeated saves", async () => {
            const { lead, stage } = await setup();
            const opportunity = await createOpportunity(dataSource, {
                leadId: lead.id,
                stageId: stage.id,
                value: 10_000,
                startDate: "2026-05-01",
                closeDate: "2026-06-01",
            });

            // Each update rewrites both dates; they must not walk a day per save.
            for (const value of [11_000, 12_000, 13_000]) {
                await updateOpportunity(dataSource, opportunity.id, { value });
            }

            const stored = await dataSource.manager.findOneOrFail(Opportunity, {
                where: { id: opportunity.id },
            });
            expect(stored.startDate?.toISOString()).toBe("2026-05-01T00:00:00.000Z");
            expect(stored.closeDate?.toISOString()).toBe("2026-06-01T00:00:00.000Z");
        });

        it("rejects a close date before the start date without writing a row", async () => {
            const { lead, stage } = await setup();

            await expect(
                createOpportunity(dataSource, {
                    leadId: lead.id,
                    stageId: stage.id,
                    value: 10_000,
                    startDate: "2026-05-01",
                    closeDate: "2026-04-01",
                }),
            ).rejects.toMatchObject({ status: 400 });

            expect(await dataSource.manager.count(Opportunity)).toBe(0);
            expect(await stageTotal(stage.id)).toBe(0);
        });

        it("checks a partial update against the stored dates, not just the body", async () => {
            const { lead, stage } = await setup();
            const opportunity = await createOpportunity(dataSource, {
                leadId: lead.id,
                stageId: stage.id,
                value: 10_000,
                startDate: "2026-05-01",
                closeDate: "2026-06-01",
            });

            // Body alone looks fine — it is only invalid against the stored startDate.
            await expect(
                updateOpportunity(dataSource, opportunity.id, { closeDate: "2026-04-01" }),
            ).rejects.toMatchObject({ status: 400 });

            const stored = await dataSource.manager.findOneOrFail(Opportunity, {
                where: { id: opportunity.id },
            });
            expect(stored.closeDate?.toISOString()).toBe("2026-06-01T00:00:00.000Z");
        });

        it("rolls back a stage move when the merged dates are invalid", async () => {
            const { lead, stage } = await setup();
            const target = await makeStage(dataSource, { conversionLikelihood: 0.9 });
            const opportunity = await createOpportunity(dataSource, {
                leadId: lead.id,
                stageId: stage.id,
                value: 10_000,
                startDate: "2026-05-01",
                closeDate: "2026-06-01",
            });

            await expect(
                updateOpportunity(dataSource, opportunity.id, {
                    stageId: target.id,
                    startDate: "2026-07-01",
                }),
            ).rejects.toMatchObject({ status: 400 });

            const stored = await dataSource.manager.findOneOrFail(Opportunity, {
                where: { id: opportunity.id },
            });
            expect(stored.stage.id).toBe(stage.id);
            expect(await stageTotal(stage.id)).toBe(5_000);
            expect(await stageTotal(target.id)).toBe(0);
            await expectPipelineConsistent(dataSource);
        });

        it("clears a date when an empty string comes back from a date input", async () => {
            const { lead, stage } = await setup();
            const opportunity = await createOpportunity(dataSource, {
                leadId: lead.id,
                stageId: stage.id,
                value: 10_000,
                startDate: "2026-05-01",
                closeDate: "2026-06-01",
            });

            await updateOpportunity(dataSource, opportunity.id, { closeDate: "" });

            const stored = await dataSource.manager.findOneOrFail(Opportunity, {
                where: { id: opportunity.id },
            });
            expect(stored.closeDate).toBeNull();
            expect(stored.startDate?.toISOString()).toBe("2026-05-01T00:00:00.000Z");
        });
    });

    describe("schema validation", () => {
        it("rejects a missing lead id with the schema message", async () => {
            const stage = await makeStage(dataSource);

            await expect(
                createOpportunity(dataSource, { stageId: stage.id, value: 10_000 }),
            ).rejects.toMatchObject({ status: 400 });
            expect(await dataSource.manager.count(Opportunity)).toBe(0);
        });

        it("rejects a negative value before the minimum check runs", async () => {
            const lead = await makeLead(dataSource);
            const stage = await makeStage(dataSource);

            await expect(
                createOpportunity(dataSource, { leadId: lead.id, stageId: stage.id, value: -5 }),
            ).rejects.toMatchObject({ status: 400, message: expect.stringContaining("value") });
        });
    });
});
