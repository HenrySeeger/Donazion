import { pool } from './connection.mjs'

class BoxError extends Error {}

export async function completeBox(db, event) {
  const donationCenterName = typeof event?.donationCenterName === 'string' ? event.donationCenterName.trim() : ''
  const items = event?.items

  if (donationCenterName === '') {
    throw new BoxError('A donation center is required.')
  }
  if (!Array.isArray(items) || items.length === 0) {
    throw new BoxError('The box is empty.')
  }
  for (const item of items) {
    // Item IDs must be positive, safe integers.
    if (
      item == null ||
      !Number.isSafeInteger(item.iid) ||
      item.iid <= 0
    ) {
      throw new BoxError('Every item needs a positive integer item id (iid).')
    }
    if (typeof item.value !== 'number' || !Number.isFinite(item.value) || item.value < 0) {
      throw new BoxError('Every item needs a valid value.')
    }
  }
  
  // Count all matching centers to prevent ambiguous inventory ownership.
  const [centers] = await db.execute(
    `SELECT COUNT(*) AS matches,
            SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END) AS activeMatches
    FROM donation_centers
    WHERE name = ?`,
    [donationCenterName])

  const matches = Number(centers[0].matches)
  const activeMatches = Number(centers[0].activeMatches)

  if (matches === 0 || activeMatches === 0) {
    throw new BoxError(`Donation center "${donationCenterName}" was not found.`)
  }
  if (matches > 1) {
    throw new BoxError(`More than one donation center is named "${donationCenterName}".`)
  }

  const iids = [...new Set(items.map((item) => Number(item.iid)))]
  const [catalog] = await db.execute(
    `SELECT IID AS iid, item_name AS itemName, low_value AS lowValue, high_value AS highValue
     FROM category_items WHERE IID IN (${iids.map(() => '?').join(', ')})`,
    iids)
  const byIID = new Map()

  for (const row of catalog) {
    const iid = Number(row.iid)

    // Reject ambiguous catalog IDs instead of silently selecting an item.
    if (byIID.has(iid)) {
      throw new BoxError(`Item ${iid} has duplicate catalog records.`)
    }

    byIID.set(iid, row)
  }

  for (const item of items) {
    const row = byIID.get(Number(item.iid))
    if (row == null) {
      throw new BoxError(`Item ${item.iid} is not in the catalog.`)
    }
    const lowValue = Number(row.lowValue)
    const highValue = Number(row.highValue)

    // Reject missing or invalid catalog price ranges.
    if (
      row.lowValue == null ||
      row.highValue == null ||
      !Number.isFinite(lowValue) ||
      !Number.isFinite(highValue) ||
      lowValue < 0 ||
      highValue < lowValue
    ) {
      throw new BoxError(`Item ${item.iid} has an invalid catalog price range.`)
    }

    // Ensure the donated value is within the catalog's allowed range.
    if (item.value < lowValue || item.value > highValue) {
      throw new BoxError(`The value for ${row.itemName} must be between ${lowValue} and ${highValue}.`)
    }
  }

  // One multi-row INSERT is a single statement, so either every row is recorded or none is.
  const placeholders = items.map(() => '(?, ?, ?)').join(', ')
  const values = items.flatMap((item) => [donationCenterName, item.value, Number(item.iid)])
  await db.execute(`INSERT INTO donated_items (donation_center_name, value, IID) VALUES ${placeholders}`, values)

  return {
    donationCenterName: donationCenterName,
    itemCount: items.length,
    totalValue: items.reduce((total, item) => total + item.value, 0)
  }
}

// Prevent catalog modifications while recording a donation.
export async function completeBoxWithLock(db, event) {
  const connection = await db.getConnection()

  let lockAcquired = false
  let acquisitionConfirmed = false

  try {
    // Acquire the shared catalog lock.
    const [locks] = await connection.execute(
      "SELECT GET_LOCK('donazion_catalog_write', 5) AS acquired"
    )

    const acquired = locks[0]?.acquired

    // Only accept a definitive lock acquisition result.
    if (
      acquired !== 0 &&
      acquired !== 1 &&
      acquired !== '0' &&
      acquired !== '1'
    ) {
      throw new Error('Unable to determine catalog lock status.')
    }

    lockAcquired = Number(acquired) === 1
    acquisitionConfirmed = true

    if (!lockAcquired) {
      throw new BoxError('The catalog is busy. Please try again.')
    }

    // Validate and record the donation using the locked connection.
    return await completeBox(connection, event)

  } finally {
    try {
      if (!acquisitionConfirmed) {
        // The connection may still hold the lock.
        // Destroy it rather than returning it to the pool.
        connection.destroy()

      } else {
        if (lockAcquired) {
          const [rows] = await connection.execute(
            "SELECT RELEASE_LOCK('donazion_catalog_write') AS released"
          )

          if (Number(rows[0]?.released) !== 1) {
            throw new Error('Unable to confirm catalog lock release.')
          }
        }

        connection.release()
      }

    } catch (error) {
      // Discard the connection if cleanup fails.
      connection.destroy()
      console.error('Donation connection cleanup failed:', error)
    }
  }
}

export const handler = async (event) => {
  const headers = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type,Authorization",
    "Access-Control-Allow-Methods": "POST,GET,OPTIONS"
  }

  try {
    const result = await completeBoxWithLock(pool, event)
    return { statusCode: 200, headers, body: JSON.stringify(result) }
  } catch (error) {
    if (error instanceof BoxError) {
      return { statusCode: 400, headers, body: JSON.stringify({ error: error.message }) }
    }
    console.error("Unable to complete the box donation:", error)
    return { statusCode: 500, headers, body: JSON.stringify({ error: "Unable to complete the donation." }) }
  }
}