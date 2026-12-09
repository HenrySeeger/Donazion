// Represents an unsuccessful API request.
export class DonationCenterApiError extends Error {

    constructor(
        message: string,
        public readonly statusCode: number
    ) {
        super(message);
        this.name = "DonationCenterApiError";
    }
}

// Checks whether an API response is an object.
export function isRecord(
    value: unknown
): value is Record<string, unknown> {

    return (
        value !== null &&
        typeof value === "object" &&
        !Array.isArray(value)
    );
}

// Retrieves a usable backend error message.
function getErrorMessage(
    data: unknown,
    fallback: string
): string {

    if (isRecord(data)) {

        for (const key of [
            "error",
            "message",
            "errorMessage"
        ]) {

            const value = data[key];

            if (
                typeof value === "string" &&
                value.trim() !== ""
            ) {
                return value;
            }
        }
    }

    return fallback;
}

// Validates HTTP and Lambda status codes.
function parseStatusCode(value: unknown): number {

    if (
        typeof value !== "number" &&
        !(
            typeof value === "string" &&
            /^\d{3}$/.test(value)
        )
    ) {
        throw new Error(
            "The server returned an invalid status code."
        );
    }

    const statusCode = Number(value);

    if (
        !Number.isInteger(statusCode) ||
        statusCode < 100 ||
        statusCode > 599
    ) {
        throw new Error(
            "The server returned an invalid status code."
        );
    }

    return statusCode;
}

// Supports the existing GET and POST endpoints.
interface RequestOptions {
    method?: "GET" | "POST";
    body?: object;
    token?: string;
    signal?: AbortSignal;
}

// Sends a request to the Donation Center API.
export async function donationCenterRequest(
    endpoint: string,
    options: RequestOptions = {}
): Promise<unknown> {

    const apiURL =
        process.env.NEXT_PUBLIC_DONAZION_API_URL;

    if (!apiURL || apiURL.trim() === "") {
        throw new Error(
            "Donation center API URL is missing."
        );
    }

    // Avoids duplicate slashes in endpoint URLs.
    const baseURL = apiURL.trim().replace(/\/+$/, "");
    const path = endpoint.replace(/^\/+/, "");

    const headers: Record<string, string> = {};

    const method = options.method ?? "POST";

    if (method === "POST") {
        headers["Content-Type"] = "application/json";
    }

    // Includes authentication when required.
    if (options.token !== undefined) {

        if (options.token.trim() === "") {
            throw new DonationCenterApiError(
                "Please log in again.",
                401
            );
        }

        headers.Authorization =
            `Bearer ${options.token}`;
    }

    const response = await fetch(
        `${baseURL}/${path}`,
        {
            method,
            headers,
            body: options.body === undefined
                ? undefined
                : JSON.stringify(options.body),
            signal: options.signal
        }
    );

    let payload: unknown;

    try {

        payload = await response.json();

    } catch {

        if (!response.ok) {
            throw new DonationCenterApiError(
                "Donation center request failed.",
                response.status
            );
        }

        throw new Error(
            "The server returned an invalid response."
        );
    }

    let result: unknown = payload;
    let statusCode = response.status;

    // Supports wrapped Lambda responses.
    if (isRecord(payload)) {

        if ("statusCode" in payload) {
            statusCode = parseStatusCode(
                payload.statusCode
            );
        }

        if ("body" in payload) {

            if (typeof payload.body === "string") {

                try {
                    result = JSON.parse(payload.body);
                } catch {

                    if (!response.ok) {
                        throw new DonationCenterApiError(
                            "Donation center request failed.",
                            response.status
                        );
                    }

                    if (
                        statusCode < 200 ||
                        statusCode >= 300
                    ) {
                        throw new DonationCenterApiError(
                            "Donation center request failed.",
                            statusCode
                        );
                    }

                    throw new Error(
                        "The server returned an invalid response."
                    );
                }

            } else {
                result = payload.body;
            }
        }
    }

    // Checks both HTTP and Lambda response statuses.
    if (
        !response.ok ||
        statusCode < 200 ||
        statusCode >= 300
    ) {

        const errorStatus =
            response.status === 401 ||
            statusCode === 401
                ? 401
                : !response.ok
                    ? response.status
                    : statusCode;

        throw new DonationCenterApiError(
            getErrorMessage(
                result,
                "Donation center request failed."
            ),
            errorStatus
        );
    }

    // Handles errors from non-proxy Lambda integrations.
    if (
        isRecord(result) &&
        typeof result.errorMessage === "string" &&
        result.errorMessage.trim() !== ""
    ) {
        throw new DonationCenterApiError(
            result.errorMessage,
            500
        );
    }

    return result;
}