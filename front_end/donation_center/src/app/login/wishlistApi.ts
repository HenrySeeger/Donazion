import { donationCenterRequest, isRecord } from "../donationCenterApi";

// catelog endpoitn calls item ID `iid`
//picker uses ID and it's value, shows item and category names as its label
type CatalogItem = {
    iid: number;
    itemName: string;
    categoryName: string;
};

// add endpoint returns the same ID as categoryItemID
export type WishlistItem = {
    name: string | null;
    categoryItemID: number;
    category: string | null;
}

//accept positive integers
function isItemID(value:unknown): value is number {
    return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

// add selected item to wishlist
export async function addWishlistItem(token: string, categoryItemID: number): Promise<WishlistItem[]> {
    if (!isItemID(categoryItemID)) {
        throw new Error("Select a catalog item first");
    }
    // helper sends token in authorization header, converts body to JSON
    const result = await donationCenterRequest("addWishlistItem", {
            method: "POST",
            token,
            body: {categoryItemID},
        });

    // check response before the page uses its ID and name
    if (
        !isRecord(result) || 
        !Array.isArray(result.wishlist) ||
        !result.wishlist.every((item): item is WishlistItem =>
            isRecord(item) && 
            isItemID(item.categoryItemID) && 
            (typeof item.name === "string" || item.name === null) && 
            (typeof item.category === "string" || item.category === null)
        )
    ){
        throw new Error("Wishlist API returned an unexpected response");
    }

    return result.wishlist;
    
}

// load picker options from existing catalog endpoint
export async function listWishlistCatalog(signal?: AbortSignal): Promise<CatalogItem[]> {
    //pass signal through so the page can cancel request on signout
    const result = await donationCenterRequest(
        "listCategoryItems", {
            method: "POST",
            signal,
        });

    // validate options before the page usesi ts ID and name
    if (
        !isRecord(result) || 
        !Array.isArray(result.items) || 
        !result.items.every((item): item is CatalogItem =>
            isRecord(item) && 
            isItemID(item.iid) && 
            typeof item.itemName === "string" && 
            typeof item.categoryName === "string"
        )
    ){
        throw new Error("Catalog API returned an unexpected response");
    }

    return result.items;
    
}