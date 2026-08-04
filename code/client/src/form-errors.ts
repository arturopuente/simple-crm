import axios from "axios";
import type { z } from "zod";
import { fieldErrors, formErrors } from "@simple-crm/shared";

/** Field messages keyed by schema path, plus anything that belongs to the form itself. */
export type FormErrors = { fields: Record<string, string>; form: string[] };

export const noErrors: FormErrors = { fields: {}, form: [] };

export const fromZodError = (error: z.ZodError): FormErrors => ({ fields: fieldErrors(error), form: formErrors(error) });

/**
 * The API reports validation failures with the same field map the client builds, so a
 * rejected save lands on the offending input rather than in a generic banner. Anything
 * without a field map (conflicts, 500s, network errors) stays form-level.
 */
export const fromResponseError = (error: unknown): FormErrors => {
    if (!axios.isAxiosError(error)) return { fields: {}, form: ["Something went wrong"] };

    const data = error.response?.data;
    if (data && typeof data === "object") {
        const fields = "fields" in data && data.fields && typeof data.fields === "object" ? (data.fields as Record<string, string>) : {};
        const message = "error" in data && typeof data.error === "string" ? data.error : undefined;
        // With a field map the per-input messages say it better than the joined line.
        if (Object.keys(fields).length > 0) return { fields, form: [] };
        if (message) return { fields: {}, form: [message] };
    }
    if (typeof data === "string" && data) return { fields: {}, form: [data] };
    return { fields: {}, form: [error.message] };
};
