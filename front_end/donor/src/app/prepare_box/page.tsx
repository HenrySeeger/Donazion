'use client'
import React from 'react'
import PrepareBox from "./boundary";
import DonorTabs from '../donor_tabs';
import { awsInstance } from '../AWS';
import { useBox } from '../box_provider';
import { Item } from '../../model/box';

export default function Home() {
    const { box, itemCount, totalValue, addItem, removeItem, clearBox } = useBox()

    const [items, setItems] = React.useState<Item[]>([])
    const [selectedIID, setSelectedIID] = React.useState<number | null>(null)
    const [valueText, setValueText] = React.useState('')
    const [message, setMessage] = React.useState('')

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
            />
        </div>
    )
}