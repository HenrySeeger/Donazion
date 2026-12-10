import {
    donationCenterRequest,
    DonationCenterApiError,
    isRecord
} from "../donationCenterApi";

// Represents the donation center's inventory totals.
export type DashboardTotals = {
    inventoryCount: number;
    inventoryValue: number;
};

// Loads dashboard totals for the authenticated donation center.
export async function loadDashboard(
    token: string,
    signal?: AbortSignal
): Promise<DashboardTotals> {

    // Prevents requests with invalid authentication tokens.
    if (!token || /\s/.test(token)) {
        throw new DonationCenterApiError(
            "Login with active donation center account",
            401
        );
    }

    const result = await donationCenterRequest(
        "dcShowDashboard",
        {
            method: "GET",
            token,
            signal
        }
    );

    // Validates inventory count and monetary value.
    if (
        !isRecord(result) ||
        typeof result.inventoryCount !== "number" ||
        !Number.isSafeInteger(result.inventoryCount) ||
        result.inventoryCount < 0 ||
        typeof result.inventoryValue !== "number" ||
        !Number.isFinite(result.inventoryValue) ||
        result.inventoryValue < 0
    ) {
        throw new Error(
            "Dashboard API returned an unexpected response."
        );
    }

    return {
        inventoryCount: result.inventoryCount,
        inventoryValue: result.inventoryValue
    };
}