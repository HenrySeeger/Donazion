import { donorRequest } from '../donorApi'
import type { CatalogItem, DonationCenter } from './boundary'

// Retrieves and validates the catalog for wishlist searches.
export async function loadWishlistCatalog(): Promise<CatalogItem[]> {
    const payload = await donorRequest('/catalogItems')

    // Verify that the response contains an item array.
    if (
        payload == null ||
        typeof payload !== 'object' ||
        !('items' in payload) ||
        !Array.isArray(payload.items)
    ) {
        throw new Error('The server returned an invalid item list.')
    }

    const usedIDs = new Set<number>()

    // Validate each catalog item before displaying it.
    for (const item of payload.items) {
        if (
            item == null ||
            typeof item !== 'object' ||
            !Number.isSafeInteger(item.iid) ||
            item.iid <= 0 ||
            typeof item.itemName !== 'string' ||
            item.itemName.trim() === '' ||
            typeof item.categoryName !== 'string' ||
            item.categoryName.trim() === ''
        ) {
            throw new Error('The catalog contains invalid item data.')
        }

        // Prevent ambiguous item selections.
        if (usedIDs.has(item.iid)) {
            throw new Error('The catalog contains duplicate item IDs.')
        }

        usedIDs.add(item.iid)
    }

    return payload.items
}

// Searches for donation centers requesting a particular item.
export async function searchWishlist(
    iid: number
): Promise<DonationCenter[]> {

    // Validate the item ID before contacting the backend.
    if (!Number.isSafeInteger(iid) || iid <= 0) {
        throw new Error('Choose a valid item to search for.')
    }

    const payload = await donorRequest(
        '/searchDonationCentersByWishlist',
        { iid }
    )

    // Verify that the response contains a donation center array.
    if (
        payload == null ||
        typeof payload !== 'object' ||
        !('donationCenters' in payload) ||
        !Array.isArray(payload.donationCenters)
    ) {
        throw new Error('The server returned invalid search results.')
    }

    // Validate each donation center before displaying it.
    for (const center of payload.donationCenters) {
        if (
            center == null ||
            typeof center !== 'object' ||
            typeof center.name !== 'string' ||
            center.name.trim() === '' ||
            typeof center.address !== 'string' ||
            center.address.trim() === ''
        ) {
            throw new Error('The search results contain invalid donation center data.')
        }
    }

    return payload.donationCenters
}