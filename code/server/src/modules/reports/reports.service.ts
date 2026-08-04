import { opportunityStatusFilterSchema, type OpportunityStatusFilter } from "@simple-crm/shared";
import { EntityManager, SelectQueryBuilder } from "typeorm";
import { z } from "zod";
import { CustomField } from "../../entity/CustomField";
import { Lead } from "../../entity/Lead";
import { Opportunity } from "../../entity/Opportunity";
import { Stage, StageStatus } from "../../entity/Stage";
import { HttpError } from "../../shared/http-error";
import { parseOrThrow } from "../../shared/validate";
import { listStages } from "../stages/stages.service";

export interface StageBreakdown {
    stage: Stage;
    count: number;
    totalValue: number;
    expectedValue: number;
}

export interface PipelineReport {
    totalValue: number;
    expectedValue: number;
    byStage: StageBreakdown[];
}

export interface StatusBreakdown {
    count: number;
    totalValue: number;
    expectedValue: number;
}

export interface SummaryReport {
    leads: { total: number; withOpportunities: number };
    opportunities: {
        total: number;
        totalValue: number;
        expectedValue: number;
        averageValue: number;
    };
    byStatus: Record<StageStatus, StatusBreakdown>;
    /** Won deals as a share of closed (won + lost) deals; null when nothing has closed. */
    winRate: number | null;
    topOpportunities: {
        id: number;
        name: string;
        value: number;
        expectedValue: number;
        stage: string;
        lead: string;
    }[];
    /**
     * Stages whose cached `expectedValue` disagrees with the sum of their
     * opportunities — should always be empty; a non-empty list means something
     * wrote to the database outside the services.
     */
    driftingStages: { id: number; name: string; cached: number; actual: number }[];
}

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
const round = (value: number) => Math.round(value * 100) / 100;

const emptyBreakdown = (): StatusBreakdown => ({ count: 0, totalValue: 0, expectedValue: 0 });

export const pipelineReport = async (manager: EntityManager): Promise<PipelineReport> => {
    const stages = await listStages(manager);
    const opportunities = await manager.find(Opportunity);

    let totalValue = 0;
    let expectedValue = 0;

    const byStage = stages.map(stage => {
        const stageOpportunities = opportunities.filter(opportunity => opportunity.stage.id === stage.id);
        const stageTotal = sum(stageOpportunities.map(o => o.value));
        const stageExpected = sum(stageOpportunities.map(o => o.expectedValue ?? 0));

        totalValue += stageTotal;
        expectedValue += stageExpected;

        return { stage, count: stageOpportunities.length, totalValue: stageTotal, expectedValue: stageExpected };
    });

    return { totalValue, expectedValue, byStage };
};

export const summaryReport = async (manager: EntityManager): Promise<SummaryReport> => {
    const [stages, opportunities, leadCount] = await Promise.all([
        listStages(manager),
        manager.find(Opportunity),
        manager.count(Lead),
    ]);

    const byStatus: Record<StageStatus, StatusBreakdown> = {
        pending: emptyBreakdown(),
        won: emptyBreakdown(),
        lost: emptyBreakdown(),
    };
    const stageById = new Map(stages.map(stage => [stage.id, stage]));

    for (const opportunity of opportunities) {
        const status = stageById.get(opportunity.stage.id)?.status ?? "pending";
        const bucket = byStatus[status];
        bucket.count += 1;
        bucket.totalValue += opportunity.value;
        bucket.expectedValue += opportunity.expectedValue ?? 0;
    }

    for (const bucket of Object.values(byStatus)) {
        bucket.totalValue = round(bucket.totalValue);
        bucket.expectedValue = round(bucket.expectedValue);
    }

    const totalValue = sum(opportunities.map(o => o.value));
    const expectedValue = sum(opportunities.map(o => o.expectedValue ?? 0));
    const closed = byStatus.won.count + byStatus.lost.count;

    const driftingStages = stages
        .map(stage => {
            const actual = round(
                sum(
                    opportunities
                        .filter(opportunity => opportunity.stage.id === stage.id)
                        .map(o => o.expectedValue ?? 0),
                ),
            );
            return { id: stage.id, name: stage.name, cached: round(stage.expectedValue ?? 0), actual };
        })
        .filter(row => Math.abs(row.cached - row.actual) > 0.01);

    return {
        leads: {
            total: leadCount,
            withOpportunities: new Set(opportunities.map(o => o.lead.id)).size,
        },
        opportunities: {
            total: opportunities.length,
            totalValue: round(totalValue),
            expectedValue: round(expectedValue),
            averageValue: opportunities.length === 0 ? 0 : round(totalValue / opportunities.length),
        },
        byStatus,
        winRate: closed === 0 ? null : round(byStatus.won.count / closed),
        topOpportunities: [...opportunities]
            .sort((a, b) => b.value - a.value)
            .slice(0, 5)
            .map(opportunity => ({
                id: opportunity.id,
                name: opportunity.name,
                value: opportunity.value,
                expectedValue: opportunity.expectedValue ?? 0,
                stage: stageById.get(opportunity.stage.id)?.name ?? "",
                lead: `${opportunity.lead.firstName} ${opportunity.lead.lastName}`,
            })),
        driftingStages,
    };
};

