import { useState } from "react";
import { opportunityInputSchema, opportunityUpdateSchema } from "@simple-crm/shared";
import { useCustomFields, useSaveOpportunity, useStages } from "./api";
import { Opportunity } from "./types";
import { toDateInputValue } from "./format";
import { FormError, FormField } from "./form-field";
import { FormErrors, fromResponseError, fromZodError, noErrors } from "./form-errors";
import { buttonPrimary, buttonSecondary, fieldClass } from "./ui";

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
    const [customFieldValues, setCustomFieldValues] = useState<Record<string, string>>(() => toEditableValues(opportunity?.customFields));
    const [errors, setErrors] = useState<FormErrors>(noErrors);

    const { data: stages = [] } = useStages();
    const { data: customFields = [] } = useCustomFields("opportunity");
    const saveOpportunity = useSaveOpportunity();

    // A new opportunity defaults to the first stage, derived rather than stored so it
    // settles as soon as the stage list arrives.
    const selectedStageId = stageId || (stages[0] ? `${stages[0].id}` : "");

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        // The shared schema coerces the string inputs and enforces close >= start.
        const schema = mode === "edit" ? opportunityUpdateSchema : opportunityInputSchema;
        const parsed = schema.safeParse({
            leadId,
            stageId: selectedStageId,
            value,
            // The schema rejects an empty string, but an unnamed opportunity is allowed.
            name: name.trim() || null,
            startDate,
            closeDate,
            customFields: customFieldValues,
        });
        if (!parsed.success) {
            setErrors(fromZodError(parsed.error));
            return;
        }
        setErrors(noErrors);

        try {
            await saveOpportunity.mutateAsync({ id: mode === "edit" ? opportunity?.id : undefined, body: parsed.data });
            onSaved();
        } catch (error) {
            setErrors(fromResponseError(error));
        }
    };

    return (
        <form onSubmit={handleSubmit} noValidate className="space-y-3 p-4 rounded bg-white border border-gray-300">
            <h4 className="font-bold">{mode === "edit" ? "Edit Opportunity" : "Add Opportunity"}</h4>
            <FormError messages={errors.form} />
            <div className="grid grid-cols-2 gap-3">
                <FormField label="Name" error={errors.fields.name}>
                    <input
                        type="text"
                        value={name}
                        onChange={e => setName(e.target.value)}
                        placeholder="Enterprise Deal"
                        className={fieldClass(!!errors.fields.name)}
                    />
                </FormField>
                <FormField label="Value" error={errors.fields.value}>
                    <input
                        type="number"
                        min="0"
                        step="any"
                        value={value}
                        onChange={e => setValue(e.target.value)}
                        className={fieldClass(!!errors.fields.value)}
                    />
                </FormField>
                <FormField label="Stage" error={errors.fields.stageId}>
                    <select value={selectedStageId} onChange={e => setStageId(e.target.value)} className={fieldClass(!!errors.fields.stageId)}>
                        {stages.map(stage => (
                            <option key={stage.id} value={stage.id}>
                                {stage.name}
                            </option>
                        ))}
                    </select>
                </FormField>
                <div />
                <FormField label="Start Date" error={errors.fields.startDate}>
                    <input
                        type="date"
                        value={startDate}
                        onChange={e => setStartDate(e.target.value)}
                        className={fieldClass(!!errors.fields.startDate)}
                    />
                </FormField>
                <FormField label="Close Date" error={errors.fields.closeDate}>
                    <input
                        type="date"
                        value={closeDate}
                        min={startDate || undefined}
                        onChange={e => setCloseDate(e.target.value)}
                        className={fieldClass(!!errors.fields.closeDate)}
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
            </div>
            <div className="flex gap-2">
                <button type="submit" disabled={saveOpportunity.isPending} className={buttonPrimary}>
                    {mode === "edit" ? "Update Opportunity" : "Add Opportunity"}
                </button>
                <button type="button" onClick={onCancel} className={buttonSecondary}>
                    Cancel
                </button>
            </div>
        </form>
    );
};
