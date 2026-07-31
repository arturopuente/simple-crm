import { useState, useEffect } from "react";
import { Lead, CustomField, Opportunity } from "./types";
import { OpportunityForm } from "./opportunity-form.tsx";
import axios from "axios";

export const LeadRow: React.FC<{ lead: Lead; onUpdate: () => void }> = ({ lead, onUpdate }) => {
    const [isEditing, setIsEditing] = useState(false);
    const [showOpps, setShowOpps] = useState(false);
    const [firstName, setFirstName] = useState(lead.firstName);
    const [lastName, setLastName] = useState(lead.lastName);
    const [age, setAge] = useState(`${lead.age}`);
    const [phoneNumber, setPhoneNumber] = useState(lead.phoneNumber);
    const [customFields, setCustomFields] = useState<CustomField[]>([]);
    const [customFieldValues, setCustomFieldValues] = useState<Record<string, string>>(lead.customFields || {});
    const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState(false);
    const [loading, setLoading] = useState(false);
    const [isUpdatingOpps, setIsUpdatingOpps] = useState(false);

    useEffect(() => {
        if (isEditing) {
            fetchCustomFields();
        }
    }, [isEditing]);

    useEffect(() => {
        if (showOpps || isUpdatingOpps) {
            fetchOpportunities();
        }
    }, [showOpps, isUpdatingOpps]);

    const fetchCustomFields = async () => {
        const result = await axios.get("/api/custom-fields");
        setCustomFields(result.data);
    };

    const fetchOpportunities = async () => {
        const result = await axios.get("/api/opportunities");
        setOpportunities(result.data.filter((opp: Opportunity) => opp.lead.id === lead.id));
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setError("");
        try {
            await axios.put(`/api/leads/${lead.id}`, {
                firstName,
                lastName,
                age,
                phoneNumber,
                customFields: customFieldValues,
            });
            setSuccess(true);
            setIsEditing(false);
            onUpdate();
        } catch (error) {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            setError((error as any).response.data);
        }
        setLoading(false);
    };

    if (isEditing) {
        return (
            <tr>
                <td colSpan={6}>
                    <form onSubmit={handleSubmit} className="space-y-4 p-4 rounded bg-gray-100 w-96">
                        <h2 className="text-xl font-bold">Edit</h2>
                        {error && <p className="text-red-500">{error}</p>}
                        {success && <p className="text-green-500">Lead updated successfully</p>}
                        <input
                            type="text"
                            placeholder="First Name"
                            value={firstName}
                            onChange={e => setFirstName(e.target.value)}
                            className="block w-full p-2 border border-gray-300 rounded"
                        />
                        <input
                            type="text"
                            placeholder="Last Name"
                            value={lastName}
                            onChange={e => setLastName(e.target.value)}
                            className="block w-full p-2 border border-gray-300 rounded"
                        />
                        <input
                            type="text"
                            placeholder="Age"
                            value={age}
                            onChange={e => setAge(e.target.value)}
                            className="block w-full p-2 border border-gray-300 rounded"
                        />
                        <input
                            type="text"
                            placeholder="Phone Number"
                            value={phoneNumber}
                            onChange={e => setPhoneNumber(e.target.value)}
                            className="block w-full p-2 border border-gray-300 rounded"
                        />
                        {customFields.map(field => (
                            <input
                                key={field.id}
                                type="text"
                                placeholder={field.label}
                                value={customFieldValues[field.name] || ""}
                                onChange={e =>
                                    setCustomFieldValues({
                                        ...customFieldValues,
                                        [field.name]: e.target.value,
                                    })
                                }
                                className="block w-full p-2 border border-gray-300 rounded"
                            />
                        ))}
                        <button type="submit" disabled={loading} className="block w-full p-2 bg-blue-500 text-white rounded">
                            Update Lead
                        </button>
                    </form>
                </td>
            </tr>
        );
    }

    return (
        <>
            <tr key={lead.id} className="odd:bg-white even:bg-gray-50">
                <td className="border p-2">{firstName}</td>
                <td className="border p-2">{lastName}</td>
                <td className="border p-2 text-right">{age}</td>
                <td className="border p-2 text-right">{phoneNumber}</td>
                <td className="border p-2">
                    <button onClick={() => setShowOpps(!showOpps)} className="mx-2 bg-green-500 text-white rounded-md py-1 px-2 cursor-pointer">{showOpps ? "Hide" : "Show"} Opps</button>
                    <button onClick={() => setIsEditing(true)} className="mx-2 bg-blue-500 text-white rounded-md py-1 px-2 cursor-pointer">
                        Edit
                    </button>
                </td>
            </tr>
            {showOpps && (
                <tr>
                    <td colSpan={5} className="p-4 bg-gray-50">
                        <div className="space-y-4">
                            <h3 className="font-bold">Opportunities</h3>
                            {opportunities.length === 0 ? (
                                <p className="text-gray-500">No opportunities</p>
                            ) : (
                                <div className="space-y-2">
                                    {opportunities.map(opp => (
                                        <OpportunityRow
                                            opportunity={opp}
                                            setIsUpdatingOpps={setIsUpdatingOpps}
                                        />
                                    ))}
                                </div>
                            )}
                        </div>
                    </td>
                </tr>
            )}
        </>
    );
};

const OpportunityRow: React.FC<{ opportunity: Opportunity; setIsUpdatingOpps: (x: boolean) => void }> = ({ opportunity, setIsUpdatingOpps }) => {
    const [showForm, setShowForm] = useState(false);

    const deleteOpportunity = async (oppId: number) => {
        const confirmation = window.confirm(
            "Are you sure you want to delete this opportunity?",
        );
        if (confirmation) {
            await axios.delete(`/api/opportunities/${oppId}`);
            setIsUpdatingOpps(true);
        }
    };

    const formatCurrency = (value: number) =>
        new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(
            value,
        );

    return (
        <>
            <div
                key={opportunity.id}
                className="flex justify-between items-center p-2 bg-white border rounded">
                <div>
                    <span className="font-medium">{opportunity.name || "Unnamed"}</span>
                    <span className="text-sm text-gray-600 ml-2">
                        {opportunity.stage.name}
                    </span>
                    <span className="text-sm text-gray-600 ml-2">
                        {formatCurrency(opportunity.value)}
                    </span>
                    <span className="text-sm text-gray-500 ml-2">
                        Expected:{" "}
                        {formatCurrency(
                            opportunity.value * opportunity.stage.conversionLikelihood,
                        )}
                    </span>
                </div>
                <div className="space-x-4">
                    <button
                        onClick={() => setShowForm(x => !x)}
                        className="bg-blue-500 text-white px-3 py-1 rounded hover:bg-blue-600 text-sm">
                        {showForm ? "Close form" : "Edit"}
                    </button>
                    <button
                        onClick={() => deleteOpportunity(opportunity.id)}
                        className="bg-red-500 text-white px-3 py-1 rounded hover:bg-red-600 text-sm">
                        Delete
                    </button>
                </div>
            </div>
            {showForm && <OpportunityForm opportunity={opportunity} />}
        </>
    );
};
