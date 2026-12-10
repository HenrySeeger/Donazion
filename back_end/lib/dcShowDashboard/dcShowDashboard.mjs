import { createHmac } from "node:crypto";
import jwt from "jsonwebtoken";
import { getSecret } from "./secrets.mjs";
import { pool } from "./connection.mjs";

// Builds a JSON response for API Gateway.
const respond = (statusCode, data) => ({
    statusCode,
    headers: {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": "*"
    },
    body: JSON.stringify(data)
});

// Calculates inventory totals for the authenticated donation center.
const QUERY = `
    SELECT
        COUNT(di.donation_center_name) AS inventoryCount,
        COALESCE(SUM(di.value), 0) AS inventoryValue
    FROM donation_centers dc
    LEFT JOIN donated_items di
        ON di.donation_center_name = dc.name
    WHERE dc.username = ?
        AND dc.is_active = 1
        AND dc.name IS NOT NULL
        AND NOT EXISTS (
            SELECT 1
            FROM donation_centers other
            WHERE other.name = dc.name
                AND other.username <> dc.username
        )
    GROUP BY dc.username, dc.name
`;

// Returns dashboard totals for an active donation center.
export const handler = async (event) => {

    const loginRequired = respond(401, {
        error: "Login with active donation center account"
    });

    // Extracts the bearer token from the authorization header.
    const authorization =
        event.headers?.authorization ??
        event.headers?.Authorization;

    const token =
        typeof authorization === "string"
            ? /^Bearer\s+(\S+)$/i.exec(authorization)?.[1]
            : undefined;

    if (!token) {
        return loginRequired;
    }

    try {
        // Uses the donation center-specific signing secret.
        const audience = "donazion:donation-center";

        const secret = createHmac(
            "sha256",
            await getSecret("/donazion/prod/JWT_SECRET")
        ).update(audience).digest("hex");

        let claims;

        try {
            claims = jwt.verify(token, secret, {
                algorithms: ["HS256"],
                audience
            });
        } catch {
            return loginRequired;
        }

        // Requires an authenticated donation center username.
        if (
            typeof claims.sub !== "string" ||
            claims.sub.trim() === ""
        ) {
            return loginRequired;
        }

        // Retrieves totals for exactly one active donation center.
        const [rows] = await pool.execute(
            QUERY,
            [claims.sub]
        );

        if (rows.length !== 1) {
            return loginRequired;
        }

        const totals = rows[0];

        // MySQL may return aggregate values as strings.
        const inventoryCount = Number(totals.inventoryCount);
        const inventoryValue = Number(totals.inventoryValue);

        // Rejects invalid totals before returning them.
        if (
            totals.inventoryCount == null ||
            totals.inventoryValue == null ||
            !Number.isSafeInteger(inventoryCount) ||
            inventoryCount < 0 ||
            !Number.isFinite(inventoryValue) ||
            inventoryValue < 0
        ) {
            throw new Error("Invalid dashboard totals");
        }

        return respond(200, {
            inventoryCount,
            inventoryValue
        });

    } catch (error) {

        // Logs diagnostic information without returning it to users.
        console.error(
            "Could not load donation center dashboard:",
            error
        );

        return respond(500, {
            error: "Could not load dashboard"
        });
    }
};