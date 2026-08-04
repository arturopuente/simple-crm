import { formatCurrency, formatMonth } from "./format";
import { AtRiskCard, DeltaCard, OpportunityList, StatCard } from "./reports-ui";
import type { MonthlyStats, Opportunity } from "./types";

/**
 * One calendar month: the server's stats for it, plus the opportunities closing in
 * it. The rows are filtered out of the full opportunity list by the caller rather
 * than fetched per month, so opening six months costs one request, not six.
 */
export const MonthlySection: React.FC<{ stats: MonthlyStats; opportunities: Opportunity[]; groupBy?: string }> = ({
    stats,
    opportunities,
    groupBy,
}) => (
    <section className="space-y-3">
        <div className="flex items-baseline justify-between">
            <h3 className="text-lg font-bold">{formatMonth(stats.month)}</h3>
            <p className="text-sm text-gray-600">
                {stats.count} {stats.count === 1 ? "opportunity" : "opportunities"}
            </p>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            <StatCard label="Current value" value={formatCurrency(stats.totalValue)} tone="blue" />
            <StatCard label="Expected value" value={formatCurrency(stats.expectedValue)} tone="green" />
            <AtRiskCard atRisk={stats.atRisk} totalValue={stats.totalValue} />
            <DeltaCard label="Value vs prev. month" value={stats.deltaTotalVsPreviousMonth} />
            <DeltaCard label="Expected vs prev. month" value={stats.deltaExpectedVsPreviousMonth} />
        </div>

        <OpportunityList opportunities={opportunities} emptyMessage="No opportunities closing this month" groupBy={groupBy} />
    </section>
);
