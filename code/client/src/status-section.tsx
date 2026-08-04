import { useState } from "react";
import { useStatusReport } from "./api";
import { formatCurrency } from "./format";
import { AtRiskCard, OpportunityList, StatCard } from "./reports-ui";
import type { OpportunityStatusFilter } from "./types";
import { buttonSecondary } from "./ui";

const PAGE_SIZE = 25;
const INITIAL_LIMIT = 10;

/**
 * One of the three out-of-window buckets. The headline figures come from the report's
 * totals, which cover every matching opportunity rather than just the loaded page, so
 * paging through the rows never moves them.
 */
export const StatusSection: React.FC<{
    status: OpportunityStatusFilter;
    title: string;
    description: string;
    groupBy?: string;
}> = ({ status, title, description, groupBy }) => {
    const [limit, setLimit] = useState(INITIAL_LIMIT);
    const { data: report, isPending, isFetching, error } = useStatusReport(status, limit);

    return (
        <section className="space-y-3">
            <div>
                <h3 className="text-lg font-bold">{title}</h3>
                <p className="text-sm text-gray-600">{description}</p>
            </div>

            {error && <p className="text-red-500">{error.message}</p>}

            {isPending ? (
                <p className="text-gray-500">Loading {title.toLowerCase()}...</p>
            ) : (
                report && (
                    <>
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                            <StatCard label="Current value" value={formatCurrency(report.totalValue)} tone="blue" />
                            <StatCard label="Expected value" value={formatCurrency(report.expectedValue)} tone="green" />
                            <AtRiskCard atRisk={report.atRisk} totalValue={report.totalValue} />
                            <StatCard label="Opportunities" value={`${report.total}`} />
                        </div>

                        <OpportunityList
                            opportunities={report.opportunities}
                            emptyMessage={`No ${title.toLowerCase()}`}
                            groupBy={groupBy}
                        />

                        <div className="flex items-center gap-3">
                            {report.hasMore && (
                                // `placeholderData` keeps the current rows on screen while the bigger
                                // page loads, so the section grows rather than blinking empty.
                                <button onClick={() => setLimit(limit + PAGE_SIZE)} disabled={isFetching} className={buttonSecondary}>
                                    View more
                                </button>
                            )}
                            <p className="text-sm text-gray-500">
                                Showing {report.opportunities.length} of {report.total}
                                {isFetching && " · loading..."}
                            </p>
                        </div>
                    </>
                )
            )}
        </section>
    );
};
