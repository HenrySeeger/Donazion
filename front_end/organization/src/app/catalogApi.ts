import { awsInstance } from "./AWS";

// Sends a catalog request and checks the response.
export async function catalogRequest<T>(
    endpoint: string,
    payload: object = {}
): Promise<T> {

    const token = sessionStorage.getItem("organizationToken");

    if (!token) {
        throw new Error("Please log in again.");
    }

    const response = await awsInstance.post(
        endpoint,
        payload,
        {
            headers: {
                Authorization: `Bearer ${token}`
            },
            validateStatus: () => true
        }
    );

    const data = response.data;

    const result = typeof data?.body === "string"
        ? JSON.parse(data.body)
        : data?.body ?? data;

    const statusCode = Number(
        data?.statusCode ?? response.status
    );

    // Handles expired authentication.
    if (statusCode === 401 || response.status === 401) {

        sessionStorage.removeItem("organizationToken");

        throw new Error(
            "Your session has expired. Please log in again."
        );
    }

    // Handles unsuccessful requests.
    if (response.status < 200 ||
        response.status >= 300 ||
        statusCode < 200 ||
        statusCode >= 300) {

        throw new Error(
            result?.message || "Catalog request failed."
        );
    }

    return result as T;
}