export interface MonthlyGroup {
    key: string;
    totalValue: number;
    expectedValue: number;
    count: number;
}

/** One calendar month of the pipeline, bucketed by `closeDate`. Mirrors `monthlyStatsSchema`. */
export interface MonthlyStats {
    /** Calendar month as `yyyy-MM`. */
    month: string;
    totalValue: number;
    expectedValue: number;
    atRisk: number;
    deltaTotalVsPreviousMonth: number;
    deltaExpectedVsPreviousMonth: number;
    count: number;
    groups?: MonthlyGroup[];
}

export interface MonthlyReport {
    months: MonthlyStats[];
    groupBy?: string | null;
    groupKeys?: string[];
}

/** Mirrors `statusReportSchema`, but carries entity opportunities. */
export interface StatusReport {
    status: OpportunityStatusFilter;
    limit: number;
    total: number;
    totalValue: number;
    expectedValue: number;
    atRisk: number;
    hasMore: boolean;
    opportunities: Opportunity[];
}

const MAX_MONTHS = 36;

/** The bucket an opportunity falls into when its custom field has no usable value. */
export const UNGROUPED_KEY = "Unset";

/**
 * An absent query param and an empty one (`?limit=`) both mean "use the default".
 * The fallback has to be substituted inside the preprocess rather than with a
 * trailing `.default()`: by the time the pipe has turned `""` into `undefined`,
 * an outer default has already decided not to fire, and `z.coerce.number()` then
 * sees `undefined` and fails on NaN.
 */
const optionalParam = <T extends z.ZodType>(schema: T, fallback: unknown) =>
    z.preprocess(value => (value === "" || value === undefined ? fallback : value), schema);

const monthCount = (label: string, fallback: number) =>
    optionalParam(z.coerce.number().int(`${label} must be a whole number`).min(0).max(MAX_MONTHS), fallback);

/**
 * Query params arrive as strings, so every field is coerced. The defaults give the
 * six forward-looking months the dashboard opens on (current month + 5).
 */
export const monthlyReportQuerySchema = z.object({
    monthsBack: monthCount("monthsBack", 0),
    monthsForward: monthCount("monthsForward", 5),
    /** Name of an opportunity custom field to split each month by. */
    groupBy: optionalParam(z.string().trim().min(1).optional(), undefined),
});

export const statusReportQuerySchema = z.object({
    status: opportunityStatusFilterSchema,
    limit: optionalParam(z.coerce.number().int("limit must be a whole number").min(1).max(500), 10),
});

/**
 * Months are addressed as a single integer (`year * 12 + monthIndex`) so a range
 * can be walked with plain arithmetic and never lands on an invalid date. All
 * parts are UTC: `closeDate` is a calendar day hydrated at UTC midnight, so local
 * getters would shift rows into the neighbouring month near a month boundary.
 */
const monthIndexOf = (date: Date): number => date.getUTCFullYear() * 12 + date.getUTCMonth();

