'use client'
import React from 'react'
import PrepareBox from "./boundary";
import DonorTabs from '../donor_tabs';
import { awsInstance } from '../AWS';
import { useBox } from '../box_provider';
import { Box, Item, buildDonationRequest } from '../../model/box';

export default function Home() {
    const { box, itemCount, totalValue, addItem, removeItem, clearBox } = useBox()

    const [items, setItems] = React.useState<Item[]>([])
    const [selectedIID, setSelectedIID] = React.useState<number | null>(null)
    const [valueText, setValueText] = React.useState('')
    const [message, setMessage] = React.useState('')
    const [completing, setCompleting] = React.useState(false)
    const [receipt, setReceipt] = React.useState<Box | null>(null) // the box that was just donated

    React.useEffect(() => {
        async function loadItems() {
            try {
                const response = await awsInstance.post('/listCategoryItems', {})
                const payload = JSON.parse(response.data.body)
                if (response.data.statusCode === 200) {
                    setItems(payload.items)
                } else {
                    setMessage(payload.error)
                }
            } catch {
                setMessage('Could not load the item list. Please try again.')
            }
        }
        loadItems()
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

        setCompleting(true)
        try {
            const response = await awsInstance.post('/completeBoxDonation', request)
            const payload = JSON.parse(response.data.body)
            if (response.data.statusCode === 200) {
                setReceipt(box) // keep a copy to show, then empty the box
                clearBox()
                setSelectedIID(null)
                setValueText('')
                setMessage('')
            } else {
                // The box is left as it was, so the donor can fix it and try again.
                setMessage(payload.error ?? 'Could not complete the donation.')
            }
        } catch {
            setMessage('Could not reach the server. Your box has not been changed.')
        }
        setCompleting(false)
    }

    function cancel() {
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
                onComplete={complete}
                onDismissReceipt={() => setReceipt(null)}
            />
        </div>
    )
}