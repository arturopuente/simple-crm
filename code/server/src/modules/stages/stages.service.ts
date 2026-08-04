import { stageUpdateSchema } from "@simple-crm/shared";
import { DataSource, EntityManager, In } from "typeorm";
import { Opportunity } from "../../entity/Opportunity";
import { Stage } from "../../entity/Stage";
import { HttpError } from "../../shared/http-error";
import { expectedValueFor, loadPricingSettings, PricingSettings } from "../../shared/pricing";
import { parseOrThrow } from "../../shared/validate";

/**
 * Status and likelihood may be omitted on create — they fall back to "pending"
 * and the configured default conversion likelihood.
 */
const createStageSchema = stageUpdateSchema.partial({ status: true, conversionLikelihood: true });

/** Every field optional: an update patches only what it is given. */
const updateStageSchema = stageUpdateSchema.partial();

const unique = (ids: number[]) => [...new Set(ids.filter(id => id !== undefined && id !== null))];

export const listStages = (manager: EntityManager): Promise<Stage[]> =>
    manager.find(Stage, { order: { order: "ASC" } });

export const findStageOrFail = async (manager: EntityManager, id: number): Promise<Stage> => {
    const stage = await manager.findOne(Stage, { where: { id } });
    if (!stage) throw HttpError.notFound(`Stage ${id} not found`);
    return stage;
};

/**
 * Rewrites each stage's cached `expectedValue` from the opportunities that
 * currently point at it. Use after an opportunity is created, moved or deleted —
 * the opportunity's own expected value is already correct, only the total moved.
 */
export const refreshStageTotals = async (manager: EntityManager, stageIds: number[]): Promise<void> => {
    for (const id of unique(stageIds)) {
        const row = await manager
            .createQueryBuilder(Opportunity, "opportunity")
            .select("COALESCE(SUM(opportunity.expectedValue), 0)", "total")
            .where("opportunity.stageId = :id", { id })
            .getRawOne<{ total: number | string | null }>();
        await manager.update(Stage, id, { expectedValue: Number(row?.total ?? 0) });
    }
};

/**
 * Re-derives `Opportunity.expectedValue` for every opportunity in the given stages
 * and then the stages' cached totals. Use when the *inputs to the formula* change:
 * a stage's conversion percentage or status, or the won/lost likelihood settings.
 */
export const recalculateStages = async (
    manager: EntityManager,
    stageIds: number[],
    settings?: PricingSettings,
): Promise<Stage[]> => {
    const ids = unique(stageIds);
    if (ids.length === 0) return [];

    const pricing = settings ?? (await loadPricingSettings(manager));
    const stages = await manager.find(Stage, { where: { id: In(ids) } });

    for (const stage of stages) {
        const opportunities = await manager.find(Opportunity, { where: { stage: { id: stage.id } } });
        let total = 0;
        for (const opportunity of opportunities) {
            opportunity.expectedValue = expectedValueFor(opportunity.value, stage, pricing);
            total += opportunity.expectedValue;
        }
        if (opportunities.length > 0) await manager.save(opportunities);
        stage.expectedValue = total;
    }

    if (stages.length > 0) await manager.save(stages);
    return stages;
};

/** Re-derives the whole pipeline. Used when a global pricing setting changes. */
export const recalculateAllStages = async (
    manager: EntityManager,
    settings?: PricingSettings,
): Promise<Stage[]> => {
    const stages = await manager.find(Stage);
    return recalculateStages(
        manager,
        stages.map(s => s.id),
        settings,
    );
};

export const createStage = async (dataSource: DataSource, input: unknown): Promise<Stage> =>
    dataSource.transaction(async manager => {
        const body = parseOrThrow(createStageSchema, input);
        const settings = await loadPricingSettings(manager);

        const stage = new Stage();
        stage.name = body.name;
        stage.status = body.status ?? "pending";
        stage.conversionLikelihood =
            body.conversionLikelihood ?? settings.defaultStageConversionLikelihood;
        stage.expectedValue = 0;

        if (body.order !== undefined) {
            stage.order = body.order;
        } else {
            const maxOrder = await manager
                .createQueryBuilder(Stage, "stage")
                .select("MAX(stage.order)", "max")
                .getRawOne<{ max: number | null }>();
            stage.order = (maxOrder?.max ?? 0) + 1;
        }

        return manager.save(stage);
    });

/**
 * Updates a stage and re-derives every opportunity sitting in it, so a changed
 * conversion percentage or status can never leave stale expected values behind.
 */
export const updateStage = async (dataSource: DataSource, id: number, input: unknown): Promise<Stage> =>
    dataSource.transaction(async manager => {
        const body = parseOrThrow(updateStageSchema, input);
        const stage = await findStageOrFail(manager, id);

        if (body.name !== undefined) stage.name = body.name;
        if (body.status !== undefined) stage.status = body.status;
        if (body.conversionLikelihood !== undefined) {
            stage.conversionLikelihood = body.conversionLikelihood;
        }
        if (body.order !== undefined) stage.order = body.order;

        await manager.save(stage);
        const [recalculated] = await recalculateStages(manager, [stage.id]);
        return recalculated ?? stage;
    });

export interface DeleteStageOptions {
    /** Move the stage's opportunities here instead of refusing the delete. */
    reassignToStageId?: number;
}

/**
 * Deletes a stage without ever orphaning its opportunities: the delete is refused
 * while opportunities still reference it, unless a target stage is supplied to
 * move them to. Both stages' totals are re-derived in the same transaction.
 */
export const deleteStage = async (
    dataSource: DataSource,
    id: number,
    options: DeleteStageOptions = {},
): Promise<{ success: true; reassigned: number }> =>
    dataSource.transaction(async manager => {
        const stage = await findStageOrFail(manager, id);
        const opportunityCount = await manager.count(Opportunity, { where: { stage: { id: stage.id } } });

        if (opportunityCount === 0) {
            await manager.remove(stage);
            return { success: true as const, reassigned: 0 };
        }

        if (options.reassignToStageId === undefined) {
            throw HttpError.conflict(
                `Stage ${id} still has ${opportunityCount} opportunit${opportunityCount === 1 ? "y" : "ies"}. ` +
                    `Pass reassignToStageId to move them to another stage first.`,
            );
        }
        if (options.reassignToStageId === id) {
            throw HttpError.badRequest("reassignToStageId must be a different stage");
        }

        const target = await findStageOrFail(manager, options.reassignToStageId);
        await manager
            .createQueryBuilder()
            .update(Opportunity)
            .set({ stage: { id: target.id } })
            .where("stageId = :stageId", { stageId: stage.id })
            .execute();
        await manager.remove(stage);
        await recalculateStages(manager, [target.id]);

        return { success: true as const, reassigned: opportunityCount };
    });
