import { awsInstance } from '../AWS'
import type { Item, DonationRequest } from '../../model/box'

// Handles wrapped and direct API responses.
export async function boxRequest(
    endpoint: string,
    request: object = {}
): Promise<unknown> {
    const response = await awsInstance.post(endpoint, request, {
        validateStatus: () => true
    })

    const data = response.data

    if (data == null || typeof data !== 'object') {
        throw new Error('The server returned an invalid response.')
    }

    let payload = data

    // Parse wrapped Lambda responses.
    if ('body' in data) {
        try {
            payload = typeof data.body === 'string'
                ? JSON.parse(data.body)
                : data.body
        } catch {
            throw new Error('The server returned malformed JSON.')
        }
    }

    const statusCode = Number(data.statusCode ?? response.status)

    // Validate HTTP and Lambda status codes.
    if (
        response.status < 200 ||
        response.status >= 300 ||
        !Number.isInteger(statusCode) ||
        statusCode < 200 ||
        statusCode >= 300
    ) {
        const errorMessage = payload?.error ?? payload?.message

        throw new Error(
            typeof errorMessage === 'string' && errorMessage.trim() !== ''
                ? errorMessage
                : `Request failed (status ${statusCode}).`
        )
    }

    if (payload == null || typeof payload !== 'object') {
        throw new Error('The server returned an invalid response.')
    }

    return payload
}

// Retrieves and validates the Prepare Box catalog.
export async function loadCatalogItems(): Promise<Item[]> {
    const payload = await boxRequest('/listCategoryItems')

    // Validate the response structure.
    if (
        payload == null ||
        typeof payload !== 'object' ||
        !('items' in payload) ||
        !Array.isArray(payload.items)
    ) {
        throw new Error('The server returned an invalid item list.')
    }

    const usedIDs = new Set<number>()

    // Validate each catalog item.
    for (const item of payload.items) {
        if (
            item == null ||
            typeof item !== 'object' ||
            !Number.isSafeInteger(item.iid) ||
            item.iid <= 0 ||
            typeof item.itemName !== 'string' ||
            item.itemName.trim() === '' ||
            typeof item.categoryName !== 'string' ||
            item.categoryName.trim() === '' ||
            !Number.isFinite(item.lowerPriceValue) ||
            !Number.isFinite(item.upperPriceValue) ||
            item.lowerPriceValue < 0 ||
            item.upperPriceValue < item.lowerPriceValue
        ) {
            throw new Error('The catalog contains invalid item data.')
        }

        // Reject duplicate catalog IDs.
        if (usedIDs.has(item.iid)) {
            throw new Error('The catalog contains duplicate item IDs.')
        }

        usedIDs.add(item.iid)
    }

    return payload.items
}

// Submits a donation and validates the server confirmation.
export async function completeBoxDonation(
    request: DonationRequest
): Promise<void> {
    const payload = await boxRequest(
        '/completeBoxDonation',
        request
    )

    // Validate the confirmation structure.
    if (
        payload == null ||
        typeof payload !== 'object' ||
        !('donationCenterName' in payload) ||
        !('itemCount' in payload) ||
        !('totalValue' in payload)
    ) {
        throw new Error(
            'The server returned an invalid donation confirmation.'
        )
    }

    const expectedTotal = request.items.reduce(
        (total, item) => total + item.value,
        0
    )

    // Verify that the confirmation matches the submitted donation.
    if (
        payload.donationCenterName !== request.donationCenterName ||
        payload.itemCount !== request.items.length ||
        typeof payload.totalValue !== 'number' ||
        !Number.isFinite(payload.totalValue) ||
        Math.abs(payload.totalValue - expectedTotal) > 0.000001
    ) {
        throw new Error(
            'The donation confirmation does not match the submitted box.'
        )
    }
}