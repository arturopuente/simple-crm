import { EntityManager } from "typeorm";
import { Lead } from "../../entity/Lead";
import { Opportunity } from "../../entity/Opportunity";
import { Stage, StageStatus } from "../../entity/Stage";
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
