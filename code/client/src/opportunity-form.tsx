import { useState, useEffect } from "react";
import { Opportunity, Stage, CustomField } from "./types";
import { format as formatDate } from "date-fns";
import axios from "axios";

export const OpportunityForm: React.FC<{ opportunity: Opportunity }> = ({ opportunity }) => {
    const [name, setName] = useState(opportunity.name);
    const [value, setValue] = useState(opportunity.value);
    const [stages, setStages] = useState<Stage[]>([]);
    const [stageId, setStageId] = useState(opportunity.stage.id);
    const [closeDate, setCloseDate] = useState(opportunity.closeDate ? formatDate(opportunity.closeDate, "yyyy-MM-dd") : "")
    const [customFields, setCustomFields] = useState<CustomField[]>([]);
    const [customFieldValues, setCustomFieldValues] = useState<Record<string, string | number>>(opportunity.customFields || {});
    const [error, setError] = useState("");
    const [success, setSuccess] = useState(false);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        fetchCustomFields();
        fetchStages()
    }, []);

    const fetchCustomFields = async () => {
        const result = await axios.get("/api/custom-fields");
        setCustomFields(result.data.filter(f => f.entity === "opportunity"));
    };

    const fetchStages = async () => {
        const result = await axios.get("/api/stages")
        setStages(result.data)
    }

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setError("");
        try {
            await axios.put(`/api/opportunities/${opportunity.id}`, {
                name,
                value,
                stageId,
                closeDate,
                customFields: customFieldValues,
            });
            setSuccess(true);
            setTimeout(() => setSuccess(false), 3000);
        } catch (error) {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            setError((error as any).response.data.error);
        }
        setLoading(false);
    };

    return (
        <form key={opportunity.id} onSubmit={handleSubmit} className="space-y-4 p-4 rounded bg-gray-100 w-96">
            <h2 className="text-xl font-bold">Edit Opportunity</h2>
            {error && <p className="text-red-500">{error}</p>}
            {success && <p className="text-green-500">Opportunity edited successfully</p>}
            <label>
                Name
                <input
                    type="text"
                    placeholder="Name"
                    value={name}
                    onChange={e => setName(e.target.value)}
                    className="block w-full p-2 border border-gray-300 rounded"
                />
            </label>
            <label>
                Stage
                <select name="stageId" onChange={(e) => setStageId(parseInt(e.target.value))} className="block w-full p-2 border border-gray-300 rounded">
                    {stages.map(s => (
                        <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                </select>
            </label>
            <label>
                Value
                <input
                    type="number"
                    placeholder="Value"
                    value={value}
                    onChange={e => setValue(parseInt(e.target.value))}
                    className="block w-full p-2 border border-gray-300 rounded"
                />
            </label>
            <label>
                Close Date
                <input
                    type="date"
                    placeholder="Close Date"
                    value={closeDate}
                    onChange={e => setCloseDate(formatDate(new Date(e.target.value), "yyyy-MM-dd"))}
                    className="block w-full p-2 border border-gray-300 rounded"
                />
            </label>
            {customFields.map(field => (
                <label key={field.id}>
                    {field.label}
                    <input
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
                </label>
            ))}
            <button type="submit" disabled={loading} className="block mt-4 w-full p-2 bg-blue-500 text-white rounded">
                Save opportunity
            </button>
        </form>
    );
};
