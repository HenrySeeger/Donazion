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

    const { box, startBox, completing } = useBox()
    const router = useRouter()

    function prepareBox(center: DonationCenter) {
        // Do not start another box during submission.
        if (completing) {
            router.push('/prepare_box')
            return
        }

        if (box.center == null) {
            const started = startBox({
                name: center.name,
                address: center.address
            })

            if (!started) {
                setErrorMessage('Unable to start a donation box.')
                return
            }
        } else if (
            box.center.name !== center.name ||
            box.center.address !== center.address
        ) {
            setErrorMessage(
                'Finish or cancel your current box first.'
            )
            return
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
                completing={completing}
                onPrepareBox={prepareBox}
            />
        </div>
    )
}