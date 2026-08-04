import { useState } from "react";
import { leadInputSchema } from "@simple-crm/shared";
import { useCustomFields, useSaveLead } from "./api";
import { Lead } from "./types";
import { FormError, FormField } from "./form-field";
import { FormErrors, fromResponseError, fromZodError, noErrors } from "./form-errors";
import { buttonPrimary, buttonSecondary, fieldClass } from "./ui";

type LeadFormProps = {
    /** "add" POSTs a new lead, "edit" PUTs the lead passed in. */
    mode: "add" | "edit";
    lead?: Lead;
    /** Optional — the lead list refreshes itself; this is just for closing the form. */
    onSaved?: () => void;
    onCancel?: () => void;
};

export const LeadForm: React.FC<LeadFormProps> = ({ mode, lead, onSaved, onCancel }) => {
    const [firstName, setFirstName] = useState(lead?.firstName ?? "");
    const [lastName, setLastName] = useState(lead?.lastName ?? "");
    const [age, setAge] = useState(lead ? `${lead.age}` : "");
    const [phoneNumber, setPhoneNumber] = useState(lead?.phoneNumber ?? "");
    const [customFieldValues, setCustomFieldValues] = useState<Record<string, string>>(lead?.customFields ?? {});
    const [errors, setErrors] = useState<FormErrors>(noErrors);
    const [success, setSuccess] = useState(false);

    const { data: customFields = [] } = useCustomFields("lead");
    const saveLead = useSaveLead();

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        const parsed = leadInputSchema.safeParse({ firstName, lastName, age, phoneNumber, customFields: customFieldValues });
        if (!parsed.success) {
            setErrors(fromZodError(parsed.error));
            return;
        }
        setErrors(noErrors);

        try {
            await saveLead.mutateAsync({ id: mode === "edit" ? lead?.id : undefined, body: parsed.data });
            if (mode === "add") {
                setFirstName("");
                setLastName("");
                setAge("");
                setPhoneNumber("");
                setCustomFieldValues({});
            }
            setSuccess(true);
            setTimeout(() => setSuccess(false), 3000);
            onSaved?.();
        } catch (error) {
            setErrors(fromResponseError(error));
        }
    };

    return (
        <form onSubmit={handleSubmit} noValidate className="space-y-4 p-4 rounded bg-gray-100 w-96">
            <h2 className="text-xl font-bold">{mode === "edit" ? "Edit Lead" : "Add Lead"}</h2>
            <FormError messages={errors.form} />
            {success && <p className="text-green-600">Lead {mode === "edit" ? "updated" : "added"} successfully</p>}

            <FormField label="First Name" error={errors.fields.firstName}>
                <input type="text" value={firstName} onChange={e => setFirstName(e.target.value)} className={fieldClass(!!errors.fields.firstName)} />
            </FormField>
            <FormField label="Last Name" error={errors.fields.lastName}>
                <input type="text" value={lastName} onChange={e => setLastName(e.target.value)} className={fieldClass(!!errors.fields.lastName)} />
            </FormField>
            <FormField label="Age" error={errors.fields.age}>
                <input type="text" value={age} onChange={e => setAge(e.target.value)} className={fieldClass(!!errors.fields.age)} />
            </FormField>
            <FormField label="Phone Number" error={errors.fields.phoneNumber}>
                <input
                    type="text"
                    value={phoneNumber}
                    onChange={e => setPhoneNumber(e.target.value)}
                    className={fieldClass(!!errors.fields.phoneNumber)}
                />
            </FormField>
            {customFields.map(field => {
                const error = errors.fields[`customFields.${field.name}`];
                return (
                    <FormField key={field.id} label={field.label} error={error}>
                        <input
                            type={field.type === "number" ? "number" : "text"}
                            value={customFieldValues[field.name] ?? ""}
                            onChange={e => setCustomFieldValues({ ...customFieldValues, [field.name]: e.target.value })}
                            className={fieldClass(!!error)}
                        />
                    </FormField>
                );
            })}

            <div className="flex gap-2">
                <button type="submit" disabled={saveLead.isPending} className={buttonPrimary}>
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
