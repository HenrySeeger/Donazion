import { beforeEach, describe, expect, it, vi } from 'vitest'
import { awsInstance } from '../AWS'
import {
    boxRequest,
    loadCatalogItems,
    completeBoxDonation
} from './boxApi'

// Mock AWS so no requests reach the live database.
vi.mock('../AWS', () => ({
    awsInstance: {
        post: vi.fn()
    }
}))

const mockPost = vi.mocked(awsInstance.post)

beforeEach(() => {
    mockPost.mockReset()
})

describe('boxRequest', () => {

    it('accepts a successful wrapped response', async () => {
        mockPost.mockResolvedValue({
            status: 200,
            data: {
                statusCode: 200,
                body: JSON.stringify({ items: [] })
            }
        })

        await expect(boxRequest('/test'))
            .resolves.toEqual({ items: [] })
    })

    it('accepts a direct JSON response', async () => {
        mockPost.mockResolvedValue({
            status: 200,
            data: { items: [] }
        })

        await expect(boxRequest('/test'))
            .resolves.toEqual({ items: [] })
    })

    it('accepts a wrapped object response', async () => {
        mockPost.mockResolvedValue({
            status: 200,
            data: {
                statusCode: 200,
                body: { items: [] }
            }
        })

        await expect(boxRequest('/test'))
            .resolves.toEqual({ items: [] })
    })

    it('rejects malformed JSON', async () => {
        mockPost.mockResolvedValue({
            status: 200,
            data: {
                statusCode: 200,
                body: 'invalid JSON'
            }
        })

        await expect(boxRequest('/test'))
            .rejects.toThrow('malformed JSON')
    })

    it('rejects an invalid response', async () => {
        mockPost.mockResolvedValue({
            status: 200,
            data: null
        })

        await expect(boxRequest('/test'))
            .rejects.toThrow('invalid response')
    })

    it('rejects a Lambda error inside HTTP 200', async () => {
        mockPost.mockResolvedValue({
            status: 200,
            data: {
                statusCode: 400,
                body: JSON.stringify({
                    error: 'Invalid donation'
                })
            }
        })

        await expect(boxRequest('/test'))
            .rejects.toThrow('Invalid donation')
    })

    it('rejects an HTTP server error', async () => {
        mockPost.mockResolvedValue({
            status: 500,
            data: {
                error: 'Server unavailable'
            }
        })

        await expect(boxRequest('/test'))
            .rejects.toThrow('Server unavailable')
    })

    it('rejects an invalid status code', async () => {
        mockPost.mockResolvedValue({
            status: 200,
            data: {
                statusCode: 'invalid',
                body: JSON.stringify({ items: [] })
            }
        })

        await expect(boxRequest('/test'))
            .rejects.toThrow('Request failed')
    })

    it('propagates network failures', async () => {
        mockPost.mockRejectedValue(
            new Error('Network Error')
        )

        await expect(boxRequest('/test'))
            .rejects.toThrow('Network Error')
    })

    it('sends the correct endpoint and request', async () => {
        mockPost.mockResolvedValue({
            status: 200,
            data: { success: true }
        })

        await boxRequest('/test', { iid: 1 })

        expect(mockPost).toHaveBeenCalledWith(
            '/test',
            { iid: 1 },
            expect.objectContaining({
                validateStatus: expect.any(Function)
            })
        )
    })
})

