import { describe, it, expect, vi, beforeEach } from 'vitest'
import { donorRequest } from '../donorApi'
import { listDonationCenters } from './centersApi'

// Prevent requests from reaching the live AWS backend.
vi.mock('../donorApi', () => ({
    donorRequest: vi.fn()
}))

const request = vi.mocked(donorRequest)

const validCenter = {
    name: 'Test Donation Center',
    address: '100 Institute Road'
}

describe('Donation center listing API', () => {
    beforeEach(() => {
        vi.resetAllMocks()
    })

    it('calls the correct API endpoint', async () => {
        request.mockResolvedValue([validCenter])

        await listDonationCenters()

        expect(request).toHaveBeenCalledWith(
            '/listDonationCenters'
        )
    })

    it('returns a valid donation center', async () => {
        request.mockResolvedValue([validCenter])

        expect(await listDonationCenters())
            .toEqual([validCenter])
    })

    it('returns multiple donation centers in order', async () => {
        const centers = [
            validCenter,
            {
                name: 'Second Center',
                address: '200 Institute Road'
            }
        ]

        request.mockResolvedValue(centers)

        expect(await listDonationCenters())
            .toEqual(centers)
    })

    it('accepts an empty donation center list', async () => {
        request.mockResolvedValue([])

        expect(await listDonationCenters())
            .toEqual([])
    })

    // Reject malformed API responses.
    it.each([
        null,
        undefined,
        {},
        'invalid',
        123
    ])('rejects invalid response: %s', async payload => {
        request.mockResolvedValue(payload)

        await expect(listDonationCenters())
            .rejects.toThrow(
                'The server returned invalid donation center information.'
            )
    })

    // Reject malformed donation center records.
    it.each([
        { name: '' },
        { name: '   ' },
        { name: null },
        { name: 123 },
        { name: undefined },
        { address: '' },
        { address: '   ' },
        { address: null },
        { address: 123 },
        { address: undefined }
    ])('rejects invalid center: %j', async overrides => {
        request.mockResolvedValue([
            { ...validCenter, ...overrides }
        ])

        await expect(listDonationCenters())
            .rejects.toThrow(
                'The server returned invalid donation center information.'
            )
    })

    it('rejects null donation center records', async () => {
        request.mockResolvedValue([null])

        await expect(listDonationCenters())
            .rejects.toThrow()
    })

    it('rejects array records', async () => {
        request.mockResolvedValue([[]])

        await expect(listDonationCenters())
            .rejects.toThrow()
    })

    it('rejects a mixture of valid and invalid centers', async () => {
        request.mockResolvedValue([
            validCenter,
            { name: '', address: '' }
        ])

        await expect(listDonationCenters())
            .rejects.toThrow()
    })

    it('propagates server errors', async () => {
        request.mockRejectedValue(
            new Error('Unable to load donation centers.')
        )

        await expect(listDonationCenters())
            .rejects.toThrow(
                'Unable to load donation centers.'
            )
    })

    it('propagates network errors', async () => {
        request.mockRejectedValue(
            new Error('Network Error')
        )

        await expect(listDonationCenters())
            .rejects.toThrow('Network Error')
    })
})