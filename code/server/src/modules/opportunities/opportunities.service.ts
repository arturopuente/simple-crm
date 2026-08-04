import { DataSource, EntityManager } from "typeorm";
import { Lead } from "../../entity/Lead";
import { Opportunity } from "../../entity/Opportunity";
import { Stage } from "../../entity/Stage";
import { HttpError } from "../../shared/http-error";
import { expectedValueFor, loadPricingSettings, PricingSettings } from "../../shared/pricing";
import { refreshStageTotals } from "../stages/stages.service";

export interface CreateOpportunityInput {
    leadId: number;
    stageId: number;
    value: number;
    name?: string;
    customFields?: Record<string, unknown>;
}

export interface UpdateOpportunityInput {
    leadId?: number;
    stageId?: number;
    value?: number;
    name?: string;
    customFields?: Record<string, unknown>;
}

export const listOpportunities = (manager: EntityManager): Promise<Opportunity[]> =>
    manager.find(Opportunity, { order: { id: "ASC" } });

export const findOpportunityOrFail = async (manager: EntityManager, id: number): Promise<Opportunity> => {
    const opportunity = await manager.findOne(Opportunity, { where: { id } });
    if (!opportunity) throw HttpError.notFound(`Opportunity ${id} not found`);
    return opportunity;
};

const assertValue = (value: unknown, settings: PricingSettings): number => {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) throw HttpError.badRequest("value must be a number");
    if (parsed < settings.minimumOpportunityValue) {
        throw HttpError.badRequest(`Value must be at least ${settings.minimumOpportunityValue}`);
    }
    return parsed;
};

const findLeadOrFail = async (manager: EntityManager, id: number): Promise<Lead> => {
    const lead = await manager.findOne(Lead, { where: { id } });
    if (!lead) throw HttpError.badRequest(`Lead ${id} not found`);
    return lead;
};

const resolveStage = async (manager: EntityManager, id: number): Promise<Stage> => {
    const stage = await manager.findOne(Stage, { where: { id } });
    if (!stage) throw HttpError.badRequest(`Stage ${id} not found`);
    return stage;
};

/**
 * Creates an opportunity and refreshes its stage total in one transaction, so a
 * rejected opportunity can never leave a stage total counting a row that does not exist.
 */
export const createOpportunity = async (
    dataSource: DataSource,
    input: CreateOpportunityInput,
): Promise<Opportunity> =>
    dataSource.transaction(async manager => {
        const settings = await loadPricingSettings(manager);

        const opportunity = new Opportunity();
        opportunity.lead = await findLeadOrFail(manager, input.leadId);
        opportunity.stage = await resolveStage(manager, input.stageId);
        opportunity.value = assertValue(input.value, settings);
        if (input.name !== undefined) opportunity.name = input.name;
        opportunity.customFields = input.customFields ?? {};
        opportunity.expectedValue = expectedValueFor(opportunity.value, opportunity.stage, settings);

        await manager.save(opportunity);
        await refreshStageTotals(manager, [opportunity.stage.id]);
        return opportunity;
    });

/**
 * Updates an opportunity and refreshes the totals of both the stage it left and
 * the stage it landed in, in one transaction.
 */
export const updateOpportunity = async (
    dataSource: DataSource,
    id: number,
    input: UpdateOpportunityInput,
): Promise<Opportunity> =>
    dataSource.transaction(async manager => {
        const settings = await loadPricingSettings(manager);
        const opportunity = await findOpportunityOrFail(manager, id);
        const previousStageId = opportunity.stage.id;

        if (input.stageId !== undefined) opportunity.stage = await resolveStage(manager, input.stageId);
        if (input.leadId !== undefined) opportunity.lead = await findLeadOrFail(manager, input.leadId);
        if (input.value !== undefined) opportunity.value = assertValue(input.value, settings);
        if (input.name !== undefined) opportunity.name = input.name;
        if (input.customFields !== undefined) opportunity.customFields = input.customFields;

        opportunity.expectedValue = expectedValueFor(opportunity.value, opportunity.stage, settings);

        await manager.save(opportunity);
        await refreshStageTotals(manager, [previousStageId, opportunity.stage.id]);
        return opportunity;
    });

export const deleteOpportunity = async (
    dataSource: DataSource,
    id: number,
): Promise<{ success: true }> =>
    dataSource.transaction(async manager => {
        const opportunity = await manager.findOne(Opportunity, { where: { id } });
        if (!opportunity) return { success: true as const };

        const stageId = opportunity.stage.id;
        await manager.remove(opportunity);
        await refreshStageTotals(manager, [stageId]);
        return { success: true as const };
    });
