import { donorRequest } from '../donorApi'
import type { DonationCenter } from './boundary'

// Expected response from the Map by ZIP API.
export type MapResponse = {
    zipCode: string
    location: {
        latitude: number
        longitude: number
        city: string
        state: string
    }
    donationCenters: DonationCenter[]
}

// Ensures an unknown value is a usable object.
function isRecord(
    value: unknown
): value is Record<string, unknown> {
    return (
        value !== null &&
        typeof value === 'object' &&
        !Array.isArray(value)
    )
}

// Validates nonempty text fields.
function validText(value: unknown): value is string {
    return (
        typeof value === 'string' &&
        value.trim() !== ''
    )
}

// Validates geographic coordinates before rendering the map.
function validCoordinates(
    latitude: unknown,
    longitude: unknown
): boolean {
    return (
        typeof latitude === 'number' &&
        typeof longitude === 'number' &&
        Number.isFinite(latitude) &&
        Number.isFinite(longitude) &&
        latitude >= -90 &&
        latitude <= 90 &&
        longitude >= -180 &&
        longitude <= 180
    )
}

// Validates a donation center returned by the server.
function isDonationCenter(
    value: unknown
): value is DonationCenter {
    return (
        isRecord(value) &&
        validText(value.name) &&
        validText(value.address) &&
        validCoordinates(
            value.latitude,
            value.longitude
        ) &&
        typeof value.distanceMiles === 'number' &&
        Number.isFinite(value.distanceMiles) &&
        value.distanceMiles >= 0
    )
}

// Validates the complete response before passing it to Leaflet.
export function parseMapResponse(
    payload: unknown,
    expectedZipCode: string
): MapResponse {
    if (!isRecord(payload)) {
        throw new Error(
            'The server returned an invalid map response.'
        )
    }

    // Supports the currently deployed backend, which
    // returns status 200 even when a request fails.
    if ('error' in payload) {
        throw new Error(
            validText(payload.error)
                ? payload.error
                : 'Unable to find donation centers.'
        )
    }

    if (
        typeof payload.zipCode !== 'string' ||
        payload.zipCode !== expectedZipCode ||
        !isRecord(payload.location)
    ) {
        throw new Error(
            'The server returned invalid ZIP location information.'
        )
    }

    const location = payload.location

    if (
        typeof location.latitude !== 'number' ||
        typeof location.longitude !== 'number' ||
        !validCoordinates(
            location.latitude,
            location.longitude
        ) ||
        !validText(location.city) ||
        !validText(location.state)
    ) {
        throw new Error(
            'The server returned invalid location information.'
        )
    }

    if (
        !Array.isArray(payload.donationCenters) ||
        !payload.donationCenters.every(isDonationCenter)
    ) {
        throw new Error(
            'The server returned invalid donation center information.'
        )
    }

    return {
        zipCode: payload.zipCode,
        location: {
            latitude: location.latitude,
            longitude: location.longitude,
            city: location.city,
            state: location.state
        },
        donationCenters: payload.donationCenters
    }
}

// Searches for donation centers using the shared API helper.
export async function searchDonationCentersByZip(
    zipCode: string
): Promise<MapResponse> {
    const normalizedZip = zipCode.trim()

    if (!/^\d{5}$/.test(normalizedZip)) {
        throw new Error(
            'Please enter a valid five-digit ZIP code.'
        )
    }

    const payload = await donorRequest(
        '/mapDonationCenters',
        { zipCode: normalizedZip }
    )

    return parseMapResponse(payload, normalizedZip)
}