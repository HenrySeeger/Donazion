'use client'
import React from 'react'
import DonationCenterList, { DonationCenter } from "./boundary";
import DonorTabs from '../donor_tabs';
import { listDonationCenters } from './centersApi';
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
        let active = true

        async function loadDonationCenters() {
            try {
                const centers = await listDonationCenters()

                if (!active) return

                setDonationCenters(centers)
                setErrorMessage('')
            } catch (error) {
                if (!active) return

                setErrorMessage(
                    error instanceof Error
                        ? error.message
                        : 'Could not reach the server. Please try again.'
                )
            } finally {
                if (active) {
                    setHasLoaded(true)
                }
            }
        }

        loadDonationCenters()

        // Ignore responses after leaving the page.
        return () => {
            active = false
        }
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