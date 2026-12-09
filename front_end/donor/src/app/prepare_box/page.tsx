'use client'

import React from 'react'
import PrepareBox from './boundary'
import DonorTabs from '../donor_tabs'
import { useBox } from '../box_provider'
import { Box, Item, buildDonationRequest } from '../../model/box'
import { loadCatalogItems, completeBoxDonation } from './boxApi'

export default function Home() {
    const {
        box,
        itemCount,
        totalValue,
        addItem,
        removeItem,
        clearBox,
        completing,
        beginSubmission,
        finishSubmission
    } = useBox()

    const [items, setItems] = React.useState<Item[]>([])
    const [loadingItems, setLoadingItems] = React.useState(true)
    const [selectedIID, setSelectedIID] = React.useState<number | null>(null)
    const [valueText, setValueText] = React.useState('')
    const [message, setMessage] = React.useState('')
    const [receipt, setReceipt] = React.useState<Box | null>(null)

    // Records when the donation was successfully completed.
    const [receiptDate, setReceiptDate] = React.useState<Date | null>(null)

    React.useEffect(() => {
        let active = true

        async function loadItems() {
            setLoadingItems(true)

            try {
                const catalog = await loadCatalogItems()

                if (active) {
                    setItems(catalog)
                }
            } catch (error) {
                if (active) {
                    setItems([])
                    setMessage(
                        error instanceof Error
                            ? error.message
                            : 'Could not load the item list.'
                    )
                }
            } finally {
                if (active) {
                    setLoadingItems(false)
                }
            }
        }

        loadItems()

        // Prevent outdated requests from updating the page.
        return () => {
            active = false
        }
    }, [])

    function selectItem(iid: number | null) {
        setSelectedIID(iid)
        setMessage('')
    }

    function add() {
        const item = items.find((candidate) => candidate.iid === selectedIID)
        if (item == null) {
            setMessage('Choose an item to add.')
            return
        }

        // A blank field must not be read as zero.
        const donorValue = valueText.trim() === '' ? NaN : Number(valueText)

        if (addItem(item, donorValue)) {
            setValueText('')
            setMessage('')
        } else {
            setMessage(`Enter a value between $${item.lowerPriceValue.toFixed(2)} and $${item.upperPriceValue.toFixed(2)} for ${item.itemName}.`)
        }
    }

async function complete() {
    const request = buildDonationRequest(box)

    if (request == null) {
        setMessage('Add at least one item before completing the donation.')
        return
    }

    // Acquire the shared submission lock.
    if (!beginSubmission())
        return

    setMessage('')
    let success = false

    try {
        // Submit and validate the donation confirmation.
        await completeBoxDonation(request)

        success = true

        // Preserve the completed box and its completion date.
        setReceipt(box)
        setReceiptDate(new Date())
        setSelectedIID(null)
        setValueText('')
        setMessage('')
    } catch (error) {
        const detail = error instanceof Error
            ? error.message
            : 'An unexpected error occurred.'

        setMessage(
            `Donation could not be confirmed. ${detail} ` +
            'Your box has been preserved. Verify whether the donation ' +
            'was recorded before trying again.'
        )
    } finally {
        // Release the lock and clear the box only on success.
        finishSubmission(success)
    }
}

    function cancel() {
        if (completing)
            return

        // Confirm before discarding the donor's items.
        if (
            itemCount > 0 &&
            !window.confirm('Cancel this box and remove all its items?')
        )
            return

        clearBox()
        setSelectedIID(null)
        setValueText('')
        setMessage('')
    }

    return (
        <div>
            <DonorTabs current="/prepare_box" />
            <PrepareBox
                box={box}
                items={items}
                loadingItems={loadingItems}
                selectedIID={selectedIID}
                valueText={valueText}
                itemCount={itemCount}
                totalValue={totalValue}
                message={message}
                onSelectItem={selectItem}
                onValueChange={setValueText}
                onAdd={add}
                onRemove={removeItem}
                onCancel={cancel}
                completing={completing}
                receipt={receipt}
                receiptDate={receiptDate}
                onComplete={complete}
                onDismissReceipt={() => {
                    setReceipt(null)
                    setReceiptDate(null)
                }}
            />
        </div>
    )
}