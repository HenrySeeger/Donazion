
'use client'

import React, { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import styles from "../page.module.css"
import Nav from "../page_navigation"
import { changeOrganizationPassword } from "./passwordApi"

export default function Home() {

  const router = useRouter()

  // Stores the password inputs.
  const [oldPassword, setOldPassword] = useState("")
  const [newPassword1, setNewPassword1] = useState("")
  const [newPassword2, setNewPassword2] = useState("")

  // Stores feedback and loading status.
  const [message, setMessage] = useState("")
  const [loading, setLoading] = useState(false)

  // Redirects users who are not logged in.
  useEffect(() => {
    if (!sessionStorage.getItem("organizationToken")) {
      router.replace("/")
    }
  }, [router])

    // Handles the Organization password change.
  async function changePassword() {

    if (loading) return

    setMessage("")

    if (!sessionStorage.getItem("organizationToken")) {
      router.replace("/")
      return
    }

    setLoading(true)

    try {

      await changeOrganizationPassword(
        oldPassword,
        newPassword1,
        newPassword2
      )

      // Clears sensitive password inputs.
      setOldPassword("")
      setNewPassword1("")
      setNewPassword2("")

      alert(
        "Password changed successfully. Please log in again."
      )

      router.replace("/")

    } catch (error) {

      // Redirects users whose authentication has expired.
      if (!sessionStorage.getItem("organizationToken")) {
        router.replace("/")
        return
      }

      setMessage(
        error instanceof Error
          ? error.message
          : "Unable to change password."
      )

    } finally {
      setLoading(false)
    }
  }

  return (
    <div className={styles.page}>

      <Nav current_page="edit password"/>

      <h1>Edit Password</h1>

      <input
        type="password"
        placeholder="Enter existing password"
        autoComplete="current-password"
        value={oldPassword}
        onChange={(e) => setOldPassword(e.target.value)}
      />

      <input
        type="password"
        placeholder="Enter new password"
        autoComplete="new-password"
        value={newPassword1}
        onChange={(e) => setNewPassword1(e.target.value)}
      />

      <input
        type="password"
        placeholder="Re-enter new password"
        autoComplete="new-password"
        value={newPassword2}
        onChange={(e) => setNewPassword2(e.target.value)}
      />

      {message && (
        <p style={{color: "red"}} role="alert">
          {message}
        </p>
      )}

      <button
        className={styles.button}
        style={{fontSize: "16px"}}
        disabled={loading}
        onClick={changePassword}
      >
        {loading ? "Changing Password..." : "Change Password"}
      </button>

    </div>
  )
}
