import mysql from 'mysql2'
import { getSecret } from "./secrets.mjs"
import { createHmac } from "node:crypto"
import { pool } from "./connection.mjs"
import jwt from "jsonwebtoken"

// build http response api gateway
// headers identify json response and allow frontend to read it
const respond = (statusCode, data) => ({
  statusCode,
  headers: {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*"
  },
  body: JSON.stringify(data)
})

// verifies user logs in with a valid donation center
export const handler = async (event) => {
  const loginRequired = respond(
    400,
    {error: "Login with active donation center account"}
  )

  // forward heading (reused)
  const authorization =
    event.headers?.authorization ?? event.headers?.Authorization
    const token = /^Bearer\s+(\S+)$/i.exec(authorization ?? "")?.[1]
    if (!token) return loginRequired

  try {
    // reused (verifying signature, algorithm, audience, and expiration)

    const audience = "donazion:donation-center"
    const secret = createHmac("sha256", await getSecret("/donazion/prod/JWT_SECRET")).update(audience).digest("hex")
    
    let claims
    try {

      claims = jwt.verify(token, secret, { algorithms: ["HS256"], audience })
      } catch {
        return loginRequired
      }

    // login has center's username in the token's subject
    if (typeof claims.sub !== "string" || !claims.sub)
      return loginRequired

    // Find active center via its username
    // LEFT JOIN keeps center with no donations in the result
    // COUNT counts matched items
    // CALESCE gives empty sum of 0

    // if duplicate centername, skip result

    const [rows] = await pool.execute(
      `SELECT COUNT(di.donation_center_name) AS inventoryCount,
        COALESCE(SUM(di.value), 0) AS inventoryValue
      FROM donation_centers dc
      LEFT JOIN donated_items di ON di.donation_center_name = dc.name
      WHERE dc.username = ? AND dc.is_active = 1 AND dc.name IS NOT NULL
        AND NOT EXISTS (
          SELECT 1
          FROM donation_centers other
          WHERE other.name = dc.name AND other.username <> dc.username
        )
      GROUP BY dc.username, dc.name`,
      [claims.sub]
    )

    // request resolves only one center
    if (rows.length !== 1) return loginRequired
    // no result means account is missing, inactive
    // valid center with no donations gets a row with 0 totals
    const totals = rows[0]
    if (!totals) {
      return respond(400, {
        error: "dashboard unavilable for this donation center"
      })
    }

    // mysql returns values as strings, sends to front end
    return respond (200, {
      inventoryCount: Number(totals.inventoryCount),
      inventoryValue: Number(totals.inventoryValue)
    })
  } catch {
    // unexpected failure error
    return respond(
      500,
      {error: "could not load dashboard"})

    }
  }