import { useState, useEffect } from "react";
import axios from "axios";
import { formatZodError, leadInputSchema } from "@simple-crm/shared";
import { CustomField, Lead } from "./types";
import { buttonPrimary, buttonSecondary, inputClass } from "./ui";

type LeadFormProps = {
    /** "add" POSTs a new lead, "edit" PUTs the lead passed in. */
    mode: "add" | "edit";
    lead?: Lead;
    onSaved: () => void;
    onCancel?: () => void;
};

export const LeadForm: React.FC<LeadFormProps> = ({ mode, lead, onSaved, onCancel }) => {
    const [firstName, setFirstName] = useState(lead?.firstName ?? "");
    const [lastName, setLastName] = useState(lead?.lastName ?? "");
    const [age, setAge] = useState(lead ? `${lead.age}` : "");
    const [phoneNumber, setPhoneNumber] = useState(lead?.phoneNumber ?? "");
    const [customFields, setCustomFields] = useState<CustomField[]>([]);
    const [customFieldValues, setCustomFieldValues] = useState<Record<string, string>>(lead?.customFields ?? {});
    const [error, setError] = useState("");
    const [success, setSuccess] = useState(false);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        fetchCustomFields();
    }, []);

    const fetchCustomFields = async () => {
        const result = await axios.get("/api/custom-fields");
        setCustomFields(result.data.filter((field: CustomField) => (field.entity ?? "lead") === "lead"));
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError("");

        const parsed = leadInputSchema.safeParse({ firstName, lastName, age, phoneNumber, customFields: customFieldValues });
        if (!parsed.success) {
            setError(formatZodError(parsed.error));
            return;
        }

        setLoading(true);
        try {
            if (mode === "edit" && lead) {
                await axios.put(`/api/leads/${lead.id}`, parsed.data);
            } else {
                await axios.post("/api/leads", parsed.data);
                setFirstName("");
                setLastName("");
                setAge("");
                setPhoneNumber("");
                setCustomFieldValues({});
            }
            setSuccess(true);
            setTimeout(() => setSuccess(false), 3000);
            onSaved();
        } catch (error) {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            setError((error as any).response?.data?.error ?? (error as any).response?.data ?? "Something went wrong");
        }
        setLoading(false);
    };

    return (
        <form onSubmit={handleSubmit} className="space-y-4 p-4 rounded bg-gray-100 w-96">
            <h2 className="text-xl font-bold">{mode === "edit" ? "Edit Lead" : "Add Lead"}</h2>
            {error && <p className="text-red-500">{error}</p>}
            {success && <p className="text-green-500">Lead {mode === "edit" ? "updated" : "added"} successfully</p>}
            <input type="text" placeholder="First Name" value={firstName} onChange={e => setFirstName(e.target.value)} className={inputClass} />
            <input type="text" placeholder="Last Name" value={lastName} onChange={e => setLastName(e.target.value)} className={inputClass} />
            <input type="text" placeholder="Age" value={age} onChange={e => setAge(e.target.value)} className={inputClass} />
            <input type="text" placeholder="Phone Number" value={phoneNumber} onChange={e => setPhoneNumber(e.target.value)} className={inputClass} />
            {customFields.map(field => (
                <input
                    key={field.id}
                    type={field.type === "number" ? "number" : "text"}
                    placeholder={field.label}
                    value={customFieldValues[field.name] ?? ""}
                    onChange={e => setCustomFieldValues({ ...customFieldValues, [field.name]: e.target.value })}
                    className={inputClass}
                />
            ))}
            <div className="flex gap-2">
                <button type="submit" disabled={loading} className={buttonPrimary}>
                    {mode === "edit" ? "Update Lead" : "Add Lead"}
                </button>
                {onCancel && (
                    <button type="button" onClick={onCancel} className={buttonSecondary}>
                        Cancel
                    </button>
                )}
            </div>
        </form>
    );
};
