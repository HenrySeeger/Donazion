import { getSecret } from "./secrets.mjs"
import { createHmac } from "node:crypto"
import { pool } from "./connection.mjs"

import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'


// Accepts injected dependencies for automated testing.
export async function loginDonationCenter(db, secretProvider, event) {
  const { username, password } = event ?? {}

  if (typeof username !== 'string' || username.trim() === '') {
    throw new Error('Username is required')
  }

  if (typeof password !== 'string' || password.trim() === '') {
    throw new Error('Password is required')
  }
  
  if (Array.from(username.trim()).length > 100 || bcrypt.truncates(password)) {
    throw new Error('Invalid login credentials')
  }

  let center

  try {
    
    
    const [rows] = await db.execute(
      `SELECT
          dc.name,
          dc.username,
          dc.password_hash,
          dc.is_active,
          (
              SELECT COUNT(*)
              FROM donation_centers other
              WHERE other.name = dc.name
          ) AS center_name_count
      FROM donation_centers dc
      WHERE dc.username = ?`,
      [username.trim()],)
    center = rows[0]

  } catch {
    throw new Error('Could not sign in')
  }

  if (!center || !(await bcrypt.compare(password, center.password_hash))) {
    throw new Error('Invalid login credentials')
  } 

  if (Number(center.is_active) !== 1) {
    throw new Error('Donation center registration is inactive')
  }

  // Reject accounts whose center name cannot uniquely identify
  // their inventory and wishlist records.
  if (
      typeof center.name !== 'string' ||
      center.name.trim() === '' ||
      Number(center.center_name_count) !== 1
  ) {
      throw new Error(
          'Donation center name conflict. Please contact the administrator.'
      )
  }

  const secret = createHmac(
    "sha256",
    await secretProvider("/donazion/prod/JWT_SECRET")
).update("donazion:donation-center").digest("hex")

  if (!secret || Buffer.byteLength(secret, 'utf8') < 32) {
    throw new Error('Could not sign in')
  }

  const token = jwt.sign({}, secret, {algorithm: 'HS256', audience: 'donazion:donation-center',  subject: center.username, expiresIn: '1h', })

  return { name: center.name, token }

}

// Production Lambda entry point.
export const handler = async (event) => {
  return loginDonationCenter(pool, getSecret, event)
}


