'use client'

import React from 'react'
import { useRouter } from 'next/navigation'
import styles from "../page.module.css"
import Nav from "../page_navigation"
import DonationCenterPagination from "./boundary"

import {
    listDonationCenters,
    type DonationCenter
} from "./centersApi"

export default function Home() {

    const router = useRouter()

    const [donationCentersInfo, setDonationCentersInfo] =
        React.useState<DonationCenter[]>([])

    const [error, setError] = React.useState("")
    const [loading, setLoading] = React.useState(true)

    // Loads donation centers when the page opens.
    React.useEffect(() => {

        let active = true

        async function loadData() {

            // Prevent unauthenticated access to this page.
            if (!sessionStorage.getItem("organizationToken")) {
                router.replace("/")
                return
            }

            try {
                const centers = await listDonationCenters()

                if (!active) return

                setDonationCentersInfo(centers)
                setError("")

            } catch (error) {

                if (!active) return

                // Redirect when authentication expires.
                if (!sessionStorage.getItem("organizationToken")) {
                    router.replace("/")
                    return
                }

                setError(
                    error instanceof Error
                        ? error.message
                        : "Unable to load donation centers."
                )

            } finally {
                if (active) {
                    setLoading(false)
                }
            }
        }

        loadData()

        // Ignore responses after leaving the page.
        return () => {
            active = false
        }

    }, [router])

    return (
        <div className={styles.page}>

            <Nav current_page="donation centers"/>

            <h1 style={{paddingBottom: "30px"}}>
                Donation Centers
            </h1>

            {loading ? (
                <p role="status">
                    Loading donation centers...
                </p>
            ) : error ? (
                <p role="alert" style={{color: "red"}}>
                    {error}
                </p>
            ) : donationCentersInfo.length === 0 ? (
                <p>No donation centers found.</p>
            ) : (
                <DonationCenterPagination
                    donationCenters={donationCentersInfo}
                />
            )}

        </div>
    )
}