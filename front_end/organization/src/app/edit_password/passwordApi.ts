import { awsInstance } from "../AWS";

// Validates password changes before contacting AWS.
export function validatePasswords(
    oldPassword: string,
    newPassword1: string,
    newPassword2: string
): void {
    if (!oldPassword || !newPassword1 || !newPassword2) {
        throw new Error(
            "All password fields are required."
        );
    }

    if (newPassword1 !== newPassword2) {
        throw new Error(
            "New passwords do not match."
        );
    }

    if (newPassword1.length < 12) {
        throw new Error(
            "New password must contain at least 12 characters."
        );
    }

    if (oldPassword === newPassword1) {
        throw new Error(
            "New password must be different from the current password."
        );
    }
}

// Checks whether a response is an object.
function isRecord(
    value: unknown
): value is Record<string, unknown> {
    return (
        value !== null &&
        typeof value === "object" &&
        !Array.isArray(value)
    );
}

// Updates the Organization password.
export async function changeOrganizationPassword(
    oldPassword: string,
    newPassword1: string,
    newPassword2: string
): Promise<void> {

    const token = sessionStorage.getItem(
        "organizationToken"
    );

    if (!token || token.trim() === "") {
        throw new Error("Please log in again.");
    }

    validatePasswords(
        oldPassword,
        newPassword1,
        newPassword2
    );

    const response = await awsInstance.post(
        "changePassword",
        {
            oldPassword,
            newPassword1,
            newPassword2
        },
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

    let result: unknown = data;

    // Supports direct and wrapped API responses.
    if (isRecord(data) && "body" in data) {
        if (typeof data.body === "string") {
            try {
                result = JSON.parse(data.body);
            } catch {
                throw new Error(
                    "The server returned an invalid password change response."
                );
            }
        } else {
            result = data.body;
        }
    }

    let message = "Password change failed.";

    if (isRecord(result)) {
        for (const key of ["message", "error"]) {
            const value = result[key];

            if (
                typeof value === "string" &&
                value.trim() !== ""
            ) {
                message = value;
                break;
            }
        }
    }

    // These backend messages indicate invalid authentication,
    // rather than an incorrect current password.
    const expiredSessionMessages = [
        "Authentication required.",
        "Invalid or expired token.",
        "Authentication token is no longer valid."
    ];

    if (
        statusCode === 401 ||
        response.status === 401
    ) {
        if (expiredSessionMessages.includes(message)) {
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

        // Incorrect current passwords do not clear the session.
        throw new Error(message);
    }

    // Reject unsuccessful requests.
    if (
        response.status !== 200 ||
        statusCode !== 200
    ) {
        throw new Error(message);
    }

    // Validate the backend's success confirmation.
    if (
        !isRecord(result) ||
        result.message !== "Password changed successfully."
    ) {
        throw new Error(
            "The password change could not be confirmed. Please verify your login."
        );
    }

    // A successful change invalidates the previous token.
    if (
        sessionStorage.getItem("organizationToken")
            === token
    ) {
        sessionStorage.removeItem(
            "organizationToken"
        );
    }
}