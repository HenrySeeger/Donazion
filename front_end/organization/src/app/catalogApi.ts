import { awsInstance } from "./AWS";

// Checks whether a value is a non-array object.
function isRecord(
    value: unknown
): value is Record<string, unknown> {
    return (
        value !== null &&
        typeof value === "object" &&
        !Array.isArray(value)
    );
}

// Extracts a useful backend error message.
function getErrorMessage(
    result: unknown,
    fallback: string
): string {
    if (isRecord(result)) {
        for (const key of ["message", "error"]) {
            const value = result[key];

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

// Sends an authenticated Organization API request.
export async function catalogRequest<T>(
    endpoint: string,
    payload: object = {}
): Promise<T> {

    const token = sessionStorage.getItem(
        "organizationToken"
    );

    if (!token || token.trim() === "") {
        throw new Error("Please log in again.");
    }

    const response = await awsInstance.post(
        endpoint,
        payload,
        {
            headers: {
                Authorization: `Bearer ${token}`
            },
            validateStatus: () => true
        }
    );

    const data: unknown = response.data;

    const statusCode = Number(
        isRecord(data)
            ? data.statusCode ?? response.status
            : response.status
    );

    // Handle expired authentication before parsing the body.
    if (
        statusCode === 401 ||
        response.status === 401
    ) {
        // Do not clear a newer session's token.
        if (
            sessionStorage.getItem("organizationToken")
                === token
        ) {
            sessionStorage.removeItem(
                "organizationToken"
            );
        }

        throw new Error(
            "Your session has expired. Please log in again."
        );
    }

    // Reject invalid status codes.
    if (
        !Number.isInteger(statusCode) ||
        statusCode < 100 ||
        statusCode > 599
    ) {
        throw new Error(
            "The server returned an invalid status code."
        );
    }

    // Supports direct and wrapped AWS responses.
    let result: unknown = data;

    if (isRecord(data) && "body" in data) {
        if (typeof data.body === "string") {
            try {
                result = JSON.parse(data.body);
            } catch {
                throw new Error(
                    "The server returned an invalid response."
                );
            }
        } else {
            result = data.body;
        }
    }

    // Handles unsuccessful requests.
    if (
        response.status < 200 ||
        response.status >= 300 ||
        statusCode < 200 ||
        statusCode >= 300
    ) {
        throw new Error(
            getErrorMessage(
                result,
                "Catalog request failed."
            )
        );
    }

    return result as T;
}