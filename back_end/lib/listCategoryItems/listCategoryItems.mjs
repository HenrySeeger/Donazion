import { pool } from './connection.mjs'

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type,Authorization",
  "Access-Control-Allow-Methods": "POST,GET,OPTIONS"
}

// Converts database numeric values without treating
// missing or empty values as zero.
function parseDatabaseNumber(value) {
  if (typeof value !== 'number' && typeof value !== 'string') {
    return NaN
  }

  if (typeof value === 'string' && value.trim() === '') {
    return NaN
  }

  return Number(value)
}

// Accepts a database connection so the implementation
// can be tested without connecting to AWS.
export async function listCategoryItems(db) {
  try {
    const [rows] = await db.execute(`
      SELECT ci.IID AS iid,
             ci.item_name AS itemName,
             c.category_name AS categoryName,
             ci.low_value AS lowerPriceValue,
             ci.high_value AS upperPriceValue
      FROM category_items ci
      JOIN categories c ON c.CID = ci.CID
      ORDER BY c.category_name, ci.item_name
    `)

    const items = []
    const usedIDs = new Set()

    for (const row of rows) {
      const iid = parseDatabaseNumber(row.iid)
      const lowerPriceValue = parseDatabaseNumber(row.lowerPriceValue)
      const upperPriceValue = parseDatabaseNumber(row.upperPriceValue)

      // Validate the catalog item ID.
      if (!Number.isSafeInteger(iid) || iid <= 0) {
        throw new Error('Invalid catalog item ID.')
      }

      // Prevent ambiguous catalog entries.
      if (usedIDs.has(iid)) {
        throw new Error('Duplicate catalog item ID.')
      }

      // Validate item and category names.
      if (
        typeof row.itemName !== 'string' ||
        row.itemName.trim() === '' ||
        typeof row.categoryName !== 'string' ||
        row.categoryName.trim() === ''
      ) {
        throw new Error('Invalid catalog item or category name.')
      }

      // Validate the fair market value range.
      if (
        !Number.isFinite(lowerPriceValue) ||
        !Number.isFinite(upperPriceValue) ||
        lowerPriceValue < 0 ||
        upperPriceValue < lowerPriceValue
      ) {
        throw new Error('Invalid catalog item value range.')
      }

      usedIDs.add(iid)

      items.push({
        iid,
        itemName: row.itemName,
        categoryName: row.categoryName,
        lowerPriceValue,
        upperPriceValue
      })
    }

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({ items })
    }

  } catch (error) {
    console.error("Unable to retrieve category items:", error)

    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({
        error: "Unable to retrieve category items."
      })
    }
  }
}

// Production Lambda entry point.
export const handler = async () => listCategoryItems(pool)