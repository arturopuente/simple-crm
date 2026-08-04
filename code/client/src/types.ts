// The shapes live next to their zod schemas in @simple-crm/shared so the client
// and the server validate against the same definitions.
export type {
    AppSetting,
    CustomField,
    Lead,
    LeadInput,
    MonthlyReport,
    MonthlyStats,
    Opportunity,
    OpportunityInput,
    OpportunityStatusFilter,
    OpportunityUpdate,
    PipelineReport,
    StatusReport,
    Stage,
    StageInput,
} from "@simple-crm/shared";
