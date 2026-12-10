import {
    donationCenterRequest,
    DonationCenterApiError,
    isRecord
} from "../donationCenterApi";

// Catalog items available for selection.
type CatalogItem = {
    iid: number;
    itemName: string;
    categoryName: string;
};

// Wishlist items returned by the backend.
export type WishlistItem = {
    name: string | null;
    categoryItemID: number;
    category: string | null;
};

// Accept only positive, safe integer IDs.
function isItemID(value: unknown): value is number {
    return (
        typeof value === "number" &&
        Number.isSafeInteger(value) &&
        value > 0
    );
}

// Validate names without accepting empty strings.
function isValidName(value: unknown): value is string {
    return (
        typeof value === "string" &&
        value.trim().length > 0
    );
}

// Add a selected item to the donation center's wishlist.
export async function addWishlistItem(
    token: string,
    categoryItemID: number
): Promise<WishlistItem[]> {

    // Prevent unauthenticated requests.
    if (!token || /\s/.test(token)) {
        throw new DonationCenterApiError(
            "Login with active donation center account",
            401
        );
    }

    if (!isItemID(categoryItemID)) {
        throw new Error("Select a catalog item first.");
    }

    const result = await donationCenterRequest(
        "addWishlistItem",
        {
            method: "POST",
            token,
            body: { categoryItemID }
        }
    );

    // Validate the returned wishlist before displaying it.
    if (
        !isRecord(result) ||
        !Array.isArray(result.wishlist) ||
        !result.wishlist.every(
            (item): item is WishlistItem =>
                isRecord(item) &&
                isItemID(item.categoryItemID) &&
                (
                    isValidName(item.name) ||
                    item.name === null
                ) &&
                (
                    isValidName(item.category) ||
                    item.category === null
                )
        )
    ) {
        throw new Error(
            "Wishlist API returned an unexpected response."
        );
    }

    const wishlist: WishlistItem[] = result.wishlist;

    // Reject duplicate wishlist IDs.
    const ids = new Set(
        wishlist.map(item => item.categoryItemID)
    );

    if (ids.size !== wishlist.length) {
        throw new Error(
            "Wishlist API returned duplicate item IDs."
        );
    }

    // Confirm that the requested item appears in the response.
    if (!ids.has(categoryItemID)) {
        throw new Error(
            "Unable to confirm the item was added. Verify your wishlist before retrying."
        );
    }

    return wishlist;
}

// Load available catalog items.
export async function listWishlistCatalog(
    signal?: AbortSignal
): Promise<CatalogItem[]> {

    const result = await donationCenterRequest(
        "listCategoryItems",
        {
            method: "POST",
            signal
        }
    );

    // Validate the catalog before creating dropdown options.
    if (
        !isRecord(result) ||
        !Array.isArray(result.items) ||
        !result.items.every(
            (item): item is CatalogItem =>
                isRecord(item) &&
                isItemID(item.iid) &&
                isValidName(item.itemName) &&
                isValidName(item.categoryName)
        )
    ) {
        throw new Error(
            "Catalog API returned an unexpected response."
        );
    }

    const items: CatalogItem[] = result.items;

    // Prevent duplicate dropdown options.
    const ids = new Set(items.map(item => item.iid));

    if (ids.size !== items.length) {
        throw new Error(
            "Catalog API returned duplicate item IDs."
        );
    }

    return items;
}
