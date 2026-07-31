import axios from "axios";
import { useEffect, useState } from "react";
import { Lead } from "./types";
import { LeadRow } from "./lead-row";

export const Leads: React.FC<{ shouldRefreshOpportunities?: number }> = ({ shouldRefreshOpportunities = 0 }) => {
    const [leads, setLeads] = useState<Lead[]>([]);

    useEffect(() => {
        fetchLeads();
    }, [shouldRefreshOpportunities]);

    const fetchLeads = async () => {
        const result = await axios.get("/api/leads");
        setLeads(result.data);
    };

    return (
        <div className="w-full">
            <h2 className="text-xl font-bold">Leads</h2>
            <table className="table-auto w-full border-collapse border border-gray-300">
                <thead>
                    <tr className="bg-gray-100">
                        <th className="border p-2 text-left">First Name</th>
                        <th className="border p-2 text-left">Last Name</th>
                        <th className="border p-2 text-right">Age</th>
                        <th className="border p-2 text-right">Phone Number</th>
                        <th className="border p-2 text-left">Options</th>
                    </tr>
                </thead>
                <tbody>
                    {leads.map(lead => (
                        <LeadRow lead={lead} key={lead.id} onUpdate={fetchLeads} />
                    ))}
                </tbody>
            </table>
        </div>
    );
};
