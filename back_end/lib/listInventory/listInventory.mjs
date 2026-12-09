import { createHmac } from "node:crypto"
import jwt from "jsonwebtoken"
import {pool } from "./connection.mjs"
import { getSecret } from './secrets.mjs'

// reuse build lambda block from previois use cases
const respond = (statusCode, data) => ({
  statusCode,
  headers: {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*"
  },
  body: JSON.stringify(data)
})

// reuse verifies user logs in with a valid donation center
export const handler = async (event = {}) => {
  const loginRequired = respond(
    401,
    {error: "Login with active donation center account"}
  )

  // forward heading (reused)
  const authorization =
    event.headers?.authorization ?? event.headers?.Authorization
  const token = /^Bearer\s+(\S+)$/i.exec(authorization ?? "")?.[1]

  if (!token) return loginRequired

  // use pafe 1 and 25 items per page
  const page = Number(event.queryStringParameters?.page ?? "1")
  const pageSize = Number(event.queryStringParameters?.pageSize ?? "25")

  // offset has mysql skip rows before returning page ( makes page 1 return 1-25, 
  // makes page 2 return 26-50, etc)
  const offset = (page - 1) * pageSize

  if (
    !Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 100 || !Number.isSafeInteger(offset)
  ) {
    return respond(
      400, {
        error: "Page must be a positive integer and page size must be between 1 and 100"
      }
    )
  }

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


    // next block process
  
    // name result of eligibility check
    // get center name
    // read donation centers
    // find active account for token username
    // require subquery to find no other accoutns with that nae
    // return a placeholder for each match
    // read table again using other alias
    // look for same name under different username

    // define rows for requested inventory page
    // choose which fields to read
    // mark each donation row 
    // return catelog item ID, item name
    // return value recorded for donation

    // start with center that passed the account check
    // find donation linked to center
    // loop up the catalog name and keep donation if no match exists
    // sort by item id and value
    // skip offset rows

    // pick fields returned to JavaScript
    //start with eligible center
    // attatch all rows on page, or one with null items
    // keep returned rows in page order
    // fill SQL placeholders

    const [rows] = await pool.execute(
      `WITH eligible_center AS (
        SELECT dc.name
        FROM donation_centers dc
        WHERE dc.username = ? AND dc.is_active = 1 
          AND NOT EXISTS (
            SELECT 1
            FROM donation_centers other
            WHERE other.name = dc.name AND other.username <> dc.username
          )
      ),
      inventory_page AS (
        SELECT
          1 AS hasItem,
          di.IID AS categoryItemID,
          ci.item_name AS itemName,
          di.value AS value
        FROM eligible_center ec
        JOIN donated_items di ON di.donation_center_name = ec.name
        LEFT JOIN category_items ci ON ci.IID = di.IID
        ORDER BY di.IID, di.value
        LIMIT ? OFFSET ?
      )
      SELECT ip.hasItem, ip.categoryItemID, ip.itemName, ip.value
      FROM eligible_center ec
      LEFT JOIN inventory_page ip ON TRUE
      ORDER BY ip.categoryItemID, ip.value`,
      [claims.sub, pageSize + 1, offset]
    )

    // no rows mean account is missing, inactive, or shares a name

    if (rows.length === 0) {
      return respond(400, {
        error: "Inventory unavailable for this center"
      })
    }

    // convert decimals to numbers and preserve null

    const items = rows.filter(row => row.hasItem ===1).map(row => (
      {categoryItemID: row.categoryItemID === null ? null : Number(row.categoryItemID),
      itemName: row.itemName,
      value: row.value === null ? null : Number(row.value)
      }))

    // Eligible center with no items gets empty array
    return respond(
      200, 
      { items: items.slice(0, pageSize),
      page, pageSize,
      hasNextPage: items.length > pageSize
    })
    } catch (error) {
      console.error("Could not load inventory:", error)
      return respond(500, {error: "Could not load inventory"})
    }
}