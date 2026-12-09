import {
    donationCenterRequest,
    isRecord
} from "../donationCenterApi";

// Represents an authenticated donation center session.
export interface DonationCenterSession {
    name: string;
    token: string;
}

// Validates credentials and authenticates the donation center.
export async function loginDonationCenter(
    username: string,
    password: string
): Promise<DonationCenterSession> {

    const normalizedUsername = username.trim();

    // Requires both login fields.
    if (!normalizedUsername || !password.trim()) {
        throw new Error(
            "Enter username and password."
        );
    }

    // Matches the backend credential restrictions.
    if (
        Array.from(normalizedUsername).length > 100 ||
        new TextEncoder().encode(password).length > 72
    ) {
        throw new Error(
            "Invalid login credentials."
        );
    }

    const result = await donationCenterRequest(
        "loginDonationCenter",
        {
            body: {
                username: normalizedUsername,
                password
            }
        }
    );

    // Verifies that the backend returned a usable session.
    if (
        !isRecord(result) ||
        typeof result.name !== "string" ||
        result.name.trim() === "" ||
        typeof result.token !== "string" ||
        result.token.trim() === "" ||
        /\s/.test(result.token)
    ) {
        throw new Error(
            "The API returned an unexpected login response."
        );
    }

    return {
        name: result.name,
        token: result.token
    };
}