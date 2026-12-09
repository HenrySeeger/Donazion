import React from 'react'
import Link from 'next/link'
import { Box, Item } from '../../model/box'
import { downloadReceiptPdf } from './receiptPdf'

function money(value: number) {
  return '$' + value.toFixed(2)
}

export default function PrepareBox(props: {
  box: Box
  items: Item[]
  loadingItems: boolean
  selectedIID: number | null
  valueText: string
  itemCount: number
  totalValue: number
  message: string
  onSelectItem: (iid: number | null) => void
  onValueChange: (text: string) => void
  onAdd: () => void
  onRemove: (boxItemID: number) => void
  onCancel: () => void
  completing: boolean // a Complete donation request is in flight
  receipt: Box | null // the box that was just donated, if any
  receiptDate: Date | null // when the donation was completed
  onComplete: () => void
  onDismissReceipt: () => void
}) {
  const [category, setCategory] = React.useState('')

  // Displays an error if the receipt cannot be downloaded.
  const [receiptError, setReceiptError] = React.useState('')

  const cell = { border: '1px solid gray', padding: '6px 12px', textAlign: 'left' as const }

  // A donation was just recorded
  if (props.receipt != null && props.receipt.center != null && props.box.center == null) {
    const donated = props.receipt.boxItems
    const total = donated.reduce((sum, entry) => sum + entry.donorValue, 0)
    return (
      <div>
        <h1>Donation recorded</h1>
        <p>
          Thank you. Your box for <b>{props.receipt.center.name}</b>, {props.receipt.center.address}, has been recorded.
        </p>
        <table style={{ borderCollapse: 'collapse', marginTop: '10px' }}>
          <thead>
            <tr>
              <th style={cell}>Item</th>
              <th style={cell}>Category</th>
              <th style={cell}>Value</th>
            </tr>
          </thead>
          <tbody>
            {donated.map((entry) => <tr key={entry.boxItemID}>
              <td style={cell}>{entry.item.itemName}</td>
              <td style={cell}>{entry.item.categoryName}</td>
              <td style={cell}>{money(entry.donorValue)}</td>
            </tr>)}
          </tbody>
        </table>
        <p>
          <b>{donated.length} {donated.length === 1 ? 'item' : 'items'}</b>, fair market value <b>{money(total)}</b>
        </p>
        {/* Allow the donor to download the completed donation receipt. */}
        <button
          disabled={props.receiptDate == null}
          onClick={() => {
            if (props.receipt == null || props.receiptDate == null)
              return

            try {
              setReceiptError('')
              downloadReceiptPdf(
                props.receipt,
                props.receiptDate
              )
            } catch (error) {
              console.error('Unable to generate receipt:', error)
              setReceiptError(
                'Unable to download the receipt. Please try again.'
              )
            }
          }}
        >
          Download PDF Receipt
        </button>

        {receiptError !== '' && (
          <p role="alert">{receiptError}</p>
        )}        <p>
          <Link href="/donation_centers" onClick={props.onDismissReceipt}>Start another box</Link>
        </p>
      </div>
    )
  }

  if (props.box.center == null) {
    return (
      <div>
        <h1>Your box</h1>
        <p>No box in progress.</p>
        <p><Link href="/donation_centers">Choose a donation center</Link> to start one.</p>
      </div>
    )
  }

  const categories = [...new Set(props.items.map((item) => item.categoryName))].sort()
  const itemsInCategory = props.items.filter((item) => item.categoryName === category)
  const selected = props.items.find((item) => item.iid === props.selectedIID)

  function chooseCategory(name: string) {
    setCategory(name)
    props.onSelectItem(null) // the previously chosen item belongs to the old category
  }

  return (
    <div>
      <h1>Your box</h1>
      <p>
        Donating to <b>{props.box.center.name}</b>, {props.box.center.address}
      </p>

      <h2>Add an item</h2>

      {props.loadingItems && (
        <p role="status">Loading catalog items...</p>
      )}

      {!props.loadingItems && props.items.length === 0 && !props.message && (
        <p>No catalog items are currently available.</p>
      )}
      <label>
        Category{' '}
        <select
          value={category}
          disabled={props.loadingItems || props.items.length === 0 || props.completing}
          onChange={(e) => chooseCategory(e.target.value)}
        >
          <option value="">Choose a category</option>
          {categories.map((name) => <option key={name} value={name}>{name}</option>)}
        </select>
      </label>{' '}

      <label>
        Item{' '}
        <select
          value={props.selectedIID ?? ''}
          disabled={category === '' || props.loadingItems || props.completing}
          onChange={(e) => props.onSelectItem(e.target.value === '' ? null : Number(e.target.value))}
        >
          <option value="">Choose an item</option>
          {itemsInCategory.map((item) => <option key={item.iid} value={item.iid}>{item.itemName}</option>)}
        </select>
      </label>{' '}

      <label>
        Value ${' '}
        <input
          type="number"
          min="0"
          step="0.01"
          value={props.valueText}
          disabled={selected == null || props.loadingItems || props.completing}
          onChange={(e) => props.onValueChange(e.target.value)}
        />
      </label>{' '}

      <button
        disabled={selected == null || props.loadingItems || props.completing}
        onClick={props.onAdd}
      >
        Add to box
      </button>

      {selected != null &&
        <p>Allowed value for {selected.itemName}: {money(selected.lowerPriceValue)} to {money(selected.upperPriceValue)}</p>
      }
      {props.message !== '' && <p>{props.message}</p>}

      <h2>Items in this box</h2>
      {props.itemCount === 0
        ? <p>The box is empty.</p>
        : <table style={{ borderCollapse: 'collapse', marginTop: '10px' }}>
            <thead>
              <tr>
                <th style={cell}>Item</th>
                <th style={cell}>Category</th>
                <th style={cell}>Value</th>
                <th style={cell}></th>
              </tr>
            </thead>
            <tbody>
              {props.box.boxItems.map((entry) => <tr key={entry.boxItemID}>
                <td style={cell}>{entry.item.itemName}</td>
                <td style={cell}>{entry.item.categoryName}</td>
                <td style={cell}>{money(entry.donorValue)}</td>
                <td style={cell}>
                  <button
                    disabled={props.completing}
                    onClick={() => props.onRemove(entry.boxItemID)}
                  >
                    Remove
                  </button>
                </td>
              </tr>)}
            </tbody>
          </table>
      }

      <p>
        <b>{props.itemCount} {props.itemCount === 1 ? 'item' : 'items'}</b>, fair market value <b>{money(props.totalValue)}</b>
      </p>

      <button disabled={props.completing} onClick={props.onCancel}>Cancel box</button>{' '}
      <button disabled={props.itemCount === 0 || props.completing} onClick={props.onComplete}>
        {props.completing ? 'Completing...' : 'Complete donation'}
      </button>
    </div>
  )
}