const monthKeyOf = (monthIndex: number): string => {
    const year = Math.floor(monthIndex / 12);
    const month = monthIndex - year * 12 + 1;
    return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}`;
};

/** Today as a `yyyy-MM-dd` calendar day in UTC — the same shape the date columns store. */
const utcToday = (now: Date = new Date()): string => now.toISOString().slice(0, 10);

/**
 * Reads an opportunity's value for a custom field as a group key. Custom field
 * values are free-form JSON, so anything missing, blank or non-scalar collapses
 * into one explicit bucket rather than inventing a series per stray value.
 */
const groupKeyOf = (opportunity: Opportunity, field: string): string => {
    const raw = opportunity.customFields?.[field];
    if (raw === undefined || raw === null) return UNGROUPED_KEY;
    if (typeof raw === "object") return UNGROUPED_KEY;
    const key = String(raw).trim();
    return key === "" ? UNGROUPED_KEY : key;
};

/**
 * Confirms the requested field is really a custom field defined for opportunities,
 * so a typo comes back as a 400 rather than silently grouping everything as unset.
 */
const assertGroupableField = async (manager: EntityManager, field: string): Promise<void> => {
    const defined = await manager.find(CustomField, { where: { entity: "opportunity" } });
    if (!defined.some(custom => custom.name === field)) {
        const names = defined.map(custom => custom.name).join(", ") || "none defined";
        throw HttpError.badRequest(`groupBy must be an opportunity custom field (${names})`);
    }
};

export const monthlyReport = async (manager: EntityManager, query: unknown = {}): Promise<MonthlyReport> => {
    const { monthsBack, monthsForward, groupBy } = parseOrThrow(monthlyReportQuerySchema, query);
    if (groupBy) await assertGroupableField(manager, groupBy);

    const current = monthIndexOf(new Date());
    const first = current - monthsBack;
    const last = current + monthsForward;

    const opportunities = await manager.find(Opportunity);

    interface Bucket {
        totalValue: number;
        expectedValue: number;
        count: number;
        groups: Map<string, MonthlyGroup>;
    }
    const emptyBucket = (): Bucket => ({ totalValue: 0, expectedValue: 0, count: 0, groups: new Map() });

    const buckets = new Map<number, Bucket>();
    const groupKeys = new Set<string>();

    for (const opportunity of opportunities) {
        if (!opportunity.closeDate) continue;
        const index = monthIndexOf(opportunity.closeDate);
        if (index < first || index > last) continue;

        const bucket = buckets.get(index) ?? emptyBucket();
        bucket.totalValue += opportunity.value;
        bucket.expectedValue += opportunity.expectedValue ?? 0;
        bucket.count += 1;

        if (groupBy) {
            const key = groupKeyOf(opportunity, groupBy);
            groupKeys.add(key);
            const group = bucket.groups.get(key) ?? { key, totalValue: 0, expectedValue: 0, count: 0 };
            group.totalValue += opportunity.value;
            group.expectedValue += opportunity.expectedValue ?? 0;
            group.count += 1;
            bucket.groups.set(key, group);
        }

        buckets.set(index, bucket);
    }

    const months: MonthlyStats[] = [];
    for (let index = first; index <= last; index += 1) {
        const bucket = buckets.get(index) ?? emptyBucket();
        const totalValue = round(bucket.totalValue);
        const expectedValue = round(bucket.expectedValue);
        const previous = months[months.length - 1];

        const stats: MonthlyStats = {
            month: monthKeyOf(index),
            totalValue,
            expectedValue,
            atRisk: round(Math.max(totalValue - expectedValue, 0)),
            deltaTotalVsPreviousMonth: previous ? round(totalValue - previous.totalValue) : 0,
            deltaExpectedVsPreviousMonth: previous ? round(expectedValue - previous.expectedValue) : 0,
            count: bucket.count,
        };

        if (groupBy) {
            stats.groups = [...bucket.groups.values()]
                .map(group => ({
                    ...group,
                    totalValue: round(group.totalValue),
                    expectedValue: round(group.expectedValue),
                }))
                .sort((a, b) => b.totalValue - a.totalValue || a.key.localeCompare(b.key));
        }

        months.push(stats);
    }

    if (!groupBy) return { months };

    // `Unset` sorts last so it never leads the legend.
    const orderedKeys = [...groupKeys].sort((a, b) =>
        a === UNGROUPED_KEY ? 1 : b === UNGROUPED_KEY ? -1 : a.localeCompare(b),
    );

    return { months, groupBy, groupKeys: orderedKeys };
};

/**
 * The three buckets are mutually exclusive by construction: `closed` is decided
 * purely by stage status, and `undated` / `past` only ever match pending stages,
 * splitting on whether `closeDate` is missing or already behind us. Totals cover
 * every match while `opportunities` is capped at `limit`, so the headline figures
 * stay put as the caller pages.
 */
export const statusReport = async (manager: EntityManager, query: unknown): Promise<StatusReport> => {
    const { status, limit } = parseOrThrow(statusReportQuerySchema, query);

    /** The bucket's WHERE clause, shared by the aggregate and the page query. */
    const applyFilter = <T extends SelectQueryBuilder<Opportunity>>(builder: T): T => {
        if (status === "undated") {
            builder
                .where("opportunity.closeDate IS NULL")
                .andWhere("stage.status = :pending", { pending: "pending" });
        } else if (status === "past") {
            builder
                .where("opportunity.closeDate IS NOT NULL")
                .andWhere("opportunity.closeDate < :today", { today: utcToday() })
                .andWhere("stage.status = :pending", { pending: "pending" });
        } else {
            builder.where("stage.status IN (:...closedStatuses)", { closedStatuses: ["won", "lost"] });
        }
        return builder;
    };

    /**
     * Ordering runs in SQL. `closeDate` is a `yyyy-MM-dd` string column, so plain
     * DESC sorts chronologically, and SQLite ranks NULL below every value — which
     * under DESC lands the undated rows last, as required. Only the `closed` bucket
     * can hold a null `closeDate`; `past` filters them out and `undated` is all
     * nulls, so it sorts by value instead. `id` breaks ties so paging is stable.
     */
    const applyOrder = (builder: SelectQueryBuilder<Opportunity>): SelectQueryBuilder<Opportunity> =>
        status === "undated"
            ? builder.orderBy("opportunity.value", "DESC").addOrderBy("opportunity.id", "ASC")
            : builder.orderBy("opportunity.closeDate", "DESC").addOrderBy("opportunity.id", "ASC");

    // Totals come from an aggregate over every match, so the headline figures stay
    // put as the caller pages — without pulling the whole bucket into memory.
    const totals = await applyFilter(
        manager
            .createQueryBuilder(Opportunity, "opportunity")
            .innerJoin("opportunity.stage", "stage")
            .select("COUNT(*)", "total")
            .addSelect("COALESCE(SUM(opportunity.value), 0)", "totalValue")
            .addSelect("COALESCE(SUM(opportunity.expectedValue), 0)", "expectedValue"),
    ).getRawOne<{ total: number | string; totalValue: number | string; expectedValue: number | string }>();

    // Eager relations are not applied to query builders, so lead and stage are
    // joined explicitly — the response has to satisfy `opportunitySchema`.
    const opportunities = await applyOrder(
        applyFilter(
            manager
                .createQueryBuilder(Opportunity, "opportunity")
                .innerJoinAndSelect("opportunity.stage", "stage")
                .innerJoinAndSelect("opportunity.lead", "lead"),
        ),
    )
        // `limit`, not `take`: both joins are many-to-one so one opportunity is one
        // row, and `take`'s distinct-id subquery cannot carry the `IS NULL` ordering.
        .limit(limit)
        .getMany();

    const total = Number(totals?.total ?? 0);
    const totalValue = round(Number(totals?.totalValue ?? 0));
    const expectedValue = round(Number(totals?.expectedValue ?? 0));

    return {
        status,
        limit,
        total,
        totalValue,
        expectedValue,
        atRisk: round(Math.max(totalValue - expectedValue, 0)),
        hasMore: total > limit,
        opportunities,
    };
};
