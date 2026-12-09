import { getSecret } from "./secrets.mjs"
import { createHmac } from "node:crypto"
import { pool } from "./connection.mjs"
import jwt from "jsonwebtoken"

export const handler = async (event) => {
  const loginRequired = {
    statusCode: 401,
    body: JSON.stringify({
      error: "Log in with an active donation center account"
    })
  }

  const authorization =

    event.headers?.authorization ?? event.headers?.Authorization
  const token = /^Bearer\s+(\S+)$/i.exec(authorization ?? "")?.[1]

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

    if (typeof claims.sub !== "string" || !claims.sub) return loginRequired

    const [result] = await pool.execute(
      `UPDATE donation_centers
      SET is_active = 0
      Where username = ? and is_active = 1`,
      [claims.sub]
    )

    if (result.affectedRows !== 1) return loginRequired

    return {
      statusCode: 200,
      body: JSON.stringify({
        active: false,
        message: "Donation center registration deactivated"
      })
    }
  } catch {
    return {
      statusCode:500,
      body: JSON.stringify({error: "Could not remove donation center"})
    }
  }
}
