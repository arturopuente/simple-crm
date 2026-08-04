import { ErrorRequestHandler, NextFunction, Request, RequestHandler, Response } from "express";
import { HttpError } from "./http-error";

/** Forwards rejected promises to the error middleware instead of hanging the request. */
export const asyncHandler =
    (handler: (req: Request, res: Response) => Promise<unknown>): RequestHandler =>
    (req, res, next) => {
        handler(req, res).catch(next);
    };

export const errorHandler: ErrorRequestHandler = (err, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof HttpError) {
        res.status(err.status).json({ error: err.message, ...(err.fields && { fields: err.fields }) });
        return;
    }
    console.error(err);
    res.status(500).json({ error: "Internal server error" });
};

/** Parses a numeric route param, rejecting anything that is not a positive integer. */
export const parseIdParam = (raw: unknown, label = "id"): number => {
    const id = Number(Array.isArray(raw) ? raw[0] : raw);
    if (!Number.isInteger(id) || id <= 0) {
        throw HttpError.badRequest(`Invalid ${label}: ${raw}`);
    }
    return id;
};
