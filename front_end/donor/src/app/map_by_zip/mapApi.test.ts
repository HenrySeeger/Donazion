import { describe, it, expect, vi, beforeEach } from 'vitest'
import { donorRequest } from '../donorApi'
import {
    parseMapResponse,
    searchDonationCentersByZip
} from './mapApi'

// Prevent tests from making real API requests.
vi.mock('../donorApi', () => ({
    donorRequest: vi.fn()
}))

const request = vi.mocked(donorRequest)

// Creates a valid sample donation center.
function sampleCenter() {
    return {
        name: 'Test Center',
        address: '100 Institute Road',
        latitude: 42.2746,
        longitude: -71.8063,
        distanceMiles: 1.23
    }
}

// Creates a valid sample API response.
function sampleResponse() {
    return {
        zipCode: '01609',
        location: {
            latitude: 42.2826,
            longitude: -71.8277,
            city: 'Worcester',
            state: 'MA'
        },
        donationCenters: [sampleCenter()]
    }
}

describe('Map by ZIP API', () => {
    beforeEach(() => {
        vi.resetAllMocks()
    })

    // Successful responses.

    it('accepts a valid map response', () => {
        const payload = sampleResponse()

        expect(
            parseMapResponse(payload, '01609')
        ).toEqual(payload)
    })

    it('accepts an empty donation center list', () => {
        const payload = {
            ...sampleResponse(),
            donationCenters: []
        }

        expect(
            parseMapResponse(payload, '01609').donationCenters
        ).toEqual([])
    })

    it('preserves donation center ordering', () => {
        const payload = {
            ...sampleResponse(),
            donationCenters: [
                sampleCenter(),
                {
                    ...sampleCenter(),
                    name: 'Far Center',
                    distanceMiles: 50
                }
            ]
        }

        const result = parseMapResponse(payload, '01609')

        expect(result.donationCenters[0].name)
            .toBe('Test Center')

        expect(result.donationCenters[1].name)
            .toBe('Far Center')
    })

    it('accepts zero distance', () => {
        const payload = {
            ...sampleResponse(),
            donationCenters: [
                { ...sampleCenter(), distanceMiles: 0 }
            ]
        }

        expect(
            parseMapResponse(payload, '01609')
                .donationCenters[0].distanceMiles
        ).toBe(0)
    })

    // Invalid response structures.

    it.each([
        null,
        undefined,
        [],
        'invalid',
        123
    ])('rejects invalid response: %s', payload => {
        expect(() =>
            parseMapResponse(payload, '01609')
        ).toThrow()
    })

    it('handles legacy backend error responses', () => {
        expect(() =>
            parseMapResponse({
                error: 'ZIP code could not be found.'
            }, '01609')
        ).toThrow('ZIP code could not be found.')
    })

    it('handles malformed error messages', () => {
        expect(() =>
            parseMapResponse({
                error: null
            }, '01609')
        ).toThrow('Unable to find donation centers.')
    })

    it('rejects a mismatched ZIP code', () => {
        expect(() =>
            parseMapResponse(sampleResponse(), '90210')
        ).toThrow()
    })

    it('rejects a missing ZIP code', () => {
        expect(() =>
            parseMapResponse({
                ...sampleResponse(),
                zipCode: undefined
            }, '01609')
        ).toThrow()
    })

    it('rejects missing location information', () => {
        expect(() =>
            parseMapResponse({
                ...sampleResponse(),
                location: null
            }, '01609')
        ).toThrow()
    })

    // Invalid search location information.

    it.each([
        { latitude: 91 },
        { latitude: -91 },
        { latitude: NaN },
        { latitude: '42' },
        { longitude: 181 },
        { longitude: -181 },
        { longitude: Infinity },
        { longitude: null },
        { city: '' },
        { state: '' }
    ])('rejects invalid location: %j', overrides => {
        const payload = sampleResponse()

        expect(() =>
            parseMapResponse({
                ...payload,
                location: {
                    ...payload.location,
                    ...overrides
                }
            }, '01609')
        ).toThrow()
    })

    // Invalid donation center information.

    it('rejects a missing donation center list', () => {
        expect(() =>
            parseMapResponse({
                ...sampleResponse(),
                donationCenters: undefined
            }, '01609')
        ).toThrow()
    })

    it('rejects a non-array donation center list', () => {
        expect(() =>
            parseMapResponse({
                ...sampleResponse(),
                donationCenters: {}
            }, '01609')
        ).toThrow()
    })

    it.each([
        { name: '' },
        { name: null },
        { address: '' },
        { address: null },
        { latitude: 100 },
        { latitude: NaN },
        { longitude: -200 },
        { longitude: Infinity },
        { distanceMiles: -1 },
        { distanceMiles: NaN },
        { distanceMiles: Infinity },
        { distanceMiles: '10' }
    ])('rejects invalid donation center: %j', overrides => {
        expect(() =>
            parseMapResponse({
                ...sampleResponse(),
                donationCenters: [
                    { ...sampleCenter(), ...overrides }
                ]
            }, '01609')
        ).toThrow()
    })

    // API request behavior.

    it('calls the correct API endpoint', async () => {
        request.mockResolvedValue(sampleResponse())

        await searchDonationCentersByZip('01609')

        expect(request).toHaveBeenCalledWith(
            '/mapDonationCenters',
            { zipCode: '01609' }
        )
    })

    it('trims ZIP code whitespace', async () => {
        request.mockResolvedValue(sampleResponse())

        await searchDonationCentersByZip(' 01609 ')

        expect(request).toHaveBeenCalledWith(
            '/mapDonationCenters',
            { zipCode: '01609' }
        )
    })

    it('preserves leading zeros', async () => {
        request.mockResolvedValue(sampleResponse())

        const result =
            await searchDonationCentersByZip('01609')

        expect(result.zipCode).toBe('01609')
    })

    it.each([
        '',
        'abcde',
        '1234',
        '123456',
        '12a45'
    ])('rejects invalid ZIP without API call: %s', async zip => {
        await expect(
            searchDonationCentersByZip(zip)
        ).rejects.toThrow('Please enter a valid five-digit ZIP code.')

        expect(request).not.toHaveBeenCalled()
    })

    it('propagates server errors', async () => {
        request.mockRejectedValue(
            new Error('Unable to retrieve donation centers.')
        )

        await expect(
            searchDonationCentersByZip('01609')
        ).rejects.toThrow('Unable to retrieve donation centers.')
    })

    it('propagates network errors', async () => {
        request.mockRejectedValue(
            new Error('Network Error')
        )

        await expect(
            searchDonationCentersByZip('01609')
        ).rejects.toThrow('Network Error')
    })

    it('rejects malformed successful responses', async () => {
        request.mockResolvedValue({})

        await expect(
            searchDonationCentersByZip('01609')
        ).rejects.toThrow()
    })
})