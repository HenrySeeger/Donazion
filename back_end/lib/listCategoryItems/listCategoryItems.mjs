import { pool } from './connection.mjs'

export const handler = async () => {
  const headers = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type,Authorization",
    "Access-Control-Allow-Methods": "POST,GET,OPTIONS"
  }

  try {
    // Every catalog item with its category and allowed value range
    const [rows] = await pool.execute(`
      SELECT ci.IID AS iid, ci.item_name AS itemName, c.category_name AS categoryName,
             ci.low_value AS lowerPriceValue, ci.high_value AS upperPriceValue
      FROM category_items ci
      JOIN categories c ON c.CID = ci.CID
      ORDER BY c.category_name, ci.item_name
    `)

    // The shared pool returns DECIMAL columns as text, so convert them to numbers.
    const items = rows.map(row => ({
      iid: Number(row.iid),
      itemName: row.itemName,
      categoryName: row.categoryName,
      lowerPriceValue: Number(row.lowerPriceValue),
      upperPriceValue: Number(row.upperPriceValue)
    }))

    return { statusCode: 200, headers, body: JSON.stringify({ items: items }) }
  } catch (error) {
    console.error("Unable to retrieve category items:", error)
    return { statusCode: 500, headers, body: JSON.stringify({ error: "Unable to retrieve category items." }) }
  }
}