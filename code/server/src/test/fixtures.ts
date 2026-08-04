import { expect } from "vitest";
import { DataSource } from "typeorm";
import { createDataSource } from "../data-source";
import { AppSetting } from "../entity/AppSetting";
import { Lead } from "../entity/Lead";
import { Opportunity } from "../entity/Opportunity";
import { Stage, StageStatus } from "../entity/Stage";
import { expectedValueFor, loadPricingSettings, SETTING_KEYS } from "../shared/pricing";

export const createTestDataSource = async (): Promise<DataSource> => {
    const dataSource = createDataSource({ database: ":memory:", dropSchema: true });
    await dataSource.initialize();
    return dataSource;
};

export const seedSettings = async (
    dataSource: DataSource,
    overrides: Partial<Record<keyof typeof SETTING_KEYS, string>> = {},
): Promise<void> => {
    const defaults: Record<string, string> = {
        [SETTING_KEYS.wonStageLikelihood]: "1.0",
        [SETTING_KEYS.lostStageLikelihood]: "0.0",
        [SETTING_KEYS.minimumOpportunityValue]: "1000",
        [SETTING_KEYS.defaultStageConversionLikelihood]: "0.5",
        ...overrides,
    };

    await dataSource.manager.save(
        Object.entries(defaults).map(([key, value]) => Object.assign(new AppSetting(), { key, value })),
    );
};

let stageOrder = 0;

export const makeStage = (
    dataSource: DataSource,
    attrs: { name?: string; status?: StageStatus; conversionLikelihood?: number; order?: number } = {},
): Promise<Stage> =>
    dataSource.manager.save(
        Object.assign(new Stage(), {
            name: attrs.name ?? `Stage ${++stageOrder}`,
            status: attrs.status ?? "pending",
            conversionLikelihood: attrs.conversionLikelihood ?? 0.5,
            order: attrs.order ?? ++stageOrder,
            expectedValue: 0,
        }),
    );

export const makeLead = (dataSource: DataSource, attrs: Partial<Lead> = {}): Promise<Lead> =>
    dataSource.manager.save(
        Object.assign(new Lead(), {
            firstName: "Test",
            lastName: "Lead",
            age: 40,
            phoneNumber: "555-0000",
            customFields: {},
            ...attrs,
        }),
    );

/**
 * The invariants every mutation in this codebase has to preserve:
 *  1. every opportunity points at a stage and a lead that still exist;
 *  2. every opportunity's expectedValue matches value x the stage's likelihood;
 *  3. every stage's cached expectedValue equals the sum of its opportunities'.
 *
 * Called after each scenario so a regression shows up as a failing invariant
 * rather than as quietly wrong numbers on the pipeline report.
 */
export const expectPipelineConsistent = async (dataSource: DataSource): Promise<void> => {
    const pricing = await loadPricingSettings(dataSource.manager);
    const stages = await dataSource.manager.find(Stage);
    const leads = await dataSource.manager.find(Lead);
    const opportunities = await dataSource.manager.find(Opportunity);

    const stageIds = new Set(stages.map(s => s.id));
    const leadIds = new Set(leads.map(l => l.id));

    for (const opportunity of opportunities) {
        expect(opportunity.stage, `opportunity ${opportunity.id} has no stage`).toBeTruthy();
        expect(opportunity.lead, `opportunity ${opportunity.id} has no lead`).toBeTruthy();
        expect(stageIds, `opportunity ${opportunity.id} points at a missing stage`).toContain(
            opportunity.stage.id,
        );
        expect(leadIds, `opportunity ${opportunity.id} points at a missing lead`).toContain(
            opportunity.lead.id,
        );

        const stage = stages.find(s => s.id === opportunity.stage.id)!;
        expect(
            opportunity.expectedValue,
            `opportunity ${opportunity.id} has a stale expectedValue`,
        ).toBeCloseTo(expectedValueFor(opportunity.value, stage, pricing), 6);
    }

    for (const stage of stages) {
        const total = opportunities
            .filter(opportunity => opportunity.stage.id === stage.id)
            .reduce((sum, opportunity) => sum + (opportunity.expectedValue ?? 0), 0);
        expect(stage.expectedValue ?? 0, `stage ${stage.id} total drifted`).toBeCloseTo(total, 6);
    }
};
