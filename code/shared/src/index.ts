import { z } from "zod";

/**
 * Dates travel as ISO strings over JSON but are real `Date`s in the server
 * process, and empty strings when they come straight out of a date input.
 * Everything lands as `Date | null`.
 */
export const nullableDateSchema = z.preprocess(
    value => (value === "" || value === undefined ? null : value),
    z.coerce.date().nullable(),
);

const customFieldValuesSchema = z.record(z.string(), z.string());
const looseCustomFieldValuesSchema = z.record(z.string(), z.unknown());

export const stageStatusSchema = z.enum(["pending", "won", "lost"]);

export const leadSchema = z.object({
    id: z.number().int().positive(),
    firstName: z.string().trim().min(1, "First name is required"),
    lastName: z.string().trim().min(1, "Last name is required"),
    age: z.coerce.number().int("Age must be a whole number").min(0).max(150),
    phoneNumber: z.string().trim().min(1, "Phone number is required"),
    customFields: customFieldValuesSchema.nullish(),
});

export const leadInputSchema = leadSchema.omit({ id: true }).extend({
    customFields: customFieldValuesSchema.default({}),
});

export const stageSchema = z.object({
    id: z.number().int().positive(),
    name: z.string().trim().min(1, "Name is required"),
    status: stageStatusSchema,
    conversionLikelihood: z.coerce
        .number()
        .min(0, "Likelihood must be between 0 and 1")
        .max(1, "Likelihood must be between 0 and 1"),
    order: z.coerce.number().int(),
    expectedValue: z.number().nullish(),
});

export const stageInputSchema = stageSchema.omit({
    id: true,
    order: true,
    expectedValue: true,
});

export const stageUpdateSchema = stageInputSchema.extend({
    order: z.coerce.number().int().optional(),
});

export const opportunitySchema = z.object({
    id: z.number().int().positive(),
    lead: leadSchema,
    stage: stageSchema,
    value: z.coerce.number(),
    expectedValue: z.coerce.number().nullish(),
    name: z.string().nullish(),
    startDate: nullableDateSchema,
    closeDate: nullableDateSchema,
    customFields: looseCustomFieldValuesSchema.nullish(),
});

const opportunityInputBaseSchema = z.object({
    leadId: z.coerce.number().int().positive("A lead is required"),
    stageId: z.coerce.number().int().positive("A stage is required"),
    value: z.coerce.number().positive("Value must be greater than 0"),
    name: z.string().trim().min(1).nullish(),
    startDate: nullableDateSchema,
    closeDate: nullableDateSchema,
    customFields: looseCustomFieldValuesSchema,
});

const closesAfterItStarts = <T extends { startDate?: Date | null; closeDate?: Date | null }>(
    opportunity: T,
) =>
    !opportunity.startDate ||
    !opportunity.closeDate ||
    opportunity.closeDate >= opportunity.startDate;

const closeDateIssue = {
    message: "Close date must be on or after the start date",
    path: ["closeDate"],
};

export const opportunityInputSchema = opportunityInputBaseSchema
    .extend({ customFields: looseCustomFieldValuesSchema.default({}) })
    .refine(closesAfterItStarts, closeDateIssue);

/**
 * Every field optional — the API patches only what it is given. Note there is no
 * `.default()` here: a default would turn an absent key into a value and wipe
 * whatever is already stored.
 */
export const opportunityUpdateSchema = opportunityInputBaseSchema
    .partial()
    .refine(closesAfterItStarts, closeDateIssue);

/**
 * Just the date pair — lets the server re-check the rule against an existing
 * opportunity merged with a partial update.
 */
export const opportunityDateRangeSchema = z
    .object({ startDate: nullableDateSchema, closeDate: nullableDateSchema })
    .refine(closesAfterItStarts, closeDateIssue);

export const customFieldSchema = z.object({
    id: z.number().int().positive(),
    name: z
        .string()
        .trim()
        .regex(/^[a-zA-Z][a-zA-Z0-9_]*$/, "Name must start with a letter (letters, numbers, _)"),
    label: z.string().trim().min(1, "Label is required"),
    entity: z.enum(["lead", "opportunity"]).default("lead"),
    type: z.enum(["text", "number"]).default("text"),
});

export const customFieldInputSchema = customFieldSchema.omit({ id: true });

export const appSettingSchema = z.object({
    key: z.string().trim().min(1),
    value: z.string(),
});

export const appSettingInputSchema = appSettingSchema.omit({ key: true });

export const pipelineReportSchema = z.object({
    totalValue: z.number(),
    expectedValue: z.number(),
    byStage: z.array(
        z.object({
            stage: stageSchema,
            count: z.number(),
            totalValue: z.number(),
            expectedValue: z.number(),
        }),
    ),
});

export type Lead = z.infer<typeof leadSchema>;
export type LeadInput = z.infer<typeof leadInputSchema>;
export type Stage = z.infer<typeof stageSchema>;
export type StageInput = z.infer<typeof stageInputSchema>;
export type StageUpdate = z.infer<typeof stageUpdateSchema>;
export type Opportunity = z.infer<typeof opportunitySchema>;
export type OpportunityInput = z.infer<typeof opportunityInputSchema>;
export type OpportunityUpdate = z.infer<typeof opportunityUpdateSchema>;
export type CustomField = z.infer<typeof customFieldSchema>;
export type CustomFieldInput = z.infer<typeof customFieldInputSchema>;
export type AppSetting = z.infer<typeof appSettingSchema>;
export type PipelineReport = z.infer<typeof pipelineReportSchema>;

/** Flattens a ZodError into one human-readable line, e.g. "closeDate: ...". */
export const formatZodError = (error: z.ZodError): string =>
    error.issues
        .map(issue => {
            const path = issue.path.join(".");
            return path ? `${path}: ${issue.message}` : issue.message;
        })
        .join("; ");
