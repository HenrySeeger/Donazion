import {
    donationCenterRequest,
    DonationCenterApiError,
    isRecord
} from "../donationCenterApi";

// Represents an individual donated item.
export interface InventoryItem {
    categoryItemID: number | null;
    itemName: string | null;
    value: number | null;
}

// Represents a page of inventory results.
export interface InventoryPage {
    items: InventoryItem[];
    page: number;
    pageSize: number;
    hasNextPage: boolean;
}

// Validates an individual inventory record.
function isInventoryItem(
    value: unknown
): value is InventoryItem {

    if (!isRecord(value)) {
        return false;
    }

    const validID =
        value.categoryItemID === null ||
        (
            typeof value.categoryItemID === "number" &&
            Number.isSafeInteger(value.categoryItemID) &&
            value.categoryItemID >= 0
        );

    const validName =
        value.itemName === null ||
        (
            typeof value.itemName === "string" &&
            value.itemName.trim() !== ""
        );

    const validValue =
        value.value === null ||
        (
            typeof value.value === "number" &&
            Number.isFinite(value.value) &&
            value.value >= 0
        );

    return validID && validName && validValue;
}

// Retrieves and validates an inventory page.
export async function listInventory(
    token: string,
    page: number,
    pageSize: number,
    signal?: AbortSignal
): Promise<InventoryPage> {

    // Requires an authenticated session.
    if (!token.trim()) {
        throw new DonationCenterApiError(
            "Please log in again.",
            401
        );
    }

    // Matches backend pagination restrictions.
    if (
        !Number.isSafeInteger(page) ||
        page < 1 ||
        !Number.isSafeInteger(pageSize) ||
        pageSize < 1 ||
        pageSize > 100 ||
        !Number.isSafeInteger((page - 1) * pageSize)
    ) {
        throw new Error(
            "Invalid inventory pagination."
        );
    }

    const query = new URLSearchParams({
        page: String(page),
        pageSize: String(pageSize)
    });

    const result = await donationCenterRequest(
        `listInventory?${query}`,
        {
            method: "GET",
            token,
            signal
        }
    );

    // Validates the returned page and every inventory item.
    if (
        !isRecord(result) ||
        !Array.isArray(result.items) ||
        !result.items.every(isInventoryItem) ||
        result.items.length > pageSize ||
        result.page !== page ||
        result.pageSize !== pageSize ||
        typeof result.hasNextPage !== "boolean" ||
        (
            result.hasNextPage &&
            result.items.length !== pageSize
        )
    ) {
        throw new Error(
            "Inventory API returned an unexpected response."
        );
    }

    return {
        items: result.items,
        page,
        pageSize,
        hasNextPage: result.hasNextPage
    };
}