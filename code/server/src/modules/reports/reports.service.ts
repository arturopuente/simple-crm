import { opportunityStatusFilterSchema, type OpportunityStatusFilter } from "@simple-crm/shared";
import { EntityManager } from "typeorm";
import { z } from "zod";
import { Lead } from "../../entity/Lead";
import { Opportunity } from "../../entity/Opportunity";
import { Stage, StageStatus } from "../../entity/Stage";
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

/** One calendar month of the pipeline, bucketed by `closeDate`. Mirrors `monthlyStatsSchema`. */
export interface MonthlyStats {
    /** Calendar month as `yyyy-MM`. */
    month: string;
    totalValue: number;
    expectedValue: number;
    deltaExpectedVsTotal: number;
    deltaTotalVsPreviousMonth: number;
    deltaExpectedVsPreviousMonth: number;
    count: number;
}

export interface MonthlyReport {
    months: MonthlyStats[];
}

/** Mirrors `statusReportSchema`, but carries entity opportunities. */
export interface StatusReport {
    status: OpportunityStatusFilter;
    limit: number;
    total: number;
    totalValue: number;
    expectedValue: number;
    deltaExpectedVsTotal: number;
    hasMore: boolean;
    opportunities: Opportunity[];
}

const MAX_MONTHS = 36;

/**
 * Query params arrive as strings, so every field is coerced. The defaults give the
 * six forward-looking months the dashboard opens on (current month + 5).
 */
export const monthlyReportQuerySchema = z.object({
    monthsBack: z.coerce.number().int("monthsBack must be a whole number").min(0).max(MAX_MONTHS).default(0),
    monthsForward: z.coerce
        .number()
        .int("monthsForward must be a whole number")
        .min(0)
        .max(MAX_MONTHS)
        .default(5),
});

export const statusReportQuerySchema = z.object({
    status: opportunityStatusFilterSchema,
    limit: z.coerce.number().int("limit must be a whole number").min(1).max(500).default(10),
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

export const monthlyReport = async (manager: EntityManager, query: unknown = {}): Promise<MonthlyReport> => {
    const { monthsBack, monthsForward } = parseOrThrow(monthlyReportQuerySchema, query);

    const current = monthIndexOf(new Date());
    const first = current - monthsBack;
    const last = current + monthsForward;

    const opportunities = await manager.find(Opportunity);

    const buckets = new Map<number, { totalValue: number; expectedValue: number; count: number }>();
    for (const opportunity of opportunities) {
        if (!opportunity.closeDate) continue;
        const index = monthIndexOf(opportunity.closeDate);
        if (index < first || index > last) continue;

        const bucket = buckets.get(index) ?? { totalValue: 0, expectedValue: 0, count: 0 };
        bucket.totalValue += opportunity.value;
        bucket.expectedValue += opportunity.expectedValue ?? 0;
        bucket.count += 1;
        buckets.set(index, bucket);
    }

    const months: MonthlyStats[] = [];
    for (let index = first; index <= last; index += 1) {
        const bucket = buckets.get(index) ?? { totalValue: 0, expectedValue: 0, count: 0 };
        const totalValue = round(bucket.totalValue);
        const expectedValue = round(bucket.expectedValue);
        const previous = months[months.length - 1];

        months.push({
            month: monthKeyOf(index),
            totalValue,
            expectedValue,
            deltaExpectedVsTotal: round(expectedValue - totalValue),
            deltaTotalVsPreviousMonth: previous ? round(totalValue - previous.totalValue) : 0,
            deltaExpectedVsPreviousMonth: previous ? round(expectedValue - previous.expectedValue) : 0,
            count: bucket.count,
        });
    }

    return { months };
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

    // Eager relations are not applied to query builders, so lead and stage are
    // joined explicitly — the response has to satisfy `opportunitySchema`.
    const builder = manager
        .createQueryBuilder(Opportunity, "opportunity")
        .innerJoinAndSelect("opportunity.stage", "stage")
        .innerJoinAndSelect("opportunity.lead", "lead");

    if (status === "undated") {
        builder.where("opportunity.closeDate IS NULL").andWhere("stage.status = :pending", {
            pending: "pending",
        });
    } else if (status === "past") {
        builder
            .where("opportunity.closeDate IS NOT NULL")
            .andWhere("opportunity.closeDate < :today", { today: utcToday() })
            .andWhere("stage.status = :pending", { pending: "pending" });
    } else {
        builder.where("stage.status IN (:...closedStatuses)", { closedStatuses: ["won", "lost"] });
    }

    const matches = await builder.getMany();

    // Sorted in memory so "nulls last" behaves identically on every driver.
    const time = (date: Date | null) => (date ? date.getTime() : null);
    const sorted = [...matches].sort((a, b) => {
        if (status === "undated") return b.value - a.value || a.id - b.id;
        const left = time(a.closeDate);
        const right = time(b.closeDate);
        if (left === null && right === null) return a.id - b.id;
        if (left === null) return 1;
        if (right === null) return -1;
        return right - left || a.id - b.id;
    });

    const totalValue = round(sum(matches.map(o => o.value)));
    const expectedValue = round(sum(matches.map(o => o.expectedValue ?? 0)));

    return {
        status,
        limit,
        total: matches.length,
        totalValue,
        expectedValue,
        deltaExpectedVsTotal: round(expectedValue - totalValue),
        hasMore: matches.length > limit,
        opportunities: sorted.slice(0, limit),
    };
};
