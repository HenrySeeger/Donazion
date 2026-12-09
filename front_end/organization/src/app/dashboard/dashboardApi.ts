import { catalogRequest } from "../catalogApi";

// Statistics returned by the Organization dashboard.
export interface DashboardData {
    numDonationCenters: number;
    numItems: number;
    avgItemsPerDonationCenter: number;
    totalInventoryValue: number;
    avgInventoryValuePerDonationCenter: number;
    numCategories: number;
    numCategoryItems: number;
    lowestLow: number;
    highestHigh: number;
}

// Validates the dashboard response before displaying it.
export function parseDashboardResponse(
    payload: unknown
): DashboardData {

    if (
        payload === null ||
        typeof payload !== "object" ||
        Array.isArray(payload)
    ) {
        throw new Error(
            "The server returned invalid dashboard statistics."
        );
    }

    const data = payload as Record<string, unknown>;

    const fields: (keyof DashboardData)[] = [
        "numDonationCenters",
        "numItems",
        "avgItemsPerDonationCenter",
        "totalInventoryValue",
        "avgInventoryValuePerDonationCenter",
        "numCategories",
        "numCategoryItems",
        "lowestLow",
        "highestHigh"
    ];

    // All statistics must be finite, nonnegative numbers.
    for (const field of fields) {
        const value = data[field];

        if (
            typeof value !== "number" ||
            !Number.isFinite(value) ||
            value < 0
        ) {
            throw new Error(
                "The server returned invalid dashboard statistics."
            );
        }
    }

    // Counts must be whole numbers.
    const countFields = [
        "numDonationCenters",
        "numItems",
        "numCategories",
        "numCategoryItems"
    ];

    for (const field of countFields) {
        if (!Number.isSafeInteger(data[field])) {
            throw new Error(
                "The server returned invalid dashboard statistics."
            );
        }
    }

    // The lowest value cannot exceed the highest value.
    if (
        Number(data.lowestLow) >
        Number(data.highestHigh)
    ) {
        throw new Error(
            "The server returned an invalid inventory value range."
        );
    }

    return data as unknown as DashboardData;
}

// Retrieves authenticated and validated dashboard statistics.
export async function getDashboard():
    Promise<DashboardData> {

    const payload = await catalogRequest<unknown>(
        "orgShowDashboard"
    );

    return parseDashboardResponse(payload);
}