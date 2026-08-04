import { fieldErrors, formatZodError } from "@simple-crm/shared";
import type { ZodType } from "zod";
import { HttpError } from "./http-error";

/**
 * Parses input with a shared schema, turning a failure into a 400. Services call
 * this on the way in so validation happens inside the transaction and applies to
 * every caller, not just HTTP routes.
 */
export const parseOrThrow = <T>(schema: ZodType<T>, input: unknown): T => {
    const result = schema.safeParse(input);
    if (!result.success) throw HttpError.badRequest(formatZodError(result.error), fieldErrors(result.error));
    return result.data;
};
