import axios from "axios";
import { useEffect, useState } from "react";
import { CustomField, Lead } from "./types";
import { LeadRow } from "./lead-row";

export const cellClass = "border border-gray-300 p-2";

export const Leads: React.FC<{ refreshTrigger?: number }> = ({ refreshTrigger = 0 }) => {
    const [leads, setLeads] = useState<Lead[]>([]);
    const [customFields, setCustomFields] = useState<CustomField[]>([]);

    useEffect(() => {
        fetchLeads();
        fetchCustomFields();
    }, [refreshTrigger]);

    const fetchLeads = async () => {
        const result = await axios.get("/api/leads");
        setLeads(result.data);
    };

    const fetchCustomFields = async () => {
        const result = await axios.get("/api/custom-fields");
        setCustomFields(result.data.filter((field: CustomField) => (field.entity ?? "lead") === "lead"));
    };

    return (
        <div className="w-full">
            <h2 className="text-xl font-bold mb-4">Leads</h2>
            <table className="table-auto w-full border-collapse border border-gray-300">
                <thead>
                    <tr className="bg-gray-100 text-left">
                        <th className={cellClass}>First Name</th>
                        <th className={cellClass}>Last Name</th>
                        <th className={`${cellClass} text-right`}>Age</th>
                        <th className={cellClass}>Phone Number</th>
                        {customFields.map(field => (
                            <th key={field.id} className={cellClass}>
                                {field.label}
                            </th>
                        ))}
                        <th className={`${cellClass} text-right`}>Actions</th>
                    </tr>
                </thead>
                <tbody>
                    {leads.map(lead => (
                        <LeadRow lead={lead} key={lead.id} customFields={customFields} onUpdate={fetchLeads} />
                    ))}
                </tbody>
            </table>
        </div>
    );
};
