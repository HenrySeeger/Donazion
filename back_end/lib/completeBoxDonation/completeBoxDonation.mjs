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
    if (item == null || item.iid == null || item.iid === '' || !Number.isInteger(Number(item.iid))) {
      throw new BoxError('Every item needs a numeric item id (iid).')
    }
    if (typeof item.value !== 'number' || !Number.isFinite(item.value) || item.value < 0) {
      throw new BoxError('Every item needs a valid value.')
    }
  }
  
  const [centers] = await db.execute(
    'SELECT COUNT(*) AS matches FROM donation_centers WHERE name = ? AND is_active = 1',
    [donationCenterName])
  const matches = Number(centers[0].matches)
  if (matches === 0) {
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
    if (!byIID.has(Number(row.iid))) byIID.set(Number(row.iid), row)
  }
  for (const item of items) {
    const row = byIID.get(Number(item.iid))
    if (row == null) {
      throw new BoxError(`Item ${item.iid} is not in the catalog.`)
    }
    if (item.value < Number(row.lowValue) || item.value > Number(row.highValue)) {
      throw new BoxError(`The value for ${row.itemName} must be between ${Number(row.lowValue)} and ${Number(row.highValue)}.`)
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

export const handler = async (event) => {
  const headers = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type,Authorization",
    "Access-Control-Allow-Methods": "POST,GET,OPTIONS"
  }

  try {
    const result = await completeBox(pool, event)
    return { statusCode: 200, headers, body: JSON.stringify(result) }
  } catch (error) {
    if (error instanceof BoxError) {
      return { statusCode: 400, headers, body: JSON.stringify({ error: error.message }) }
    }
    console.error("Unable to complete the box donation:", error)
    return { statusCode: 500, headers, body: JSON.stringify({ error: "Unable to complete the donation." }) }
  }
}