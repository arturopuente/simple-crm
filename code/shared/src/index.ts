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
    // An empty input coerces to 0, which would read as "must be greater than 0"
    // rather than "required" — so blank it out first and let the required message win.
    value: z.preprocess(
        input => (input === "" || input === null ? undefined : input),
        z.coerce.number({ error: "Value is required" }).positive("Value must be greater than 0"),
    ),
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

/**
 * `atRisk` is booked value minus expected value: the part of the month's pipeline
 * the stage likelihoods do not back. It is reported as a non-negative amount rather
 * than as an "expected vs booked" delta, because `expectedValue` is `value x
 * likelihood` with likelihood capped at 1 — so that comparison can only ever come
 * out negative, and dressing a mathematical certainty up as a swing reads as bad
 * news every month. The `...VsPreviousMonth` pair are real deltas and can go either
 * way (both 0 for the first month, which has nothing to its left to compare with).
 */
export const monthlyStatsSchema = z.object({
    /** Calendar month as `yyyy-MM`, e.g. "2026-08". */
    month: z.string().regex(/^\d{4}-\d{2}$/),
    totalValue: z.number(),
    expectedValue: z.number(),
    atRisk: z.number(),
    deltaTotalVsPreviousMonth: z.number(),
    deltaExpectedVsPreviousMonth: z.number(),
    count: z.number().int(),
    /**
     * Present only when the report was grouped by a custom field. One entry per
     * distinct value of that field within the month, largest first.
     */
    groups: z
        .array(
            z.object({
                key: z.string(),
                totalValue: z.number(),
                expectedValue: z.number(),
                count: z.number().int(),
            }),
        )
        .optional(),
});

export const monthlyReportSchema = z.object({
    months: z.array(monthlyStatsSchema),
    /** The custom field the months were split by, when one was requested. */
    groupBy: z.string().nullish(),
    /** Every group key present across the range, so a chart can build stable series. */
    groupKeys: z.array(z.string()).optional(),
});

/**
 * The three buckets of opportunities that fall outside the forward-looking months.
 * They are mutually exclusive: `closed` is decided by stage status, and the other
 * two only ever contain opportunities in a pending stage.
 */
export const opportunityStatusFilterSchema = z.enum(["undated", "past", "closed"]);

/** The bucket an opportunity falls into when its custom field has no usable value. */
export const UNGROUPED_KEY = "Unset";

/**
 * Derives the group an opportunity belongs to for a custom field. Custom field
 * values are free-form JSON, so anything missing, blank or non-scalar collapses
 * into one explicit bucket rather than inventing a group per stray value. Shared
 * so the server's month buckets and the client's table sections agree exactly —
 * two copies of this rule would drift the moment either side got a new edge case.
 */
export const customFieldGroupKey = (
    customFields: Record<string, unknown> | null | undefined,
    field: string,
): string => {
    const raw = customFields?.[field];
    if (raw === undefined || raw === null || typeof raw === "object") return UNGROUPED_KEY;
    const key = String(raw).trim();
    return key === "" ? UNGROUPED_KEY : key;
};

/**
 * A slice of one bucket. The totals cover *every* matching opportunity, while
 * `opportunities` holds only the first `limit` of them — so the headline figures
 * stay stable as the caller pages through with "view more".
 */
export const statusReportSchema = z.object({
    status: opportunityStatusFilterSchema,
    limit: z.number().int(),
    total: z.number().int(),
    totalValue: z.number(),
    expectedValue: z.number(),
    /** Booked minus expected — see `monthlyStatsSchema` for why this is not a delta. */
    atRisk: z.number(),
    hasMore: z.boolean(),
    opportunities: z.array(opportunitySchema),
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
export type MonthlyStats = z.infer<typeof monthlyStatsSchema>;
export type MonthlyReport = z.infer<typeof monthlyReportSchema>;
export type OpportunityStatusFilter = z.infer<typeof opportunityStatusFilterSchema>;
export type StatusReport = z.infer<typeof statusReportSchema>;

/**
 * Maps a ZodError onto the fields that produced it, so a form can show each message
 * against its own input instead of concatenating them into one line. Keeps the first
 * message per field — that is the one worth acting on.
 */
export const fieldErrors = (error: z.ZodError): Record<string, string> => {
    const fields: Record<string, string> = {};
    for (const issue of error.issues) {
        const path = issue.path.join(".");
        if (path && !(path in fields)) fields[path] = issue.message;
    }
    return fields;
};

/** Issues not tied to any single field, e.g. a cross-field refinement on the object. */
export const formErrors = (error: z.ZodError): string[] => error.issues.filter(issue => issue.path.length === 0).map(issue => issue.message);

/** Flattens a ZodError into one human-readable line, e.g. "closeDate: ...". */
export const formatZodError = (error: z.ZodError): string =>
    error.issues
        .map(issue => {
            const path = issue.path.join(".");
            return path ? `${path}: ${issue.message}` : issue.message;
        })
        .join("; ");
