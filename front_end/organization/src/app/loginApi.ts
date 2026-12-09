import { awsInstance } from "./AWS";

// Checks whether a response is a valid object.
function isRecord(
    value: unknown
): value is Record<string, unknown> {
    return (
        value !== null &&
        typeof value === "object" &&
        !Array.isArray(value)
    );
}

// Authenticates an Organization and returns its token.
export async function loginOrganization(
    orgID: number,
    password: string
): Promise<string> {

    // Validate credentials before contacting AWS.
    if (!Number.isSafeInteger(orgID) || orgID <= 0) {
        throw new Error(
            "Please enter a valid Organization ID."
        );
    }

    if (typeof password !== "string" || password === "") {
        throw new Error("Please enter your password.");
    }

    const response = await awsInstance.post(
        "loginOrganization",
        {
            orgID,
            password
        },
        {
            validateStatus: () => true
        }
    );

    const data: unknown = response.data;

    const statusCode = Number(
        isRecord(data)
            ? data.statusCode ?? response.status
            : response.status
    );

    let result: unknown = data;

    // Supports direct and wrapped API responses.
    if (isRecord(data) && "body" in data) {
        if (typeof data.body === "string") {
            try {
                result = JSON.parse(data.body);
            } catch {
                throw new Error(
                    "The server returned an invalid login response."
                );
            }
        } else {
            result = data.body;
        }
    }

    // Reject unsuccessful authentication.
    if (
        response.status !== 200 ||
        statusCode !== 200
    ) {
        if (isRecord(result)) {
            for (const key of ["message", "error"]) {
                const value = result[key];

                if (
                    typeof value === "string" &&
                    value.trim() !== ""
                ) {
                    throw new Error(value);
                }
            }
        }

        throw new Error("Login failed.");
    }

    // A successful response must contain a nonempty token.
    if (
        !isRecord(result) ||
        typeof result.token !== "string" ||
        result.token.trim() === ""
    ) {
        throw new Error(
            "The server returned an invalid authentication token."
        );
    }

    return result.token;
}