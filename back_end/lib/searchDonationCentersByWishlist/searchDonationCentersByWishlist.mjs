import { pool } from "./connection.mjs";

// Finds active donation centers that have the selected wishlist item.
const QUERY = `
    SELECT DISTINCT
        dc.name,
        dc.address
    FROM wishlist w
    JOIN donation_centers dc
        ON dc.name = w.donation_center_name
    WHERE w.IID = ? AND dc.is_active = 1
    ORDER BY dc.name
`;

// Accepts an injected database connection for automated testing.
export async function searchDonationCenters(db, event) {
    let requestData;

    // Supports direct requests and API Gateway request bodies.
    try {
        requestData = typeof event?.body === "string"
            ? JSON.parse(event.body)
            : event?.body ?? event;
    } catch {
        return {
            statusCode: 400,
            body: JSON.stringify({
                error: "Invalid JSON request."
            })
        };
    }

    const wishListItemID = requestData?.iid;

    // Rejects strings, booleans, arrays, decimals,
    // negative numbers, and unsafe integers.
    if (
        !Number.isSafeInteger(wishListItemID) ||
        wishListItemID <= 0
    ) {
        return {
            statusCode: 400,
            body: JSON.stringify({
                error: "A positive integer item id (iid) is required."
            })
        };
    }

    try {
        // Uses a parameterized query to prevent SQL injection.
        const [donationCenters] = await db.execute(
            QUERY,
            [wishListItemID]
        );

        return {
            statusCode: 200,
            body: JSON.stringify({
                donationCenters
            })
        };
    } catch (error) {
        // Logs internal errors without exposing database details.
        console.error("Wishlist search failed:", error);

        return {
            statusCode: 500,
            body: JSON.stringify({
                error: "Unable to search donation centers."
            })
        };
    }
}

// Production Lambda handler uses the shared database pool.
export const handler = async (event) => {
    return searchDonationCenters(pool, event);
};