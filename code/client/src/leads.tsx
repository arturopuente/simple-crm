import { useCustomFields, useLeads } from "./api";
import { LeadRow } from "./lead-row";

export const cellClass = "border border-gray-300 p-2";

export const Leads: React.FC = () => {
    const { data: leads = [], isPending, error } = useLeads();
    const { data: customFields = [] } = useCustomFields("lead");

    if (isPending) return <p>Loading leads...</p>;
    if (error) return <p className="text-red-500">{error.message}</p>;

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
                        <LeadRow lead={lead} key={lead.id} customFields={customFields} />
                    ))}
                </tbody>
            </table>
        </div>
    );
};
