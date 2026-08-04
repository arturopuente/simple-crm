import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DataSource } from "typeorm";
import { Opportunity } from "../../entity/Opportunity";
import { Stage } from "../../entity/Stage";
import { HttpError } from "../../shared/http-error";
import {
    createTestDataSource,
    expectPipelineConsistent,
    makeLead,
    makeStage,
    seedSettings,
} from "../../test/fixtures";
import { createOpportunity } from "../opportunities/opportunities.service";
import { createStage, deleteStage, updateStage } from "./stages.service";

describe("stages service", () => {
    let dataSource: DataSource;

    beforeEach(async () => {
        dataSource = await createTestDataSource();
        await seedSettings(dataSource);
    });

    afterEach(async () => {
        await dataSource.destroy();
    });

    describe("updateStage", () => {
        it("re-derives every opportunity in the stage when the conversion percentage changes", async () => {
            const lead = await makeLead(dataSource);
            const stage = await makeStage(dataSource, { conversionLikelihood: 0.5 });
            await createOpportunity(dataSource, { leadId: lead.id, stageId: stage.id, value: 10_000 });
            await createOpportunity(dataSource, { leadId: lead.id, stageId: stage.id, value: 20_000 });

            await updateStage(dataSource, stage.id, { conversionLikelihood: 0.25 });

            const opportunities = await dataSource.manager.find(Opportunity, { order: { id: "ASC" } });
            expect(opportunities.map(o => o.expectedValue)).toEqual([2_500, 5_000]);

            const reloaded = await dataSource.manager.findOneOrFail(Stage, { where: { id: stage.id } });
            expect(reloaded.expectedValue).toBe(7_500);
            await expectPipelineConsistent(dataSource);
        });

        it("switches to the won likelihood setting when a stage becomes a won stage", async () => {
            const lead = await makeLead(dataSource);
            const stage = await makeStage(dataSource, { conversionLikelihood: 0.3 });
            await createOpportunity(dataSource, { leadId: lead.id, stageId: stage.id, value: 10_000 });

            await updateStage(dataSource, stage.id, { status: "won" });

            const opportunity = await dataSource.manager.findOneOrFail(Opportunity, { where: {} });
            expect(opportunity.expectedValue).toBe(10_000);
            await expectPipelineConsistent(dataSource);
        });

        it("leaves opportunities in other stages untouched", async () => {
            const lead = await makeLead(dataSource);
            const changing = await makeStage(dataSource, { conversionLikelihood: 0.5 });
            const untouched = await makeStage(dataSource, { conversionLikelihood: 0.5 });
            await createOpportunity(dataSource, { leadId: lead.id, stageId: changing.id, value: 10_000 });
            const other = await createOpportunity(dataSource, {
                leadId: lead.id,
                stageId: untouched.id,
                value: 10_000,
            });

            await updateStage(dataSource, changing.id, { conversionLikelihood: 0.9 });

            const reloaded = await dataSource.manager.findOneOrFail(Opportunity, { where: { id: other.id } });
            expect(reloaded.expectedValue).toBe(5_000);
            await expectPipelineConsistent(dataSource);
        });

        it("rolls back the whole update when the new percentage is invalid", async () => {
            const lead = await makeLead(dataSource);
            const stage = await makeStage(dataSource, { conversionLikelihood: 0.5 });
            await createOpportunity(dataSource, { leadId: lead.id, stageId: stage.id, value: 10_000 });

            await expect(
                updateStage(dataSource, stage.id, { name: "Renamed", conversionLikelihood: 4 }),
            ).rejects.toMatchObject({ status: 400 });

            const reloaded = await dataSource.manager.findOneOrFail(Stage, { where: { id: stage.id } });
            expect(reloaded.name).toBe(stage.name);
            expect(reloaded.conversionLikelihood).toBe(0.5);
            await expectPipelineConsistent(dataSource);
        });

        it("404s on an unknown stage instead of throwing on a null", async () => {
            await expect(updateStage(dataSource, 999, { name: "Nope" })).rejects.toBeInstanceOf(HttpError);
            await expect(updateStage(dataSource, 999, { name: "Nope" })).rejects.toMatchObject({ status: 404 });
        });
    });

    describe("deleteStage", () => {
        it("refuses to delete a stage that still has opportunities", async () => {
            const lead = await makeLead(dataSource);
            const stage = await makeStage(dataSource);
            await createOpportunity(dataSource, { leadId: lead.id, stageId: stage.id, value: 10_000 });

            await expect(deleteStage(dataSource, stage.id)).rejects.toMatchObject({ status: 409 });

            expect(await dataSource.manager.count(Stage)).toBe(1);
            expect(await dataSource.manager.count(Opportunity)).toBe(1);
            await expectPipelineConsistent(dataSource);
        });

        it("deletes an empty stage", async () => {
            const stage = await makeStage(dataSource);
            await expect(deleteStage(dataSource, stage.id)).resolves.toEqual({ success: true, reassigned: 0 });
            expect(await dataSource.manager.count(Stage)).toBe(0);
        });

        it("moves opportunities to the target stage and re-derives both totals", async () => {
            const lead = await makeLead(dataSource);
            const source = await makeStage(dataSource, { conversionLikelihood: 0.5 });
            const target = await makeStage(dataSource, { conversionLikelihood: 0.2 });
            await createOpportunity(dataSource, { leadId: lead.id, stageId: source.id, value: 10_000 });
            await createOpportunity(dataSource, { leadId: lead.id, stageId: target.id, value: 5_000 });

            const result = await deleteStage(dataSource, source.id, { reassignToStageId: target.id });

            expect(result).toEqual({ success: true, reassigned: 1 });
            expect(await dataSource.manager.count(Stage)).toBe(1);

            const opportunities = await dataSource.manager.find(Opportunity);
            expect(opportunities).toHaveLength(2);
            expect(opportunities.every(o => o.stage.id === target.id)).toBe(true);
            // Both opportunities are re-priced at the target stage's 20%.
            const reloaded = await dataSource.manager.findOneOrFail(Stage, { where: { id: target.id } });
            expect(reloaded.expectedValue).toBe(3_000);
            await expectPipelineConsistent(dataSource);
        });

        it("rejects reassigning a stage to itself and keeps it intact", async () => {
            const lead = await makeLead(dataSource);
            const stage = await makeStage(dataSource);
            await createOpportunity(dataSource, { leadId: lead.id, stageId: stage.id, value: 10_000 });

            await expect(
                deleteStage(dataSource, stage.id, { reassignToStageId: stage.id }),
            ).rejects.toMatchObject({ status: 400 });

            expect(await dataSource.manager.count(Stage)).toBe(1);
            await expectPipelineConsistent(dataSource);
        });

        it("rolls back when the reassignment target does not exist", async () => {
            const lead = await makeLead(dataSource);
            const stage = await makeStage(dataSource);
            await createOpportunity(dataSource, { leadId: lead.id, stageId: stage.id, value: 10_000 });

            await expect(
                deleteStage(dataSource, stage.id, { reassignToStageId: 4242 }),
            ).rejects.toMatchObject({ status: 404 });

            expect(await dataSource.manager.count(Stage)).toBe(1);
            expect(await dataSource.manager.count(Opportunity)).toBe(1);
            await expectPipelineConsistent(dataSource);
        });
    });

    describe("createStage", () => {
        it("appends to the end of the pipeline and falls back to the default likelihood", async () => {
            await makeStage(dataSource, { order: 7 });

            const stage = await createStage(dataSource, { name: "Negotiation" });

            expect(stage.order).toBe(8);
            expect(stage.conversionLikelihood).toBe(0.5);
            expect(stage.expectedValue).toBe(0);
        });

        it("rejects an out-of-range likelihood without writing a row", async () => {
            await expect(
                createStage(dataSource, { name: "Bad", conversionLikelihood: 1.5 }),
            ).rejects.toMatchObject({ status: 400 });
            expect(await dataSource.manager.count(Stage)).toBe(0);
        });
    });
});
