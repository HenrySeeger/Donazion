import {
    donationCenterRequest,
    DonationCenterApiError,
    isRecord
} from "../donationCenterApi";

// Represents a confirmed account deactivation.
export interface RemovalResult {
    active: false;
    message: string;
}

// Deactivates the authenticated donation center.
export async function removeDonationCenter(
    token: string
): Promise<RemovalResult> {

    // Requires an authenticated session.
    if (!token.trim() || /\s/.test(token)) {
        throw new DonationCenterApiError(
            "Please log in again.",
            401
        );
    }

    const result = await donationCenterRequest(
        "removeDonationCenter",
        {
            method: "POST",
            token
        }
    );

    // Requires explicit confirmation of deactivation.
    if (
        !isRecord(result) ||
        result.active !== false
    ) {
        throw new Error(
            "The API could not confirm donation center deactivation. " +
            "Verify your account status before trying again."
        );
    }

    return {
        active: false,
        message: "Donation center registration deactivated."
    };
}