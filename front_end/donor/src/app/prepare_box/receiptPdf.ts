import { jsPDF } from 'jspdf'
import type { Box } from '../../model/box'

// Generates an itemized PDF from a completed donation box.
export function createReceiptPdf(
    box: Box,
    donationDate: Date
): jsPDF {

    // A receipt requires a donation center and donated items.
    if (box.center == null || box.boxItems.length === 0) {
        throw new Error('Cannot generate a receipt for an empty donation.')
    }

    if (!Number.isFinite(donationDate.getTime())) {
        throw new Error('Invalid donation date.')
    }

    const doc = new jsPDF()

    const pageWidth = doc.internal.pageSize.getWidth()
    const pageHeight = doc.internal.pageSize.getHeight()
    const margin = 15

    const itemWidth = 75
    const categoryWidth = 65
    const categoryX = margin + itemWidth + 5
    const valueX = pageWidth - margin

    let y = 20

    // Format monetary values consistently.
    function money(value: number): string {
        return '$' + value.toFixed(2)
    }

    // Add another page when the current page is full.
    function ensureSpace(height: number): void {
        if (y + height > pageHeight - margin) {
            doc.addPage()
            y = 20
            drawTableHeader()
        }
    }

    // Draw the column headings.
    function drawTableHeader(): void {
        doc.setFillColor(235, 240, 245)

        doc.rect(
            margin,
            y,
            pageWidth - margin * 2,
            10,
            'F'
        )

        doc.setFont('helvetica', 'bold')
        doc.setFontSize(10)

        doc.text('Item', margin + 2, y + 6)
        doc.text('Category', categoryX, y + 6)

        doc.text('Value', valueX - 2, y + 6, {
            align: 'right'
        })

        y += 16

        doc.setFont('helvetica', 'normal')
    }

    // Draw the receipt title.
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(24)

    doc.text('Donazion', pageWidth / 2, y, {
        align: 'center'
    })

    y += 10

    doc.setFontSize(16)

    doc.text('Donation Receipt', pageWidth / 2, y, {
        align: 'center'
    })

    y += 12

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(11)

    doc.text(
        `Donation date: ${donationDate.toLocaleDateString('en-US')}`,
        margin,
        y
    )

    y += 12

    // Display the donation center information.
    doc.setFont('helvetica', 'bold')
    doc.text('Donation Center', margin, y)

    y += 7

    doc.setFont('helvetica', 'normal')

    const centerLines = doc.splitTextToSize(
        box.center.name,
        pageWidth - margin * 2
    )

    doc.text(centerLines, margin, y)
    y += centerLines.length * 6

    const addressLines = doc.splitTextToSize(
        box.center.address,
        pageWidth - margin * 2
    )

    doc.text(addressLines, margin, y)
    y += addressLines.length * 6 + 6

    // Draw the itemized donation table.
    drawTableHeader()

    for (const entry of box.boxItems) {

        // Wrap long item and category names.
        const itemLines = doc.splitTextToSize(
            entry.item.itemName,
            itemWidth - 5
        )

        const categoryLines = doc.splitTextToSize(
            entry.item.categoryName,
            categoryWidth - 5
        )

        const rowHeight = Math.max(
            itemLines.length,
            categoryLines.length
        ) * 5 + 5

        ensureSpace(rowHeight)

        doc.text(itemLines, margin + 2, y)
        doc.text(categoryLines, categoryX, y)

        doc.text(
            money(entry.donorValue),
            valueX - 2,
            y,
            { align: 'right' }
        )

        y += rowHeight

        doc.setDrawColor(210, 210, 210)

        doc.line(
            margin,
            y - 4,
            pageWidth - margin,
            y - 4
        )
    }

    // Calculate the total donor-assigned fair market value.
    const total = box.boxItems.reduce(
        (sum, entry) => sum + entry.donorValue,
        0
    )

    ensureSpace(40)

    y += 8

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(12)

    doc.text(
        `Total items: ${box.boxItems.length}`,
        margin,
        y
    )

    y += 10

    doc.text(
        `Total fair market value: ${money(total)}`,
        margin,
        y
    )

    y += 15

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(10)

    doc.text(
        'Thank you for your donation!',
        pageWidth / 2,
        y,
        { align: 'center' }
    )

    return doc
}

// Generate and download the receipt in the donor's browser.
export function downloadReceiptPdf(
    box: Box,
    donationDate: Date
): void {
    const doc = createReceiptPdf(box, donationDate)

    const date = donationDate.toISOString().slice(0, 10)

    doc.save(`Donazion-Receipt-${date}.pdf`)
}