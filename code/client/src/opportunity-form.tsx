import { useState, useEffect } from "react";
import axios from "axios";
import { formatZodError, opportunityInputSchema, opportunityUpdateSchema } from "@simple-crm/shared";
import { CustomField, Opportunity, Stage } from "./types";
import { toDateInputValue } from "./format";
import { buttonPrimary, buttonSecondary, inputClass } from "./ui";

type OpportunityFormProps = {
    /** "add" POSTs a new opportunity for `leadId`, "edit" PUTs the opportunity passed in. */
    mode: "add" | "edit";
    leadId: number;
    opportunity?: Opportunity;
    onSaved: () => void;
    onCancel: () => void;
};

/** Custom field values are edited as strings; the schema coerces them on the way out. */
const toEditableValues = (customFields?: Record<string, unknown> | null): Record<string, string> =>
    Object.fromEntries(Object.entries(customFields ?? {}).map(([key, value]) => [key, value == null ? "" : String(value)]));

export const OpportunityForm: React.FC<OpportunityFormProps> = ({ mode, leadId, opportunity, onSaved, onCancel }) => {
    const [name, setName] = useState(opportunity?.name ?? "");
    const [value, setValue] = useState(opportunity ? `${opportunity.value}` : "");
    const [stageId, setStageId] = useState(opportunity ? `${opportunity.stage.id}` : "");
    const [startDate, setStartDate] = useState(toDateInputValue(opportunity?.startDate));
    const [closeDate, setCloseDate] = useState(toDateInputValue(opportunity?.closeDate));
    const [stages, setStages] = useState<Stage[]>([]);
    const [customFields, setCustomFields] = useState<CustomField[]>([]);
    const [customFieldValues, setCustomFieldValues] = useState<Record<string, string>>(() => toEditableValues(opportunity?.customFields));
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        fetchStages();
        fetchCustomFields();
    }, []);

    const fetchStages = async () => {
        const result = await axios.get("/api/stages");
        setStages(result.data);
        setStageId(current => current || (result.data[0] ? `${result.data[0].id}` : ""));
    };

    const fetchCustomFields = async () => {
        const result = await axios.get("/api/custom-fields");
        setCustomFields(result.data.filter((field: CustomField) => field.entity === "opportunity"));
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError("");

        // The shared schema coerces the string inputs and enforces close >= start.
        const schema = mode === "edit" ? opportunityUpdateSchema : opportunityInputSchema;
        const parsed = schema.safeParse({
            leadId,
            stageId,
            value,
            // The schema rejects an empty string, but an unnamed opportunity is allowed.
            name: name.trim() || null,
            startDate,
            closeDate,
            customFields: customFieldValues,
        });
        if (!parsed.success) {
            setError(formatZodError(parsed.error));
            return;
        }

        setLoading(true);
        try {
            if (mode === "edit" && opportunity) {
                await axios.put(`/api/opportunities/${opportunity.id}`, parsed.data);
            } else {
                await axios.post("/api/opportunities", parsed.data);
            }
            onSaved();
        } catch (error) {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            setError((error as any).response?.data?.error ?? "Something went wrong");
        }
        setLoading(false);
    };

    return (
        <form onSubmit={handleSubmit} className="space-y-3 p-4 rounded bg-white border border-gray-300">
            <h4 className="font-bold">{mode === "edit" ? "Edit Opportunity" : "Add Opportunity"}</h4>
            {error && <p className="text-red-500">{error}</p>}
            <div className="grid grid-cols-2 gap-3">
                <label className="block">
                    <span className="block text-sm font-medium mb-1">Name</span>
                    <input type="text" value={name} onChange={e => setName(e.target.value)} placeholder="Enterprise Deal" className={inputClass} />
                </label>
                <label className="block">
                    <span className="block text-sm font-medium mb-1">Value</span>
                    <input type="number" min="0" step="any" value={value} onChange={e => setValue(e.target.value)} className={inputClass} />
                </label>
                <label className="block">
                    <span className="block text-sm font-medium mb-1">Stage</span>
                    <select value={stageId} onChange={e => setStageId(e.target.value)} className={inputClass}>
                        {stages.map(stage => (
                            <option key={stage.id} value={stage.id}>
                                {stage.name}
                            </option>
                        ))}
                    </select>
                </label>
                <div />
                <label className="block">
                    <span className="block text-sm font-medium mb-1">Start Date</span>
                    <input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} className={inputClass} />
                </label>
                <label className="block">
                    <span className="block text-sm font-medium mb-1">Close Date</span>
                    <input
                        type="date"
                        value={closeDate}
                        min={startDate || undefined}
                        onChange={e => setCloseDate(e.target.value)}
                        className={inputClass}
                    />
                </label>
                {customFields.map(field => (
                    <label key={field.id} className="block">
                        <span className="block text-sm font-medium mb-1">{field.label}</span>
                        <input
                            type={field.type === "number" ? "number" : "text"}
                            value={customFieldValues[field.name] ?? ""}
                            onChange={e => setCustomFieldValues({ ...customFieldValues, [field.name]: e.target.value })}
                            className={inputClass}
                        />
                    </label>
                ))}
            </div>
            <div className="flex gap-2">
                <button type="submit" disabled={loading} className={buttonPrimary}>
                    {mode === "edit" ? "Update Opportunity" : "Add Opportunity"}
                </button>
                <button type="button" onClick={onCancel} className={buttonSecondary}>
                    Cancel
                </button>
            </div>
        </form>
    );
};
