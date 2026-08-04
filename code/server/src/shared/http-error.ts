/**
 * Domain-level failure carrying the HTTP status the API should answer with.
 * Services throw these so they stay transport-agnostic while routes stay thin.
 */
export class HttpError extends Error {
    constructor(
        readonly status: number,
        message: string,
    ) {
        super(message);
        this.name = "HttpError";
    }

    static badRequest(message: string) {
        return new HttpError(400, message);
    }

    static notFound(message: string) {
        return new HttpError(404, message);
    }

    static conflict(message: string) {
        return new HttpError(409, message);
    }
}
