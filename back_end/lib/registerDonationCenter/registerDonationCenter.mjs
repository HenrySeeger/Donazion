import { pool } from "./connection.mjs"
import bcrypt from 'bcryptjs'



function isBlank(value) {
  return typeof value !== 'string' || value.trim() === ''
}
// Accepts an injected database for automated testing.
export async function registerDonationCenter(db, event) {
  const { name, streetAddress, latitude, longitude, username, password } = event ?? {}

  if (isBlank(name)) {
    throw new Error('Donation center name required')
  }

  if (Array.from(name.trim()).length > 100) {
    throw new Error('Donation center name must be less than or equal to 100 characters')
  }

  if (isBlank(streetAddress)) {
    throw new Error('Street address required')
  }

  if (Array.from(streetAddress.trim()).length > 100) {
    throw new Error('Street address must be less than or equal to 100 characters')
  }

  if (isBlank(username)) {
    throw new Error('Username required')
  }

  if (Array.from(username.trim()).length > 100) {
    throw new Error('Username must be less than or equal to 100 characters')
  }
  if (isBlank(password)) {
    throw new Error('Password required')
  }

  if (bcrypt.truncates(password)) {
    throw new Error('Password must be 72 bytes or fewer') //bcrypt input limit
  }
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
    throw new Error('Latitude must be a number between -90 and 90')
  }

  if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    throw new Error('Longitude must be a number between -90 and 90')
  }

    const centerName = name.trim()

  let connection
  let lockConfirmed = false
  let lockAcquired = false

  try {
    // Hash the password before acquiring the database lock.
    const passwordHash = await bcrypt.hash(password, 10)

    // Use one connection for the entire registration operation.
    connection = await db.getConnection()

    // Prevent concurrent registrations from creating duplicate names.
    const [lockRows] = await connection.execute(
      "SELECT GET_LOCK('donazion_catalog_write', 5) AS acquired"
    )

    const lockResult = lockRows[0]?.acquired

    if (![0, 1, "0", "1"].includes(lockResult)) {
      throw new Error('Could not verify database lock')
    }

    lockConfirmed = true
    lockAcquired = Number(lockResult) === 1

    if (!lockAcquired) {
      throw new Error('Registration is temporarily busy. Please try again.')
    }

    // Reject names belonging to either active or inactive accounts.
    // Inventory and wishlist records identify centers by name.
    const [existingCenters] = await connection.execute(
      `SELECT name
       FROM donation_centers
       WHERE name = ?
       LIMIT 1`,
      [centerName]
    )

    if (existingCenters.length > 0) {
      throw new Error('Donation center name already in use')
    }

    // Register the new donation center as an active account.
    await connection.execute(
      `INSERT INTO donation_centers
       (name, address, latitude, longitude, username, password_hash, is_active)
       VALUES (?, ?, ?, ?, ?, ?, 1)`,
      [
        centerName,
        streetAddress.trim(),
        latitude,
        longitude,
        username.trim(),
        passwordHash
      ]
    )

    return {
      message: 'Donation center registered successfully',
      name: centerName
    }

  } catch (error) {

    // Preserve meaningful registration errors.
    if (error?.code === 'ER_DUP_ENTRY') {
      throw new Error('Username already in use')
    }

    if (
      error?.message === 'Donation center name already in use' ||
      error?.message === 'Registration is temporarily busy. Please try again.'
    ) {
      throw error
    }

    console.error(
      'Registration failed:',
      error?.code ?? error?.name
    )

    throw new Error('Could not register the donation center')

  } finally {

    // Always clean up the connection and database lock.
    if (connection) {
      let safeToRelease = lockConfirmed

      if (lockAcquired) {
        try {
          const [releaseRows] = await connection.execute(
            "SELECT RELEASE_LOCK('donazion_catalog_write') AS released"
          )

          safeToRelease =
            releaseRows[0]?.released === 1 ||
            releaseRows[0]?.released === "1"

        } catch {
          safeToRelease = false
        }
      }

      // Never return a potentially locked connection to the pool.
      if (safeToRelease) {
        try {
          connection.release()
        } catch {
          connection.destroy()
        }
      } else {
        connection.destroy()
      }
    }
  }
}

// Production Lambda entry point.
export const handler = async (event) => {
  return registerDonationCenter(pool, event)
}