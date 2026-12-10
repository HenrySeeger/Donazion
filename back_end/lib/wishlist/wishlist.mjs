import { createHmac } from "node:crypto"
import jwt from "jsonwebtoken"
import { pool } from "./connection.mjs"
import { getSecret } from "./secrets.mjs"

// build jason response for api gateway to send to browser
const respond = (statusCode, data) => ({
  statusCode,
  headers: {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*"
  },
  body: JSON.stringify(data)
})

//use helper so authentication errors include headers
export const handler = async (event= {}) => {
  const loginRequired = respond(
    401, {
    error: "Log in with an active donation center account"
    })

    //reused token code
  const authorization =
    event.headers?.authorization ?? event.headers?.Authorization
  const token =
    typeof authorization === "string"
        ? /^Bearer\s+(\S+)$/i.exec(authorization)?.[1]
        : undefined;

  if (!token) return loginRequired

  try {
    
    const audience = "donazion:donation-center"

    const secret = createHmac("sha256", await getSecret("/donazion/prod/JWT_SECRET"))
      .update(audience)
      .digest("hex")

    let claims
    try {
      claims = jwt.verify(token, secret, { algorithms: ["HS256"], audience})
    } catch {
      return loginRequired
    }

   if (typeof claims.sub !== "string" || !claims.sub.trim()) {
    return loginRequired;
}

    // find active center using username
    // wishlist entries use the center name, exlude shared names
    // start from the center and use LEFT JOIN so empty wishlist returns a row
    // inner catelog join matches what add and remove return

    const [rows] = await pool.execute(
      `SELECT w.IID AS categoryItemID,
      ci.item_name AS name,
      c.category_name AS category
      FROM donation_centers dc
      LEFT JOIN (
      wishlist w
      JOIN category_items ci ON ci.IID = w.IID
      ) ON w.donation_center_name = dc.name
      LEFT JOIN categories c ON c.CID = ci.CID
      WHERE dc.username = ?
        AND dc.is_active = 1
        AND dc.name IS NOT NULL
        AND NOT EXISTS (
        SELECT 1
        FROM donation_centers other
        WHERE other.name = dc.name AND other.username <> dc.username)
        ORDER BY ci.item_name, w.IID`,
      [claims.sub]
    )

    // no eligible center
    if (rows.length === 0) return loginRequired

    // skip placeholder row for an empty wishlist
    //send ids as numbers
    const wishlist = rows.filter(row => row.categoryItemID !== null).map(row => ({ ...row, categoryItemID: Number(row.categoryItemID)}))

    return respond(
      200, { wishlist })
  } catch (error) {
    console.error("Could not load wishlist:", error)
    return respond(
      500, { error: "Could not load wishlist"})
  }
}
