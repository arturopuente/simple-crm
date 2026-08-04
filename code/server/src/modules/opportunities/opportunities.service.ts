import {
    opportunityDateRangeSchema,
    opportunityInputSchema,
    opportunityUpdateSchema,
} from "@simple-crm/shared";
import { DataSource, EntityManager } from "typeorm";
import { Lead } from "../../entity/Lead";
import { Opportunity } from "../../entity/Opportunity";
import { Stage } from "../../entity/Stage";
import { HttpError } from "../../shared/http-error";
import { expectedValueFor, loadPricingSettings, PricingSettings } from "../../shared/pricing";
import { parseOrThrow } from "../../shared/validate";
import { refreshStageTotals } from "../stages/stages.service";

export const listOpportunities = (manager: EntityManager): Promise<Opportunity[]> =>
    manager.find(Opportunity, { order: { id: "ASC" } });

export const findOpportunityOrFail = async (manager: EntityManager, id: number): Promise<Opportunity> => {
    const opportunity = await manager.findOne(Opportunity, { where: { id } });
    if (!opportunity) throw HttpError.notFound(`Opportunity ${id} not found`);
    return opportunity;
};

/**
 * The shared schema already rejects non-positive values; this is the separately
 * configurable floor from app settings.
 */
const assertAboveMinimum = (value: number, settings: PricingSettings): number => {
    if (value < settings.minimumOpportunityValue) {
        const message = `Value must be at least ${settings.minimumOpportunityValue}`;
        // Named so the form can show it against the Value input, like a schema failure.
        throw HttpError.badRequest(message, { value: message });
    }
    return value;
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
export const createOpportunity = async (dataSource: DataSource, input: unknown): Promise<Opportunity> =>
    dataSource.transaction(async manager => {
        const body = parseOrThrow(opportunityInputSchema, input);
        const settings = await loadPricingSettings(manager);

        const opportunity = new Opportunity();
        opportunity.lead = await findLeadOrFail(manager, body.leadId);
        opportunity.stage = await resolveStage(manager, body.stageId);
        opportunity.value = assertAboveMinimum(body.value, settings);
        opportunity.name = body.name ?? null;
        opportunity.startDate = body.startDate;
        opportunity.closeDate = body.closeDate;
        opportunity.customFields = body.customFields;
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
    input: unknown,
): Promise<Opportunity> =>
    dataSource.transaction(async manager => {
        const body = parseOrThrow(opportunityUpdateSchema, input);
        const settings = await loadPricingSettings(manager);
        const opportunity = await findOpportunityOrFail(manager, id);
        const previousStageId = opportunity.stage.id;

        if (body.stageId !== undefined) opportunity.stage = await resolveStage(manager, body.stageId);
        if (body.leadId !== undefined) opportunity.lead = await findLeadOrFail(manager, body.leadId);
        if (body.value !== undefined) opportunity.value = assertAboveMinimum(body.value, settings);
        if (body.name !== undefined) opportunity.name = body.name ?? null;
        if (body.customFields !== undefined) opportunity.customFields = body.customFields;

        // A partial body can't be range-checked on its own — validate the dates as merged.
        const dates = parseOrThrow(opportunityDateRangeSchema, {
            startDate: body.startDate !== undefined ? body.startDate : opportunity.startDate,
            closeDate: body.closeDate !== undefined ? body.closeDate : opportunity.closeDate,
        });
        opportunity.startDate = dates.startDate;
        opportunity.closeDate = dates.closeDate;

        opportunity.expectedValue = expectedValueFor(opportunity.value, opportunity.stage, settings);

        await manager.save(opportunity);
        await refreshStageTotals(manager, [previousStageId, opportunity.stage.id]);
        return opportunity;
    });

export const deleteOpportunity = async (dataSource: DataSource, id: number): Promise<{ success: true }> =>
    dataSource.transaction(async manager => {
        const opportunity = await manager.findOne(Opportunity, { where: { id } });
        if (!opportunity) return { success: true as const };

        const stageId = opportunity.stage.id;
        await manager.remove(opportunity);
        await refreshStageTotals(manager, [stageId]);
        return { success: true as const };
    });
