'use client'
import React from 'react'
import DonationCenterList, { DonationCenter } from "./boundary";
import DonorTabs from '../donor_tabs';
import { awsInstance } from '../AWS';
import { useRouter } from 'next/navigation';
import { useBox } from '../box_provider';

export default function Home() {
    const [donationCenters, setDonationCenters] = React.useState<DonationCenter[]>([])
    const [errorMessage, setErrorMessage] = React.useState('')
    const [hasLoaded, setHasLoaded] = React.useState(false)

    const { box, startBox } = useBox()
    const router = useRouter()

    function prepareBox(center: DonationCenter) {
        if (box.center == null) {
            startBox({ name: center.name, address: center.address })
        }
        router.push('/prepare_box')
    }

    React.useEffect(() => {
        async function loadDonationCenters() {
            try {
                const response = await awsInstance.post('/listDonationCenters', {})
                const payload = JSON.parse(response.data.body)
                if (response.data.statusCode === 200) {
                    setDonationCenters(payload)
                    setErrorMessage('')
                } else {
                    setErrorMessage(payload.error ?? 'Could not load donation centers.')
                }
            } catch {
                setErrorMessage('Could not reach the server. Please try again.')
            }
            setHasLoaded(true)
        }
        loadDonationCenters()
    }, [])

    return (
        <div>
            <DonorTabs current="/donation_centers" />
            <DonationCenterList
                donationCenters={donationCenters}
                errorMessage={errorMessage}
                hasLoaded={hasLoaded}
                boxCenter={box.center}
                onPrepareBox={prepareBox}
            />
        </div>
    )
}