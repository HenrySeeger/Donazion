import { donorRequest } from '../donorApi'
import type { DonationCenter } from './boundary'

// Validates a donation center returned by the API.
function isDonationCenter(
    value: unknown
): value is DonationCenter {
    if (
        value == null ||
        typeof value !== 'object' ||
        Array.isArray(value)
    ) {
        return false
    }

    const center = value as Record<string, unknown>

    return (
        typeof center.name === 'string' &&
        center.name.trim() !== '' &&
        typeof center.address === 'string' &&
        center.address.trim() !== ''
    )
}

// Loads and validates the registered donation centers.
export async function listDonationCenters():
    Promise<DonationCenter[]> {

    const payload = await donorRequest(
        '/listDonationCenters'
    )

    if (
        !Array.isArray(payload) ||
        !payload.every(isDonationCenter)
    ) {
        throw new Error(
            'The server returned invalid donation center information.'
        )
    }

    return payload
}