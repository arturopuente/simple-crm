import axios from "axios";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
    appSettingSchema,
    customFieldSchema,
    leadSchema,
    monthlyReportSchema,
    opportunitySchema,
    pipelineReportSchema,
    stageSchema,
    statusReportSchema,
} from "@simple-crm/shared";
import type {
    AppSetting,
    CustomField,
    Lead,
    MonthlyReport,
    MonthlyStats,
    Opportunity,
    OpportunityStatusFilter,
    PipelineReport,
    Stage,
    StatusReport,
} from "./types";

/**
 * Query keys are grouped by resource so a mutation can invalidate a whole resource
 * with one call. Anything derived from opportunities also lives under `pipeline`
 * or `reports`, which is why saving an opportunity invalidates all of them. The
 * report keys are parameterised, but they all sit under the `reports` prefix so a
 * single invalidation still catches every window and page.
 */
export const queryKeys = {
    leads: ["leads"] as const,
    customFields: ["custom-fields"] as const,
    stages: ["stages"] as const,
    opportunities: ["opportunities"] as const,
    pipeline: ["pipeline"] as const,
    settings: ["settings"] as const,
    reports: ["reports"] as const,
    monthlyReport: (monthsBack: number, monthsForward: number, groupBy?: string) =>
        ["reports", "monthly", monthsBack, monthsForward, groupBy ?? null] as const,
    statusReport: (status: OpportunityStatusFilter, limit: number) => ["reports", "status", status, limit] as const,
};

/** Every response goes through its schema, which also turns date strings into Dates. */
const get = async <T>(url: string, parse: (data: unknown) => T): Promise<T> => parse((await axios.get(url)).data);

export const useLeads = () =>
    useQuery({
        queryKey: queryKeys.leads,
        queryFn: () => get("/api/leads", data => leadSchema.array().parse(data)),
    });

export const useCustomFields = (entity?: "lead" | "opportunity") =>
    useQuery({
        queryKey: queryKeys.customFields,
        queryFn: () => get("/api/custom-fields", data => customFieldSchema.array().parse(data)),
        select: entity ? (fields: CustomField[]) => fields.filter(field => field.entity === entity) : undefined,
    });

export const useStages = () =>
    useQuery({
        queryKey: queryKeys.stages,
        queryFn: () => get("/api/stages", data => stageSchema.array().parse(data)),
    });

/** Opportunities are fetched once and filtered per lead, matching the API's shape. */
export const useOpportunities = (leadId?: number) =>
    useQuery({
        queryKey: queryKeys.opportunities,
        queryFn: () => get("/api/opportunities", data => opportunitySchema.array().parse(data)),
        select: leadId === undefined ? undefined : (opps: Opportunity[]) => opps.filter(opp => opp.lead.id === leadId),
    });

export const usePipeline = () =>
    useQuery({
        queryKey: queryKeys.pipeline,
        queryFn: () => get("/api/pipeline", data => pipelineReportSchema.parse(data)),
    });

/**
 * The month-by-month pipeline, ascending. The window is a query parameter rather
 * than something we slice client-side because the server also computes the
 * month-over-month deltas, which depend on where the window starts.
 */
export const useMonthlyReport = (monthsBack: number, monthsForward: number, groupBy?: string) =>
    useQuery({
        queryKey: queryKeys.monthlyReport(monthsBack, monthsForward, groupBy),
        queryFn: () => {
            const params = new URLSearchParams({ monthsBack: String(monthsBack), monthsForward: String(monthsForward) });
            if (groupBy) params.set("groupBy", groupBy);
            return get(`/api/reports/monthly?${params}`, data => monthlyReportSchema.parse(data));
        },
        // Keeps the previous split on screen while a regrouped fetch lands.
        placeholderData: previous => previous,
    });

/**
 * One bucket of out-of-window opportunities. `limit` only pages the row list — the
 * report's totals always cover the whole bucket — and `placeholderData` keeps the
 * rows already on screen while a bigger page loads instead of blanking the section.
 */
export const useStatusReport = (status: OpportunityStatusFilter, limit: number) =>
    useQuery({
        queryKey: queryKeys.statusReport(status, limit),
        queryFn: () => get(`/api/reports?status=${status}&limit=${limit}`, data => statusReportSchema.parse(data)),
        placeholderData: keepPreviousData,
    });

export const useSettings = () =>
    useQuery({
        queryKey: queryKeys.settings,
        queryFn: () => get("/api/settings", data => appSettingSchema.array().parse(data)),
    });

/** Invalidates the given keys once a mutation settles, so every reader refetches. */
const useInvalidating = <TArgs, TResult>(mutationFn: (args: TArgs) => Promise<TResult>, keys: readonly (readonly string[])[]) => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn,
        onSuccess: () => keys.forEach(queryKey => queryClient.invalidateQueries({ queryKey })),
    });
};

export const useSaveLead = () =>
    useInvalidating(
        ({ id, body }: { id?: number; body: unknown }) => (id ? axios.put(`/api/leads/${id}`, body) : axios.post("/api/leads", body)),
        [queryKeys.leads],
    );

export const useSaveOpportunity = () =>
    useInvalidating(
        ({ id, body }: { id?: number; body: unknown }) =>
            id ? axios.put(`/api/opportunities/${id}`, body) : axios.post("/api/opportunities", body),
        [queryKeys.opportunities, queryKeys.pipeline, queryKeys.stages, queryKeys.reports],
    );

export const useDeleteOpportunity = () =>
    useInvalidating((id: number) => axios.delete(`/api/opportunities/${id}`), [
        queryKeys.opportunities,
        queryKeys.pipeline,
        queryKeys.stages,
        queryKeys.reports,
    ]);

export const useSaveCustomField = () =>
    useInvalidating((body: unknown) => axios.post("/api/custom-fields", body), [queryKeys.customFields]);

export const useDeleteCustomField = () =>
    useInvalidating((id: number) => axios.delete(`/api/custom-fields/${id}`), [queryKeys.customFields]);

export const useSaveStage = () =>
    useInvalidating(
        ({ id, body }: { id?: number; body: unknown }) => (id ? axios.put(`/api/stages/${id}`, body) : axios.post("/api/stages", body)),
        [queryKeys.stages, queryKeys.pipeline, queryKeys.reports],
    );

export const useDeleteStage = () =>
    useInvalidating((id: number) => axios.delete(`/api/stages/${id}`), [queryKeys.stages, queryKeys.pipeline, queryKeys.reports]);

/** Changing a likelihood setting recomputes stage expected values server-side. */
export const useSaveSetting = () =>
    useInvalidating(({ key, value }: { key: string; value: string }) => axios.put(`/api/settings/${key}`, { value }), [
        queryKeys.settings,
        queryKeys.stages,
        queryKeys.pipeline,
        queryKeys.reports,
    ]);

export type {
    AppSetting,
    CustomField,
    Lead,
    MonthlyReport,
    MonthlyStats,
    Opportunity,
    OpportunityStatusFilter,
    PipelineReport,
    Stage,
    StatusReport,
};
