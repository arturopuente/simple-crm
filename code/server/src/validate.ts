import type { Response } from "express";
import { formatZodError } from "@simple-crm/shared";
import type { ZodType } from "zod";

/**
 * Parses a request body with a shared schema. On failure it writes a 400 and
 * returns null, so routes can bail with `if (!data) return;`.
 */
export const parseBody = <T>(schema: ZodType<T>, body: unknown, res: Response): T | null => {
    const result = schema.safeParse(body);
    if (!result.success) {
        res.status(400).json({ error: formatZodError(result.error) });
        return null;
    }
    return result.data;
};
