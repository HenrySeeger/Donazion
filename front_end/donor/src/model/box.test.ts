import { describe, it, expect, beforeEach } from 'vitest'
import { BoxModel, DonationCenter, Item, buildDonationRequest} from './box'

const center: DonationCenter = { name: 'Elm Park Community Closet', address: '12 Elm St, Worcester, MA 01609' }
const otherCenter: DonationCenter = { name: 'Main South Donation Hub', address: '804 Main St, Worcester, MA 01610' }
const coat: Item = { iid: 1, itemName: 'Winter Coat', categoryName: 'Clothing', lowerPriceValue: 10, upperPriceValue: 40 }
const blanket: Item = { iid: 2, itemName: 'Blanket', categoryName: 'Clothing', lowerPriceValue: 5, upperPriceValue: 20 }

describe('BoxModel', () => {
    let model: BoxModel

    beforeEach(() => {
        model = new BoxModel()
    })

    describe('starting a box', () => {
        it('has no box in progress at first', () => {
            expect(model.hasBox()).toBe(false)
            expect(model.getBox().center).toBeNull()
            expect(model.getItemCount()).toBe(0)
            expect(model.getTotalValue()).toBe(0)
        })

        it('starts a box for a donation center', () => {
            expect(model.startBox(center)).toBe(true)
            expect(model.hasBox()).toBe(true)
            expect(model.getBox().center).toEqual(center)
        })

        it('refuses to start a second box while one is in progress', () => {
            model.startBox(center)
            expect(model.startBox(otherCenter)).toBe(false)
            expect(model.getBox().center).toEqual(center)
        })

        it('can start a new box after the current one is cleared', () => {
            model.startBox(center)
            model.addItem(coat, 20)
            model.clearBox()

            expect(model.hasBox()).toBe(false)
            expect(model.getItemCount()).toBe(0)
            expect(model.startBox(otherCenter)).toBe(true)
            expect(model.getBox().center).toEqual(otherCenter)
        })
    })

    describe('adding items', () => {
        it('refuses to add an item when no box is in progress', () => {
            expect(model.addItem(coat, 20)).toBe(false)
            expect(model.getItemCount()).toBe(0)
        })

        it('adds an item whose value is within its price range', () => {
            model.startBox(center)
            expect(model.addItem(coat, 20)).toBe(true)

            const added = model.getBox().boxItems[0]
            expect(added.item).toEqual(coat)
            expect(added.donorValue).toBe(20)
        })

        it('accepts values exactly at the lower and upper bounds', () => {
            model.startBox(center)
            expect(model.addItem(coat, 10)).toBe(true)
            expect(model.addItem(coat, 40)).toBe(true)
        })

        it.each([
            ['above the upper bound', 9999],
            ['below the lower bound', 5],
            ['negative', -3],
            ['not a number', NaN],
            ['infinite', Infinity],
        ])('rejects a value that is %s', (_label, value) => {
            model.startBox(center)
            expect(model.addItem(coat, value)).toBe(false)
            expect(model.getItemCount()).toBe(0)
        })

        it('allows the same item twice, each with its own value and ID', () => {
            model.startBox(center)
            model.addItem(coat, 20)
            model.addItem(coat, 35)

            const items = model.getBox().boxItems
            expect(items).toHaveLength(2)
            expect(items[0].boxItemID).not.toBe(items[1].boxItemID)
            expect(items.map(i => i.donorValue)).toEqual([20, 35])
        })
    })

    describe('removing items', () => {
        beforeEach(() => {
            model.startBox(center)
            model.addItem(coat, 20)    // boxItemID 1
            model.addItem(coat, 30)    // boxItemID 2
            model.addItem(blanket, 10) // boxItemID 3
        })

        it('removes only the chosen entry, even among duplicates', () => {
            expect(model.removeBoxItem(1)).toBe(true)
            expect(model.getBox().boxItems.map(i => i.boxItemID)).toEqual([2, 3])
        })

        it('returns false for an ID that is not in the box', () => {
            expect(model.removeBoxItem(99)).toBe(false)
            expect(model.getItemCount()).toBe(3)
        })

        it('does not reuse the ID of a removed entry', () => {
            model.removeBoxItem(3)
            model.addItem(blanket, 15)
            expect(model.getBox().boxItems.map(i => i.boxItemID)).toEqual([1, 2, 4])
        })

        it('finds an entry by its ID', () => {
            expect(model.getBoxItem(2)?.donorValue).toBe(30)
            expect(model.getBoxItem(99)).toBeUndefined()
        })
    })

    describe('totals', () => {
        it('sums the donor values and counts the entries', () => {
            model.startBox(center)
            model.addItem(coat, 20)
            model.addItem(coat, 30)
            model.addItem(blanket, 10)

            expect(model.getItemCount()).toBe(3)
            expect(model.getTotalValue()).toBe(60)

            model.removeBoxItem(2)
            expect(model.getItemCount()).toBe(2)
            expect(model.getTotalValue()).toBe(30)
        })
    })

    describe('restoring a saved box', () => {
        it('restores the center and entries and keeps numbering unique', () => {
            model.startBox(center)
            model.addItem(coat, 20)
            model.addItem(blanket, 10)
            const saved = JSON.parse(JSON.stringify(model.getBox()))

            const restored = new BoxModel()
            expect(restored.loadBox(saved)).toBe(true)
            expect(restored.getBox()).toEqual(model.getBox())
            expect(restored.getTotalValue()).toBe(30)

            restored.addItem(coat, 30)
            expect(restored.getBox().boxItems.map(i => i.boxItemID)).toEqual([1, 2, 3])
        })

        it('rejects saved data that is not a usable box', () => {
            expect(model.loadBox({ center: null, boxItems: [{ boxItemID: 1, item: coat, donorValue: 20 }] })).toBe(false)
            expect(model.loadBox(null as never)).toBe(false)
            expect(model.hasBox()).toBe(false)
        })

        it('rejects duplicate box item IDs', () => {
    model.startBox(center)
    model.addItem(coat, 20)
    model.addItem(blanket, 10)

    const saved = model.getBox()
    saved.boxItems[1].boxItemID = saved.boxItems[0].boxItemID

    expect(model.loadBox(saved)).toBe(false)
})

        it('rejects invalid box item IDs', () => {
            model.startBox(center)
            model.addItem(coat, 20)

            const saved = model.getBox()
            saved.boxItems[0].boxItemID = -1

            expect(model.loadBox(saved)).toBe(false)
        })

        it('rejects malformed catalog items', () => {
            model.startBox(center)
            model.addItem(coat, 20)

            const saved = model.getBox()
            saved.boxItems[0].item.itemName = ''

            expect(model.loadBox(saved)).toBe(false)
        })

        it('rejects invalid catalog price ranges', () => {
            model.startBox(center)
            model.addItem(coat, 20)

            const saved = model.getBox()
            saved.boxItems[0].item.lowerPriceValue = 100

            expect(model.loadBox(saved)).toBe(false)
        })

        it('rejects invalid saved donation values', () => {
            model.startBox(center)
            model.addItem(coat, 20)

            const saved = model.getBox()
            saved.boxItems[0].donorValue = 999

            expect(model.loadBox(saved)).toBe(false)
        })

        it('rejects invalid donation centers', () => {
            model.startBox(center)

            const saved = model.getBox()
            saved.center!.name = ''

            expect(model.loadBox(saved)).toBe(false)
        })

        it('preserves the existing box when restoration fails', () => {
            model.startBox(center)
            model.addItem(coat, 20)

            const original = model.getBox()
            const invalid = model.getBox()

            invalid.boxItems[0].donorValue = -10

            expect(model.loadBox(invalid)).toBe(false)
            expect(model.getBox()).toEqual(original)
        })
    })

    describe('building the donation request', () => {
        it('returns null when there is no box or the box is empty', () => {
            expect(buildDonationRequest(model.getBox())).toBeNull()
            model.startBox(center)
            expect(buildDonationRequest(model.getBox())).toBeNull()
        })

        it('sends the center name and one entry per item, duplicates included', () => {
            model.startBox(center)
            model.addItem(coat, 20)
            model.addItem(coat, 35)
            model.addItem(blanket, 10)

            expect(buildDonationRequest(model.getBox())).toEqual({
                donationCenterName: center.name,
                items: [
                    { iid: coat.iid, value: 20 },
                    { iid: coat.iid, value: 35 },
                    { iid: blanket.iid, value: 10 },
                ],
            })
        })
    })

    describe('reading the box', () => {
        it('returns a copy that cannot change the real box', () => {
            model.startBox(center)
            model.addItem(coat, 20)

            const copy = model.getBox()
            copy.boxItems.pop()
            copy.center!.name = 'Changed'

            expect(model.getItemCount()).toBe(1)
            expect(model.getBox().center).toEqual(center)
            })

            it('protects nested item data returned by getBox', () => {
                model.startBox(center)
                model.addItem(coat, 20)

                const copy = model.getBox()
                copy.boxItems[0].item.itemName = 'Changed'

                expect(model.getBox().boxItems[0].item.itemName)
                    .toBe('Winter Coat')
            })

            it('protects internal data returned by getBoxItem', () => {
                model.startBox(center)
                model.addItem(coat, 20)

                const entry = model.getBoxItem(1)!
                entry.donorValue = 999
                entry.item.itemName = 'Changed'

                expect(model.getBoxItem(1)?.donorValue).toBe(20)
                expect(model.getBoxItem(1)?.item.itemName)
                    .toBe('Winter Coat')
            })

            it('protects against changes to the original catalog item', () => {
                model.startBox(center)

                const original = { ...coat }
                model.addItem(original, 20)
                original.itemName = 'Changed'

                expect(model.getBoxItem(1)?.item.itemName)
                    .toBe('Winter Coat')
            })

            it('protects restored boxes from changes to saved data', () => {
                model.startBox(center)
                model.addItem(coat, 20)

                const saved = model.getBox()
                const restored = new BoxModel()

                expect(restored.loadBox(saved)).toBe(true)

                saved.boxItems[0].item.itemName = 'Changed'
                saved.boxItems[0].donorValue = 999

                expect(restored.getBoxItem(1)?.item.itemName)
                    .toBe('Winter Coat')
                expect(restored.getBoxItem(1)?.donorValue).toBe(20)
            })
        })

    describe('validating new boxes and items', () => {
        it('rejects a donation center with an empty name', () => {
            expect(model.startBox({
                ...center,
                name: ''
            })).toBe(false)

            expect(model.hasBox()).toBe(false)
        })

        it('rejects a donation center with an empty address', () => {
            expect(model.startBox({
                ...center,
                address: ''
            })).toBe(false)

            expect(model.hasBox()).toBe(false)
        })

        it('rejects an invalid catalog item ID', () => {
            model.startBox(center)

            expect(model.addItem({
                ...coat,
                iid: -1
            }, 20)).toBe(false)
        })

        it('rejects an empty catalog item name', () => {
            model.startBox(center)

            expect(model.addItem({
                ...coat,
                itemName: ''
            }, 20)).toBe(false)
        })

        it('rejects an empty category name', () => {
            model.startBox(center)

            expect(model.addItem({
                ...coat,
                categoryName: ''
            }, 20)).toBe(false)
        })

        it('rejects a negative lower price bound', () => {
            model.startBox(center)

            expect(model.addItem({
                ...coat,
                lowerPriceValue: -10
            }, 20)).toBe(false)
        })

        it('rejects an inverted price range', () => {
            model.startBox(center)

            expect(model.addItem({
                ...coat,
                lowerPriceValue: 50,
                upperPriceValue: 10
            }, 20)).toBe(false)
        })

        it('rejects a non-finite price bound', () => {
            model.startBox(center)

            expect(model.addItem({
                ...coat,
                upperPriceValue: Infinity
            }, 20)).toBe(false)
        })

        it('does not consume an entry ID when validation fails', () => {
            model.startBox(center)

            expect(model.addItem(coat, -10)).toBe(false)
            expect(model.addItem(coat, 20)).toBe(true)
            expect(model.getBoxItem(1)?.donorValue).toBe(20)
            expect(model.getItemCount()).toBe(1)
        })
    })
})