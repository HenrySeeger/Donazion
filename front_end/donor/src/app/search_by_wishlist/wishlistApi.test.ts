import { describe, it, expect, vi, beforeEach } from 'vitest'
import { donorRequest } from '../donorApi'
import {
    loadWishlistCatalog,
    searchWishlist
} from './wishlistApi'

// Mock the shared API helper to avoid contacting AWS.
vi.mock('../donorApi', () => ({
    donorRequest: vi.fn()
}))

const mockRequest = vi.mocked(donorRequest)

const validItem = {
    iid: 1,
    itemName: 'Winter Coat',
    categoryName: 'Clothing'
}

const validCenter = {
    name: 'Donation Center A',
    address: '123 Main Street'
}

beforeEach(() => {
    mockRequest.mockReset()
})

describe('loadWishlistCatalog', () => {
    it('returns a valid catalog', async () => {
        mockRequest.mockResolvedValue({
            items: [validItem]
        })

        expect(await loadWishlistCatalog()).toEqual([validItem])
        expect(mockRequest).toHaveBeenCalledWith('/catalogItems')
    })

    it('accepts an empty catalog', async () => {
        mockRequest.mockResolvedValue({ items: [] })

        expect(await loadWishlistCatalog()).toEqual([])
    })

    // Reject malformed catalog response structures.
    it.each([
        null,
        {},
        { items: null },
        { items: 'invalid' },
        { items: {} }
    ])('rejects malformed catalog response: %j', async (payload) => {
        mockRequest.mockResolvedValue(payload)

        await expect(loadWishlistCatalog()).rejects.toThrow(
            'The server returned an invalid item list.'
        )
    })

    // Reject malformed individual catalog items.
    it.each([
        null,
        { ...validItem, iid: 0 },
        { ...validItem, iid: -1 },
        { ...validItem, iid: 1.5 },
        { ...validItem, iid: '1' },
        { ...validItem, iid: true },
        { ...validItem, itemName: '' },
        { ...validItem, itemName: null },
        { ...validItem, categoryName: '' },
        { ...validItem, categoryName: null }
    ])('rejects invalid catalog item: %j', async (item) => {
        mockRequest.mockResolvedValue({ items: [item] })

        await expect(loadWishlistCatalog()).rejects.toThrow(
            'The catalog contains invalid item data.'
        )
    })

    it('rejects duplicate item IDs', async () => {
        mockRequest.mockResolvedValue({
            items: [
                validItem,
                { ...validItem, itemName: 'Different Coat' }
            ]
        })

        await expect(loadWishlistCatalog()).rejects.toThrow(
            'The catalog contains duplicate item IDs.'
        )
    })

    it('propagates catalog API errors', async () => {
        mockRequest.mockRejectedValue(
            new Error('Catalog unavailable')
        )

        await expect(loadWishlistCatalog()).rejects.toThrow(
            'Catalog unavailable'
        )
    })
})

describe('searchWishlist', () => {
    it('returns matching donation centers', async () => {
        mockRequest.mockResolvedValue({
            donationCenters: [validCenter]
        })

        expect(await searchWishlist(1)).toEqual([validCenter])

        expect(mockRequest).toHaveBeenCalledWith(
            '/searchDonationCentersByWishlist',
            { iid: 1 }
        )
    })

    it('accepts an empty search result', async () => {
        mockRequest.mockResolvedValue({
            donationCenters: []
        })

        expect(await searchWishlist(1)).toEqual([])
    })

    // Invalid IDs must never trigger an API request.
    it.each([
        0,
        -1,
        1.5,
        NaN,
        Infinity,
        Number.MAX_SAFE_INTEGER + 1
    ])('rejects invalid search ID: %s', async (iid) => {
        await expect(searchWishlist(iid)).rejects.toThrow(
            'Choose a valid item to search for.'
        )

        expect(mockRequest).not.toHaveBeenCalled()
    })

    // Reject malformed search response structures.
    it.each([
        null,
        {},
        { donationCenters: null },
        { donationCenters: 'invalid' },
        { donationCenters: {} }
    ])('rejects malformed search response: %j', async (payload) => {
        mockRequest.mockResolvedValue(payload)

        await expect(searchWishlist(1)).rejects.toThrow(
            'The server returned invalid search results.'
        )
    })

    // Reject malformed donation center records.
    it.each([
        null,
        { ...validCenter, name: '' },
        { ...validCenter, name: null },
        { ...validCenter, address: '' },
        { ...validCenter, address: null },
        { ...validCenter, address: 123 }
    ])('rejects invalid donation center: %j', async (center) => {
        mockRequest.mockResolvedValue({
            donationCenters: [center]
        })

        await expect(searchWishlist(1)).rejects.toThrow(
            'The search results contain invalid donation center data.'
        )
    })

    it('propagates search API errors', async () => {
        mockRequest.mockRejectedValue(
            new Error('Search unavailable')
        )

        await expect(searchWishlist(1)).rejects.toThrow(
            'Search unavailable'
        )
    })
})