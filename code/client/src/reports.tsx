import { useMemo, useState } from "react";
import { useCustomFields, useMonthlyReport, useOpportunities } from "./api";
import { toMonthKey } from "./format";
import { MonthlySection } from "./monthly-section";
import { ActualVsExpectedChart, PipelineGroupTotals, PipelineGrowthChart } from "./reports-charts";
import { StatusSection } from "./status-section";
import type { Opportunity } from "./types";


/** Three back plus eight ahead plus the current month is exactly twelve bars. */
const GROWTH_WINDOW = { back: 3, forward: 8 };
/** The retrospective chart looks only backwards. The range includes the current
 * month, so eleven back gives twelve bars. */
const HISTORY_WINDOW = { back: 11, forward: 0 };
/**
 * The detailed sections cover this month and the next five. One extra month is
 * fetched behind them and then dropped: the server computes "vs previous month"
 * against the preceding entry *in the range*, so without a month to its left the
 * current month would always report a delta of zero — reading as "flat" when it
 * really means "not compared".
 */
const SECTION_WINDOW = { back: 1, forward: 5 };

/**
 * Groups opportunities by the `yyyy-MM` of their close date, matching how the server
 * buckets the monthly report — UTC calendar months, undated opportunities dropped
 * (they have their own section) — with each month's rows sorted by close date.
 */
const groupByMonth = (opportunities: Opportunity[]) => {
    const byMonth = new Map<string, Opportunity[]>();
    for (const opp of opportunities) {
        const month = toMonthKey(opp.closeDate);
        if (!month) continue;
        const bucket = byMonth.get(month);
        if (bucket) bucket.push(opp);
        else byMonth.set(month, [opp]);
    }
    for (const bucket of byMonth.values()) {
        bucket.sort((a, b) => (a.closeDate?.getTime() ?? 0) - (b.closeDate?.getTime() ?? 0));
    }
    return byMonth;
};

const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
    <div className="space-y-4">
        <h2 className="text-xl font-bold">{title}</h2>
        {children}
    </div>
);

export const Reports: React.FC = () => {
    // Empty string means "no split"; the hook omits the param entirely.
    const [groupBy, setGroupBy] = useState("");
    const { data: groupableFields = [] } = useCustomFields("opportunity");

    const growth = useMonthlyReport(GROWTH_WINDOW.back, GROWTH_WINDOW.forward, groupBy || undefined);
    const history = useMonthlyReport(HISTORY_WINDOW.back, HISTORY_WINDOW.forward);
    const upcoming = useMonthlyReport(SECTION_WINDOW.back, SECTION_WINDOW.forward);
    const { data: opportunities, isPending: opportunitiesPending, error: opportunitiesError } = useOpportunities();

    const byMonth = useMemo(() => groupByMonth(opportunities ?? []), [opportunities]);

    return (
        <div className="space-y-10">
            <h2 className="text-2xl font-bold">Reports</h2>

            {groupableFields.length > 0 && (
                <div className="flex items-center gap-2">
                    <label htmlFor="groupBy" className="text-sm font-medium whitespace-nowrap">
                        Split by
                    </label>
                    <select
                        id="groupBy"
                        value={groupBy}
                        onChange={event => setGroupBy(event.target.value)}
                        // Not `inputClass`: its `w-full` would stretch the control across the page.
                        className="p-2 border border-gray-300 rounded bg-white"
                    >
                        <option value="">No split</option>
                        {groupableFields.map(field => (
                            <option key={field.id} value={field.name}>
                                {field.label}
                            </option>
                        ))}
                    </select>
                </div>
            )}

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                {growth.error ? (
                    <p className="text-red-500">{growth.error.message}</p>
                ) : growth.isPending ? (
                    <p className="text-gray-500">Loading pipeline growth...</p>
                ) : (
                    <div className="space-y-3">
                        <PipelineGrowthChart
                            months={growth.data.months}
                            groupKeys={growth.data.groupKeys}
                            groupLabel={groupableFields.find(field => field.name === growth.data.groupBy)?.label ?? growth.data.groupBy ?? undefined}
                        />
                        {growth.data.groupKeys?.length ? (
                            <PipelineGroupTotals months={growth.data.months} groupKeys={growth.data.groupKeys} />
                        ) : null}
                    </div>
                )}

                {history.error ? (
                    <p className="text-red-500">{history.error.message}</p>
                ) : history.isPending ? (
                    <p className="text-gray-500">Loading actual vs expected...</p>
                ) : (
                    <ActualVsExpectedChart months={history.data.months} />
                )}
            </div>

            <Section title="The next six months">
                {upcoming.error && <p className="text-red-500">{upcoming.error.message}</p>}
                {opportunitiesError && <p className="text-red-500">{opportunitiesError.message}</p>}
                {upcoming.isPending || opportunitiesPending ? (
                    <p className="text-gray-500">Loading monthly breakdown...</p>
                ) : (
                    // Drop the extra leading month; it exists only to give the
                    // current month a real previous-month comparison.
                    upcoming.data?.months
                        .slice(1)
                        .map(stats => (
                            <MonthlySection
                                key={stats.month}
                                stats={stats}
                                opportunities={byMonth.get(stats.month) ?? []}
                                groupBy={groupBy || undefined}
                            />
                        ))
                )}
            </Section>

            <Section title="Everything else">
                <StatusSection
                    status="undated"
                    title="Undated opportunities"
                    description="Still open, with no close date set."
                    groupBy={groupBy || undefined}
                />
                <StatusSection
                    status="past"
                    title="Past opportunities"
                    description="Still open, but their close date has already gone by."
                    groupBy={groupBy || undefined}
                />
                <StatusSection
                    status="closed"
                    title="Closed opportunities"
                    description="Won or lost, decided by their stage."
                    groupBy={groupBy || undefined}
                />
            </Section>
        </div>
    );
};
