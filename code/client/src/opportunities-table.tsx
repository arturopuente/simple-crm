import { useState, useEffect } from "react";
import axios from "axios";
import { formatZodError, opportunitySchema } from "@simple-crm/shared";
import { Opportunity } from "./types";
import { OpportunityForm } from "./opportunity-form";
import { formatCurrency, formatDate, isPastCloseDate } from "./format";
import { buttonDanger, buttonPrimary, buttonSecondary } from "./ui";

const cellClass = "border border-gray-200 p-2";

export const OpportunitiesTable: React.FC<{ leadId: number }> = ({ leadId }) => {
    const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
    const [showPast, setShowPast] = useState(false);
    const [addingOpp, setAddingOpp] = useState(false);
    const [editingOppId, setEditingOppId] = useState<number | null>(null);
    const [error, setError] = useState("");

    useEffect(() => {
        fetchOpportunities();
    }, [leadId]);

    const fetchOpportunities = async () => {
        const result = await axios.get("/api/opportunities");
        // Parsing turns the JSON date strings into real Dates.
        const parsed = opportunitySchema.array().safeParse(result.data);
        if (!parsed.success) {
            setError(formatZodError(parsed.error));
            return;
        }
        setError("");
        setOpportunities(parsed.data.filter(opp => opp.lead.id === leadId));
    };

    const deleteOpportunity = async (opp: Opportunity) => {
        if (!window.confirm(`Delete opportunity "${opp.name || "Unnamed"}"? This cannot be undone.`)) return;
        await axios.delete(`/api/opportunities/${opp.id}`);
        fetchOpportunities();
    };

    // Upcoming and undated opportunities are the ones that still need attention, so they show by default.
    const past = opportunities.filter(opp => isPastCloseDate(opp.closeDate));
    const upcoming = opportunities.filter(opp => !isPastCloseDate(opp.closeDate));
    const visible = showPast ? [...upcoming, ...past] : upcoming;

    const renderRow = (opp: Opportunity) => {
        if (editingOppId === opp.id) {
            return (
                <tr key={opp.id}>
                    <td colSpan={7} className={cellClass}>
                        <OpportunityForm
                            mode="edit"
                            leadId={leadId}
                            opportunity={opp}
                            onSaved={() => {
                                setEditingOppId(null);
                                fetchOpportunities();
                            }}
                            onCancel={() => setEditingOppId(null)}
                        />
                    </td>
                </tr>
            );
        }

        return (
            <tr key={opp.id} className={isPastCloseDate(opp.closeDate) ? "bg-gray-100 text-gray-500" : "bg-white"}>
                <td className={cellClass}>{opp.name || "Unnamed"}</td>
                <td className={cellClass}>{opp.stage.name}</td>
                <td className={`${cellClass} text-right font-mono`}>{formatCurrency(opp.value)}</td>
                <td className={`${cellClass} text-right font-mono`}>{formatCurrency(opp.value * opp.stage.conversionLikelihood)}</td>
                <td className={cellClass}>{formatDate(opp.startDate)}</td>
                <td className={cellClass}>{formatDate(opp.closeDate)}</td>
                <td className={`${cellClass} text-right whitespace-nowrap`}>
                    <div className="flex gap-2 justify-end">
                        <button onClick={() => setEditingOppId(opp.id)} className={buttonSecondary}>
                            Edit
                        </button>
                        <button onClick={() => deleteOpportunity(opp)} className={buttonDanger}>
                            Delete
                        </button>
                    </div>
                </td>
            </tr>
        );
    };

    return (
        <div className="space-y-3">
            <div className="flex justify-between items-center">
                <h3 className="font-bold">Opportunities</h3>
                {!addingOpp && (
                    <button onClick={() => setAddingOpp(true)} className={buttonPrimary}>
                        Add Opportunity
                    </button>
                )}
            </div>

            {error && <p className="text-red-500">{error}</p>}

            {addingOpp && (
                <OpportunityForm
                    mode="add"
                    leadId={leadId}
                    onSaved={() => {
                        setAddingOpp(false);
                        fetchOpportunities();
                    }}
                    onCancel={() => setAddingOpp(false)}
                />
            )}

            {opportunities.length === 0 ? (
                <p className="text-gray-500">No opportunities</p>
            ) : (
                <table className="table-auto w-full border-collapse">
                    <thead>
                        <tr className="bg-gray-200 text-left">
                            <th className={cellClass}>Name</th>
                            <th className={cellClass}>Stage</th>
                            <th className={`${cellClass} text-right`}>Value</th>
                            <th className={`${cellClass} text-right`}>Expected</th>
                            <th className={cellClass}>Start Date</th>
                            <th className={cellClass}>Close Date</th>
                            <th className={`${cellClass} text-right`}>Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        {visible.length === 0 ? (
                            <tr>
                                <td colSpan={7} className={`${cellClass} text-gray-500`}>
                                    No upcoming opportunities
                                </td>
                            </tr>
                        ) : (
                            visible.map(renderRow)
                        )}
                    </tbody>
                </table>
            )}

            {past.length > 0 && (
                <button onClick={() => setShowPast(!showPast)} className={buttonSecondary}>
                    {showPast ? "Hide past opportunities" : `View more (${past.length} past)`}
                </button>
            )}
        </div>
    );
};
