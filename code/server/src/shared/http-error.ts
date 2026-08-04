/**
 * Domain-level failure carrying the HTTP status the API should answer with.
 * Services throw these so they stay transport-agnostic while routes stay thin.
 */
export class HttpError extends Error {
    constructor(
        readonly status: number,
        message: string,
        /** Per-field messages, when the failure came from validating input. */
        readonly fields?: Record<string, string>,
    ) {
        super(message);
        this.name = "HttpError";
    }

    static badRequest(message: string, fields?: Record<string, string>) {
        return new HttpError(400, message, fields);
    }

    static notFound(message: string) {
        return new HttpError(404, message);
    }

    static conflict(message: string) {
        return new HttpError(409, message);
    }
}
