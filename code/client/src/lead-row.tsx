import { useState } from "react";
import { CustomField, Lead } from "./types";
import { LeadForm } from "./lead-form";
import { OpportunitiesTable } from "./opportunities-table";
import { cellClass } from "./leads";
import { buttonSecondary } from "./ui";

type LeadRowProps = {
    lead: Lead;
    customFields: CustomField[];
    onUpdate: () => void;
};

export const LeadRow: React.FC<LeadRowProps> = ({ lead, customFields, onUpdate }) => {
    const [isEditing, setIsEditing] = useState(false);
    const [showOpps, setShowOpps] = useState(false);

    // First/Last/Age/Phone + custom field columns + actions.
    const columnCount = 5 + customFields.length;

    if (isEditing) {
        return (
            <tr>
                <td colSpan={columnCount} className={cellClass}>
                    <LeadForm
                        mode="edit"
                        lead={lead}
                        onSaved={() => {
                            setIsEditing(false);
                            onUpdate();
                        }}
                        onCancel={() => setIsEditing(false)}
                    />
                </td>
            </tr>
        );
    }

    return (
        <>
            <tr>
                <td className={cellClass}>{lead.firstName}</td>
                <td className={cellClass}>{lead.lastName}</td>
                <td className={`${cellClass} text-right`}>{lead.age}</td>
                <td className={cellClass}>{lead.phoneNumber}</td>
                {customFields.map(field => (
                    <td key={field.id} className={cellClass}>
                        {lead.customFields?.[field.name] || "—"}
                    </td>
                ))}
                <td className={`${cellClass} text-right whitespace-nowrap`}>
                    <div className="flex gap-2 justify-end">
                        <button onClick={() => setIsEditing(true)} className={buttonSecondary}>
                            Edit
                        </button>
                        <button onClick={() => setShowOpps(!showOpps)} className={buttonSecondary}>
                            {showOpps ? "Hide" : "Show"} Opps
                        </button>
                    </div>
                </td>
            </tr>
            {showOpps && (
                <tr>
                    <td colSpan={columnCount} className="p-4 bg-gray-50 border border-gray-300">
                        <OpportunitiesTable leadId={lead.id} />
                    </td>
                </tr>
            )}
        </>
    );
};
