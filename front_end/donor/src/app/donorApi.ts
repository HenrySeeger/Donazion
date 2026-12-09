import { awsInstance } from './AWS'

// Handles both wrapped Lambda responses and direct API responses.
export async function donorRequest(
    endpoint: string,
    request: object = {}
): Promise<unknown> {
    const response = await awsInstance.post(endpoint, request, {
        validateStatus: () => true
    })

    const data = response.data

    // Reject invalid response structures.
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

    // Validate both HTTP and Lambda status codes.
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

    // Ensure the returned payload is an object.
    if (payload == null || typeof payload !== 'object') {
        throw new Error('The server returned an invalid response.')
    }

    return payload
}