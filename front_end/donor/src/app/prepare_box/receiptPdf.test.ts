import { describe, it, expect, vi, afterEach } from 'vitest'
import { jsPDF } from 'jspdf'
import { createReceiptPdf, downloadReceiptPdf } from './receiptPdf'
import type { Box } from '../../model/box'

// Creates a sample completed donation without using the database.
function sampleBox(): Box {
    return {
        center: {
            name: 'Patrick Donation Center',
            address: '5 Longwood Road'
        },
        boxItems: [
            {
                boxItemID: 1,
                item: {
                    iid: 1,
                    itemName: 'Test Shirt',
                    categoryName: 'Clothing',
                    lowerPriceValue: 20,
                    upperPriceValue: 75
                },
                donorValue: 37
            },
            {
                boxItemID: 2,
                item: {
                    iid: 2,
                    itemName: 'Test Jacket',
                    categoryName: 'Clothing',
                    lowerPriceValue: 20,
                    upperPriceValue: 75
                },
                donorValue: 43
            }
        ]
    }
}

const donationDate = new Date(2026, 11, 9, 12)

describe('PDF donation receipt', () => {

    afterEach(() => {
        vi.restoreAllMocks()
    })

    // Verify that the generator produces a valid PDF document.
    it('generates a PDF document', () => {
    const doc = createReceiptPdf(sampleBox(), donationDate)

    expect(typeof doc.output).toBe('function')
    expect(doc.output()).toMatch(/^%PDF-/)
    expect(doc.getNumberOfPages()).toBe(1)
})

    it('includes the receipt heading', () => {
        const pdf = createReceiptPdf(sampleBox(), donationDate).output()

        expect(pdf).toContain('Donazion')
        expect(pdf).toContain('Donation Receipt')
    })

    it('includes the donation center name', () => {
        const pdf = createReceiptPdf(sampleBox(), donationDate).output()

        expect(pdf).toContain('Patrick Donation Center')
    })

    it('includes the donation center address', () => {
        const pdf = createReceiptPdf(sampleBox(), donationDate).output()

        expect(pdf).toContain('5 Longwood Road')
    })

    it('includes the donation date', () => {
        const pdf = createReceiptPdf(sampleBox(), donationDate).output()

        expect(pdf).toContain('12/9/2026')
    })

    it('includes all donated item names', () => {
        const pdf = createReceiptPdf(sampleBox(), donationDate).output()

        expect(pdf).toContain('Test Shirt')
        expect(pdf).toContain('Test Jacket')
    })

    it('includes item categories', () => {
        const pdf = createReceiptPdf(sampleBox(), donationDate).output()

        expect(pdf).toContain('Clothing')
    })

    it('includes individual item values', () => {
        const pdf = createReceiptPdf(sampleBox(), donationDate).output()

        expect(pdf).toContain('$37.00')
        expect(pdf).toContain('$43.00')
    })

    it('includes the correct item count', () => {
        const pdf = createReceiptPdf(sampleBox(), donationDate).output()

        expect(pdf).toContain('Total items: 2')
    })

    it('includes the correct total fair market value', () => {
        const pdf = createReceiptPdf(sampleBox(), donationDate).output()

        expect(pdf).toContain('Total fair market value: $80.00')
    })

    // Invalid donations must not generate receipts.
    it('rejects a missing donation center', () => {
        const box = sampleBox()
        box.center = null

        expect(() => createReceiptPdf(box, donationDate))
            .toThrow()
    })

    it('rejects an empty donation box', () => {
        const box = sampleBox()
        box.boxItems = []

        expect(() => createReceiptPdf(box, donationDate))
            .toThrow()
    })

    it('rejects an invalid donation date', () => {
        expect(() =>
            createReceiptPdf(sampleBox(), new Date('invalid'))
        ).toThrow()
    })

    // Large donations should continue onto additional pages.
    it('supports multiple pages', () => {
        const box = sampleBox()
        const item = box.boxItems[0]

        box.boxItems = Array.from(
            { length: 100 },
            (_, index) => ({
                ...item,
                boxItemID: index + 1,
                item: { ...item.item }
            })
        )

        const doc = createReceiptPdf(box, donationDate)

        expect(doc.getNumberOfPages()).toBeGreaterThan(1)
        expect(doc.output()).toContain('Total items: 100')
        expect(doc.output()).toContain('$3700.00')
    })

    it('supports long item and category names', () => {
        const box = sampleBox()

        box.boxItems[0].item.itemName =
            'Extra Long Item Name '.repeat(8)

        box.boxItems[0].item.categoryName =
            'Extra Long Category Name '.repeat(8)

        expect(() =>
            createReceiptPdf(box, donationDate)
        ).not.toThrow()
    })

    it('does not modify the original donation box', () => {
        const box = sampleBox()
        const original = JSON.stringify(box)

        createReceiptPdf(box, donationDate)

        expect(JSON.stringify(box)).toBe(original)
    })

    it('downloads the receipt with the expected filename', () => {
    const expectedFilename =
        `Donazion-Receipt-${donationDate.toISOString().slice(0, 10)}.pdf`

    // jsPDF supports additional methods through its API object.
    // Extend the test-only type to allow interception of save().
    const api = jsPDF.API as typeof jsPDF.API & {
        save?: (filename: string) => void
    }

    const originalSave = api.save
    const save = vi.fn()

    try {
        api.save = save

        downloadReceiptPdf(sampleBox(), donationDate)

        expect(save).toHaveBeenCalledTimes(1)
        expect(save).toHaveBeenCalledWith(expectedFilename)
    } finally {
        // Restore the original API after the test.
        if (originalSave === undefined) {
            delete api.save
        } else {
            api.save = originalSave
        }
    }
})
})