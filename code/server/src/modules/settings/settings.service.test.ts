import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DataSource } from "typeorm";
import { AppSetting } from "../../entity/AppSetting";
import { Opportunity } from "../../entity/Opportunity";
import { Stage } from "../../entity/Stage";
import { SETTING_KEYS } from "../../shared/pricing";
import {
    createTestDataSource,
    expectPipelineConsistent,
    makeLead,
    makeStage,
    seedSettings,
} from "../../test/fixtures";
import { createOpportunity } from "../opportunities/opportunities.service";
import { upsertSetting } from "./settings.service";

describe("settings service", () => {
    let dataSource: DataSource;

    beforeEach(async () => {
        dataSource = await createTestDataSource();
        await seedSettings(dataSource);
    });

    afterEach(async () => {
        await dataSource.destroy();
    });

    it("re-derives won opportunities and their stage total when the won likelihood changes", async () => {
        const lead = await makeLead(dataSource);
        const won = await makeStage(dataSource, { status: "won", conversionLikelihood: 1 });
        await createOpportunity(dataSource, { leadId: lead.id, stageId: won.id, value: 10_000 });

        await upsertSetting(dataSource, SETTING_KEYS.wonStageLikelihood, { value: "0.9" });

        const opportunity = await dataSource.manager.findOneOrFail(Opportunity, { where: {} });
        expect(opportunity.expectedValue).toBe(9_000);

        const stage = await dataSource.manager.findOneOrFail(Stage, { where: { id: won.id } });
        expect(stage.expectedValue).toBe(9_000);
        await expectPipelineConsistent(dataSource);
    });

    it("re-derives lost opportunities when the lost likelihood changes", async () => {
        const lead = await makeLead(dataSource);
        const lost = await makeStage(dataSource, { status: "lost", conversionLikelihood: 0 });
        await createOpportunity(dataSource, { leadId: lead.id, stageId: lost.id, value: 10_000 });

        await upsertSetting(dataSource, SETTING_KEYS.lostStageLikelihood, { value: "0.1" });

        const stage = await dataSource.manager.findOneOrFail(Stage, { where: { id: lost.id } });
        expect(stage.expectedValue).toBe(1_000);
        await expectPipelineConsistent(dataSource);
    });

    it("leaves pending stages untouched when a won/lost likelihood changes", async () => {
        const lead = await makeLead(dataSource);
        const pending = await makeStage(dataSource, { conversionLikelihood: 0.5 });
        await createOpportunity(dataSource, { leadId: lead.id, stageId: pending.id, value: 10_000 });

        await upsertSetting(dataSource, SETTING_KEYS.wonStageLikelihood, { value: "0.25" });

        const stage = await dataSource.manager.findOneOrFail(Stage, { where: { id: pending.id } });
        expect(stage.expectedValue).toBe(5_000);
        await expectPipelineConsistent(dataSource);
    });

    it("creates a setting that does not exist yet", async () => {
        const setting = await upsertSetting(dataSource, "someNewKey", { value: "hello" });

        expect(setting).toMatchObject({ key: "someNewKey", value: "hello" });
        expect(await dataSource.manager.findOneOrFail(AppSetting, { where: { key: "someNewKey" } })).toMatchObject(
            { value: "hello" },
        );
    });

    it("does not touch the pipeline for an unrelated setting", async () => {
        const lead = await makeLead(dataSource);
        const won = await makeStage(dataSource, { status: "won" });
        await createOpportunity(dataSource, { leadId: lead.id, stageId: won.id, value: 10_000 });

        await upsertSetting(dataSource, SETTING_KEYS.minimumOpportunityValue, { value: "2000" });

        const stage = await dataSource.manager.findOneOrFail(Stage, { where: { id: won.id } });
        expect(stage.expectedValue).toBe(10_000);
        await expectPipelineConsistent(dataSource);
    });

    it("rejects a body with no value without writing the setting", async () => {
        await expect(upsertSetting(dataSource, "brandNew", {})).rejects.toMatchObject({ status: 400 });
        expect(await dataSource.manager.findOne(AppSetting, { where: { key: "brandNew" } })).toBeNull();
    });
});
