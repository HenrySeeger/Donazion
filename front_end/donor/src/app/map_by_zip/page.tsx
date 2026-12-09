
'use client'

import React from 'react'
import dynamic from 'next/dynamic'
import DonorTabs from '../donor_tabs'
import {
  searchDonationCentersByZip,
  type MapResponse
} from './mapApi'

// Loads Leaflet only in the browser.
const DonationCenterMap = dynamic(
  () => import('./boundary'),
  { ssr: false }
)

export default function MapByZipPage() {
  const [zipCode, setZipCode] = React.useState('')
  const [mapData, setMapData] = React.useState<MapResponse | null>(null)
  const [errorMessage, setErrorMessage] = React.useState('')
  const [isLoading, setIsLoading] = React.useState(false)

    // Searches for donation centers using the validated API helper.
  async function searchByZipCode(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault()

    // Prevent overlapping requests.
    if (isLoading) return

    setErrorMessage('')
    setMapData(null)

    if (!/^\d{5}$/.test(zipCode.trim())) {
      setErrorMessage(
        'Please enter a valid five-digit ZIP code.'
      )
      return
    }

    setIsLoading(true)

    try {
      const result = await searchDonationCentersByZip(zipCode)
      setMapData(result)
    } catch (error) {
      console.warn('ZIP code search failed:', error)

      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Could not reach the server. Please try again.'
      )
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div style={{ padding: '20px' }}>
      <DonorTabs current="/map_by_zip" />

      <h1>Find Donation Centers Near You</h1>

      <p>
        Enter your ZIP code to find nearby donation centers
        and see their locations on a map.
      </p>

      <form
        onSubmit={searchByZipCode}
        style={{
          display: 'flex',
          gap: '10px',
          marginTop: '20px',
          marginBottom: '20px',
        }}
      >
        <input
          type="text"
          inputMode="numeric"
          maxLength={5}
          placeholder="Enter ZIP code"
          value={zipCode}
          onChange={(event) => setZipCode(event.target.value)}
          style={{
            padding: '10px',
            width: '180px',
            border: '1px solid gray',
            borderRadius: '6px',
          }}
        />

        <button
          type="submit"
          disabled={isLoading}
          style={{
            padding: '10px 20px',
            cursor: isLoading ? 'wait' : 'pointer',
          }}
        >
          {isLoading ? 'Searching...' : 'Find Centers'}
        </button>
      </form>

      {errorMessage && (
        <p style={{ color: 'red' }}>{errorMessage}</p>
      )}

      {mapData && (
        <div>
          <h2>
            Results near {mapData.location.city}, {mapData.location.state}
          </h2>

          <p>
            Showing donation centers near ZIP code {mapData.zipCode}.
          </p>

          <DonationCenterMap
            zipCode={mapData.zipCode}
            location={mapData.location}
            donationCenters={mapData.donationCenters}
          />
        </div>
      )}
    </div>
  )
}