describe('loadCatalogItems', () => {

    const validItem = {
        iid: 1,
        itemName: 'Winter Coat',
        categoryName: 'Clothing',
        lowerPriceValue: 10,
        upperPriceValue: 40
    }

    // Simulates a successful catalog API response.
    function mockCatalog(items: unknown) {
        mockPost.mockResolvedValue({
            status: 200,
            data: {
                statusCode: 200,
                body: JSON.stringify({ items })
            }
        })
    }

    it('loads valid catalog items', async () => {
        mockCatalog([validItem])

        await expect(loadCatalogItems())
            .resolves.toEqual([validItem])

        expect(mockPost).toHaveBeenCalledWith(
            '/listCategoryItems',
            {},
            expect.any(Object)
        )
    })

    it('accepts an empty catalog', async () => {
        mockCatalog([])

        await expect(loadCatalogItems())
            .resolves.toEqual([])
    })

    it('rejects a missing item list', async () => {
        mockPost.mockResolvedValue({
            status: 200,
            data: {}
        })

        await expect(loadCatalogItems())
            .rejects.toThrow('invalid item list')
    })

    it('rejects a non-array item list', async () => {
        mockCatalog('invalid')

        await expect(loadCatalogItems())
            .rejects.toThrow('invalid item list')
    })

    it('rejects duplicate item IDs', async () => {
        mockCatalog([
            validItem,
            { ...validItem, itemName: 'Another Coat' }
        ])

        await expect(loadCatalogItems())
            .rejects.toThrow('duplicate item IDs')
    })

    it('rejects invalid item IDs', async () => {
        mockCatalog([{ ...validItem, iid: -1 }])

        await expect(loadCatalogItems())
            .rejects.toThrow('invalid item data')
    })

    it('rejects empty item names', async () => {
        mockCatalog([{ ...validItem, itemName: '' }])

        await expect(loadCatalogItems())
            .rejects.toThrow('invalid item data')
    })

    it('rejects empty category names', async () => {
        mockCatalog([{ ...validItem, categoryName: '' }])

        await expect(loadCatalogItems())
            .rejects.toThrow('invalid item data')
    })

    it('rejects negative price bounds', async () => {
        mockCatalog([{ ...validItem, lowerPriceValue: -5 }])

        await expect(loadCatalogItems())
            .rejects.toThrow('invalid item data')
    })

    it('rejects inverted price ranges', async () => {
        mockCatalog([{ ...validItem, upperPriceValue: 5 }])

        await expect(loadCatalogItems())
            .rejects.toThrow('invalid item data')
    })

    it('rejects null catalog entries', async () => {
        mockCatalog([null])

        await expect(loadCatalogItems())
            .rejects.toThrow('invalid item data')
    })
})

describe('completeBoxDonation', () => {

    const request = {
        donationCenterName: 'Test Donation Center',
        items: [
            { iid: 1, value: 20 },
            { iid: 2, value: 15 }
        ]
    }

    const validConfirmation = {
        donationCenterName: 'Test Donation Center',
        itemCount: 2,
        totalValue: 35
    }

    // Simulates a successful donation API response.
    function mockConfirmation(confirmation: unknown) {
        mockPost.mockResolvedValue({
            status: 200,
            data: {
                statusCode: 200,
                body: JSON.stringify(confirmation)
            }
        })
    }

    it('accepts a valid donation confirmation', async () => {
        mockConfirmation(validConfirmation)

        await expect(completeBoxDonation(request))
            .resolves.toBeUndefined()
    })

    it('sends the correct endpoint and donation request', async () => {
        mockConfirmation(validConfirmation)

        await completeBoxDonation(request)

        expect(mockPost).toHaveBeenCalledWith(
            '/completeBoxDonation',
            request,
            expect.any(Object)
        )
    })

    it('rejects a missing confirmation', async () => {
        mockConfirmation({})

        await expect(completeBoxDonation(request))
            .rejects.toThrow('invalid donation confirmation')
    })

    it('rejects an incorrect donation center', async () => {
        mockConfirmation({
            ...validConfirmation,
            donationCenterName: 'Wrong Center'
        })

        await expect(completeBoxDonation(request))
            .rejects.toThrow('does not match')
    })

    it('rejects an incorrect item count', async () => {
        mockConfirmation({
            ...validConfirmation,
            itemCount: 1
        })

        await expect(completeBoxDonation(request))
            .rejects.toThrow('does not match')
    })

    it('rejects an incorrect total value', async () => {
        mockConfirmation({
            ...validConfirmation,
            totalValue: 50
        })

        await expect(completeBoxDonation(request))
            .rejects.toThrow('does not match')
    })

    it('rejects a non-numeric total value', async () => {
        mockConfirmation({
            ...validConfirmation,
            totalValue: '35'
        })

        await expect(completeBoxDonation(request))
            .rejects.toThrow('does not match')
    })

    it('rejects a null total value', async () => {
        mockConfirmation({
            ...validConfirmation,
            totalValue: null
        })

        await expect(completeBoxDonation(request))
            .rejects.toThrow('does not match')
    })

    it('rejects a backend donation failure', async () => {
        mockPost.mockResolvedValue({
            status: 200,
            data: {
                statusCode: 400,
                body: JSON.stringify({
                    error: 'The box is empty.'
                })
            }
        })

        await expect(completeBoxDonation(request))
            .rejects.toThrow('The box is empty.')
    })

    it('rejects a network failure during submission', async () => {
        mockPost.mockRejectedValue(
            new Error('Network Error')
        )

        await expect(completeBoxDonation(request))
            .rejects.toThrow('Network Error')
    })
})