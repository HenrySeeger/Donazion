import { pool } from "./connection.mjs";
import zipcodes from "zipcodes";

// Allows the frontend to access the API.
const headers = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type,Authorization",
    "Access-Control-Allow-Methods": "POST,OPTIONS"
};

// Distinguishes invalid requests from unexpected server errors.
class RequestError extends Error {}

// Creates a consistent Lambda response.
function respond(statusCode, body) {
    return {
        statusCode,
        headers,
        body: JSON.stringify(body)
    };
}

// Checks whether coordinates are within geographic bounds.
export function validCoordinates(latitude, longitude) {
    return (
        Number.isFinite(latitude) &&
        Number.isFinite(longitude) &&
        latitude >= -90 &&
        latitude <= 90 &&
        longitude >= -180 &&
        longitude <= 180
    );
}

// Calculates the straight-line distance in miles.
export function calculateDistance(lat1, lon1, lat2, lon2) {
    const earthRadius = 3958.8;

    const toRadians = degrees => degrees * Math.PI / 180;

    const latitudeDifference = toRadians(lat2 - lat1);
    const longitudeDifference = toRadians(lon2 - lon1);

    const a =
        Math.sin(latitudeDifference / 2) ** 2 +
        Math.cos(toRadians(lat1)) *
        Math.cos(toRadians(lat2)) *
        Math.sin(longitudeDifference / 2) ** 2;

    // Prevents floating-point rounding errors.
    const bounded = Math.max(0, Math.min(1, a));

    const c = 2 * Math.atan2(
        Math.sqrt(bounded),
        Math.sqrt(1 - bounded)
    );

    return earthRadius * c;
}

// Reads both proxy and non-proxy API Gateway requests.
function parseRequest(event) {
    if (event == null || typeof event !== "object") {
        throw new RequestError("Invalid request data.");
    }

    let requestData = event;

    if ("body" in event) {
        if (typeof event.body === "string") {
            try {
                requestData = JSON.parse(event.body);
            } catch {
                throw new RequestError("Invalid JSON format.");
            }
        } else {
            requestData = event.body;
        }
    }

    if (
        requestData == null ||
        typeof requestData !== "object" ||
        Array.isArray(requestData)
    ) {
        throw new RequestError("Invalid request data.");
    }

    if (
        typeof requestData.zipCode !== "string" ||
        !/^\d{5}$/.test(requestData.zipCode.trim())
    ) {
        throw new RequestError(
            "A valid five-digit ZIP code is required."
        );
    }

    return requestData.zipCode.trim();
}

// Accepts MySQL decimal strings and numeric coordinates.
function parseCoordinate(value) {
    if (typeof value === "number") {
        return value;
    }

    if (
        typeof value === "string" &&
        value.trim() !== ""
    ) {
        return Number(value);
    }

    return NaN;
}

// Uses an injectable database connection for automated testing.
export async function mapDonationCenters(db, event) {
    try {
        const zipCode = parseRequest(event);

        // Looks up the geographic location of the ZIP code.
        const zipLocation = zipcodes.lookup(zipCode);

        if (!zipLocation) {
            throw new RequestError(
                "ZIP code could not be found."
            );
        }

        if (!validCoordinates(
            zipLocation.latitude,
            zipLocation.longitude
        )) {
            throw new Error("Invalid ZIP location coordinates.");
        }

        // Retrieves active centers with available coordinates.
        const [rows] = await db.execute(`
            SELECT
                name,
                address,
                latitude,
                longitude
            FROM donation_centers
            WHERE is_active = 1
                AND latitude IS NOT NULL
                AND longitude IS NOT NULL
        `);

        const donationCenters = [];
        const seen = new Set();

        for (const center of rows) {
            const latitude = parseCoordinate(center.latitude);
            const longitude = parseCoordinate(center.longitude);

            // Skip invalid records rather than breaking the map.
            if (
                typeof center.name !== "string" ||
                center.name.trim() === "" ||
                typeof center.address !== "string" ||
                center.address.trim() === "" ||
                !validCoordinates(latitude, longitude)
            ) {
                continue;
            }

            // Prevent identical centers from appearing twice.
            const key = JSON.stringify([
                center.name,
                center.address,
                latitude,
                longitude
            ]);

            if (seen.has(key)) {
                continue;
            }

            seen.add(key);

            donationCenters.push({
                name: center.name,
                address: center.address,
                latitude,
                longitude,
                distanceMiles: Number(
                    calculateDistance(
                        zipLocation.latitude,
                        zipLocation.longitude,
                        latitude,
                        longitude
                    ).toFixed(2)
                )
            });
        }

        // Preserves the existing nearest-first ordering.
        donationCenters.sort(
            (a, b) => a.distanceMiles - b.distanceMiles
        );

        return respond(200, {
            zipCode,
            location: {
                latitude: zipLocation.latitude,
                longitude: zipLocation.longitude,
                city: zipLocation.city,
                state: zipLocation.state
            },
            donationCenters
        });

    } catch (error) {
        // Return understandable validation errors.
        if (error instanceof RequestError) {
            return respond(400, {
                error: error.message
            });
        }

        // Log unexpected errors without exposing internal details.
        console.error("Unable to map donation centers:", error);

        return respond(500, {
            error: "Unable to retrieve donation centers. Please try again."
        });
    }
}

// Production Lambda entry point.
export const handler = async (event) => {
    return mapDonationCenters(pool, event);
};