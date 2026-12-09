import { catalogRequest } from "../catalogApi";

// Represents a donation center and its inventory statistics.
export interface DonationCenter {
    name: string;
    inventoryCount: number;
    inventoryValue: number;
}

// Validates an individual donation center record.
function isDonationCenter(
    value: unknown
): value is DonationCenter {

    if (
        value === null ||
        typeof value !== "object" ||
        Array.isArray(value)
    ) {
        return false;
    }

    const center = value as Record<string, unknown>;

    return (
        typeof center.name === "string" &&
        center.name.trim() !== "" &&

        typeof center.inventoryCount === "number" &&
        Number.isSafeInteger(center.inventoryCount) &&
        center.inventoryCount >= 0 &&

        typeof center.inventoryValue === "number" &&
        Number.isFinite(center.inventoryValue) &&
        center.inventoryValue >= 0
    );
}

// Retrieves and validates donation center inventory statistics.
export async function listDonationCenters():
    Promise<DonationCenter[]> {

    const payload = await catalogRequest<unknown>(
        "listDonationCenters"
    );

    if (
        !Array.isArray(payload) ||
        !payload.every(isDonationCenter)
    ) {
        throw new Error(
            "The server returned invalid donation center information."
        );
    }

    return payload;
}