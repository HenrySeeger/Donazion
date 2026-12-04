import { pool } from "./connection.mjs";
import { getSecret } from "./secrets.mjs";
import { verifyToken, setJwtSecret } from "./tokens.mjs";

// Verifies that the request comes from an authenticated organization.
export async function authenticateOrganization(event) {

    const authorization = Object.entries(event.headers || {})
        .find(([key]) => key.toLowerCase() === "authorization")?.[1];

    // Requires a Bearer token.
    if (typeof authorization !== "string" ||
        !authorization.startsWith("Bearer ")) {
        return null;
    }

    // Retrieves the JWT signing secret.
    const secret = await getSecret("/donazion/prod/JWT_SECRET");
    setJwtSecret(secret);

    let decoded;

    // Verifies the authentication token.
    try {
        decoded = verifyToken(authorization.slice(7));
    } catch {
        return null;
    }

    // Retrieves the organization's current token version.
    const [rows] = await pool.execute(
        "SELECT token_version FROM organizations WHERE org_id = ?",
        [decoded.orgID]
    );

    // Rejects invalid or outdated authentication tokens.
    if (rows.length !== 1 ||
        Number(rows[0].token_version) !== decoded.tokenVersion) {
        return null;
    }

    return decoded;
}

// Creates a standardized API response.
export function respond(statusCode, data) {
    return {
        statusCode,
        headers: {
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Headers": "Content-Type,Authorization",
            "Access-Control-Allow-Methods": "POST,OPTIONS",
            "Content-Type": "application/json"
        },
        body: JSON.stringify(data)
    };
}

// Parses the incoming request body.
export function parseBody(event) {
    if (typeof event.body === "string") {
        return JSON.parse(event.body);
    }

    return event.body || event;
}
