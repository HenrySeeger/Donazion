import { createHmac } from "node:crypto"
import { pool } from "./connection.mjs"
//import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { getSecret } from "./secrets.mjs"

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
    400,
    {error: "Login with active donation center account"}
  )

  // forward heading (reused)
  const authorization =
    event.headers?.authorization ?? event.headers?.Authorization
  const token = /^Bearer\s+(\S+)$/i.exec(authorization ?? "")?.[1]
  if (!token) return loginRequired

  // api gateway passes JSON request body as a string
  let body
  try {
    body = JSON.parse(event.body?? "")
  } catch {
    return respond(400, {error: "request body must be valid JSON"})
  }

  // frontend sends ID of the catalog selected by the center
  const itemID = body?.categoryItemID
  if (!Number.isSafeInteger(itemID) || itemID <= 0) {
    return respond(
      400, 
      { error: "categoryItemID must be a postive integer"})
  }

  // keep connection availible to catch
  let connection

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


    const addItem = async (connection, username, itemID) => {
      // find active center by username
      // wishlist entries use center name, reject name that is shared by more than one account
      // lock center row so two add requests check for duplicates 
      const [centers] = await connection.execute(
      `SELECT dc.name
        FROM donation_centers dc
        WHERE dc.username = ? AND dc.is_active = 1 AND dc.name IS NOT NULL
          AND NOT EXISTS (
            SELECT 1
            FROM donation_centers other
            WHERE other.name = dc.name AND other.username <> dc.username
          )
        FOR UPDATE`,
      [username],
    );

    if (centers.length !== 1) return loginRequired;
    const centerName = centers[0].name

    // verify selected items exist in catalog
    const [catalogItems] = await connection.execute(
      "SELECT 1 FROM category_items WHERE IID = ? LIMIT 1", [itemID],
    );

    if (catalogItems.length === 0) {
      return respond (
        400, {
          error: "Selected catalog item does not exist"
        }
      );
    }

    // check if donation center already has item on wishlist
    const [existing] = await connection.execute(
      "SELECT 1 FROM wishlist WHERE donation_center_name = ? and IID = ? LIMIT 1",
      [centerName, itemID],
    );

    if (existing.length > 0) {
      return respond(
        400,
        {error: "This item is already on your wishlist"}
      );
    }

    // add association between center and catalog item
    await connection.execute(
      "INSERT INTO wishlist (donation_center_name, IID) VALUES (?, ?)",
      [centerName, itemID],
    );

    // read updated wishlist with the item and category name
    //LEFT JOIN keeps item in result if the category is missing

    const [rows] = await connection.execute(
      `SELECT w.IID AS categoryItemID, ci.item_name AS name, c.category_name AS category
      FROM wishlist w
      JOIN category_items ci ON ci.IID = w.IID
      LEFT JOIN categories c ON c.CID = ci.CID
      WHERE w.donation_center_name = ?
      ORDER BY ci.item_name, w.IID`,
      [centerName]
    )

    // return numberic IDs to front end
    const wishlist = rows.map((row) => ({
      ...row,
      categoryItemID: Number(row.categoryItemID), }));
      return respond(
        200, {wishlist});
    };

    // use connection for lock, duplicate check, insert and read
    connection = await pool.getConnection()
    await connection.beginTransaction()
    const response = await addItem(connection, claims.sub, itemID)

    //commit before return, validation errors exit before insert
    await connection.commit()
    return response
  } catch (error){
    
    //undo uncommited write/keep database errors in servel log
    await connection?.rollback().catch(() => {})
    console.error("Could not add wishlist item:", error)
    return respond(
      500,
      {error: "could not add wishlist item"})
    } finally {
      //return connection
      connection?.release()
    }
}