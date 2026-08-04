import { useState } from "react";
import { formatCurrency, formatDate, formatDelta } from "./format";
import { expectedValueOf, opportunityHeat } from "./opportunity-heat";
import { OpportunityForm } from "./opportunity-form";
import type { Opportunity } from "./types";
import { buttonSecondary } from "./ui";

const cellClass = "border border-gray-200 p-2";

/** One headline figure. `tone` tints the card so the eye can group related numbers. */
export const StatCard: React.FC<{ label: string; value: string; tone?: "neutral" | "blue" | "green" }> = ({
    label,
    value,
    tone = "neutral",
}) => {
    const toneClass =
        tone === "blue" ? "bg-blue-50 border-blue-200" : tone === "green" ? "bg-green-50 border-green-200" : "bg-gray-50 border-gray-200";
    return (
        <div className={`p-3 rounded border ${toneClass}`}>
            <p className="text-sm text-gray-600">{label}</p>
            <p className="text-lg font-bold font-mono">{value}</p>
        </div>
    );
};

/**
 * A signed money delta. The sign is carried by the "+"/"-" as well as the colour,
 * so it survives both a greyscale print and a red/green colour deficiency.
 */
export const DeltaCard: React.FC<{ label: string; value: number }> = ({ label, value }) => {
    const toneClass = value > 0 ? "text-green-700" : value < 0 ? "text-red-600" : "text-gray-500";
    return (
        <div className="p-3 rounded border border-gray-200 bg-white">
            <p className="text-sm text-gray-600">{label}</p>
            <p className={`text-lg font-bold font-mono ${toneClass}`}>{formatDelta(value)}</p>
        </div>
    );
};

/**
 * Booked value the stage likelihoods do not back. Deliberately *not* a DeltaCard:
 * expected value is `value x likelihood` with likelihood capped at 1, so comparing
 * it against booked value can only ever come out negative. Showing that in red
 * flagged a mathematical certainty as bad news every month. It reads as a plain
 * amount plus its share of the month, which is the part that actually varies.
 */
export const AtRiskCard: React.FC<{ atRisk: number; totalValue: number }> = ({ atRisk, totalValue }) => {
    const share = totalValue > 0 ? Math.round((atRisk / totalValue) * 100) : 0;
    return (
        <div className="p-3 rounded border border-amber-200 bg-amber-50">
            <p className="text-sm text-gray-600">At risk</p>
            <p className="text-lg font-bold font-mono text-gray-900">{formatCurrency(atRisk)}</p>
            <p className="text-xs text-gray-600">{share}% of booked value</p>
        </div>
    );
};

/** How "hot" an opportunity is, as a badge. */
export const HeatBadge: React.FC<{ opportunity: Opportunity }> = ({ opportunity }) => {
    const { label, className } = opportunityHeat(opportunity);
    return <span className={`inline-block px-2 py-0.5 rounded text-xs font-medium border ${className}`}>{label}</span>;
};

/** The read-only expansion behind the "View" action. */
const OpportunityDetail: React.FC<{ opportunity: Opportunity }> = ({ opportunity }) => {
    const customFields = Object.entries(opportunity.customFields ?? {});
    const details: [string, string][] = [
        ["Lead", `${opportunity.lead.firstName} ${opportunity.lead.lastName}`],
        ["Phone", opportunity.lead.phoneNumber],
        ["Stage", `${opportunity.stage.name} (${opportunity.stage.status})`],
        ["Likelihood", `${(opportunity.stage.conversionLikelihood * 100).toFixed(0)}%`],
        ["Value", formatCurrency(opportunity.value)],
        ["Expected value", formatCurrency(expectedValueOf(opportunity))],
        ["Start date", formatDate(opportunity.startDate)],
        ["Close date", formatDate(opportunity.closeDate)],
        ...customFields.map(([key, value]): [string, string] => [key, value == null ? "—" : String(value)]),
    ];

    return (
        <dl className="grid grid-cols-2 md:grid-cols-4 gap-3 p-3 bg-gray-50 rounded border border-gray-200">
            {details.map(([label, value]) => (
                <div key={label}>
                    <dt className="text-xs uppercase tracking-wide text-gray-500">{label}</dt>
                    <dd className="text-sm">{value}</dd>
                </div>
            ))}
        </dl>
    );
};

/**
 * The opportunity table shared by every report section. Edit swaps the row for the
 * existing `OpportunityForm`; View expands a read-only detail panel. Only one row is
 * open at a time in either mode, which keeps long sections from turning into a wall.
 */
export const OpportunityList: React.FC<{ opportunities: Opportunity[]; emptyMessage: string }> = ({ opportunities, emptyMessage }) => {
    const [editingId, setEditingId] = useState<number | null>(null);
    const [viewingId, setViewingId] = useState<number | null>(null);

    if (opportunities.length === 0) return <p className="text-gray-500">{emptyMessage}</p>;

    return (
        <table className="table-auto w-full border-collapse">
            <thead>
                <tr className="bg-gray-200 text-left">
                    <th className={cellClass}>Name</th>
                    <th className={cellClass}>Lead</th>
                    <th className={cellClass}>Stage</th>
                    <th className={cellClass}>Status</th>
                    <th className={`${cellClass} text-right`}>Value</th>
                    <th className={`${cellClass} text-right`}>Expected</th>
                    <th className={cellClass}>Close Date</th>
                    <th className={`${cellClass} text-right`}>Actions</th>
                </tr>
            </thead>
            <tbody>
                {opportunities.map(opp =>
                    editingId === opp.id ? (
                        <tr key={opp.id}>
                            <td colSpan={8} className={cellClass}>
                                <OpportunityForm
                                    mode="edit"
                                    leadId={opp.lead.id}
                                    opportunity={opp}
                                    onSaved={() => setEditingId(null)}
                                    onCancel={() => setEditingId(null)}
                                />
                            </td>
                        </tr>
                    ) : (
                        <tr key={opp.id} className="bg-white align-top">
                            <td className={cellClass}>
                                {opp.name || "Unnamed"}
                                {viewingId === opp.id && (
                                    <div className="mt-2">
                                        <OpportunityDetail opportunity={opp} />
                                    </div>
                                )}
                            </td>
                            <td className={cellClass}>
                                {opp.lead.firstName} {opp.lead.lastName}
                            </td>
                            <td className={cellClass}>{opp.stage.name}</td>
                            <td className={cellClass}>
                                <HeatBadge opportunity={opp} />
                            </td>
                            <td className={`${cellClass} text-right font-mono`}>{formatCurrency(opp.value)}</td>
                            <td className={`${cellClass} text-right font-mono`}>{formatCurrency(expectedValueOf(opp))}</td>
                            <td className={cellClass}>{formatDate(opp.closeDate)}</td>
                            <td className={`${cellClass} text-right whitespace-nowrap`}>
                                <div className="flex gap-2 justify-end">
                                    <button
                                        onClick={() => {
                                            setViewingId(null);
                                            setEditingId(opp.id);
                                        }}
                                        className={buttonSecondary}
                                    >
                                        Edit
                                    </button>
                                    <button onClick={() => setViewingId(viewingId === opp.id ? null : opp.id)} className={buttonSecondary}>
                                        {viewingId === opp.id ? "Hide" : "View"}
                                    </button>
                                </div>
                            </td>
                        </tr>
                    ),
                )}
            </tbody>
        </table>
    );
};
