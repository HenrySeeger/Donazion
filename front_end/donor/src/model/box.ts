export interface Item {
    iid: number
    itemName: string
    categoryName: string
    upperPriceValue: number
    lowerPriceValue: number
}

export interface BoxItem {
    boxItemID: number // assigned by system when added to box
    item: Item
    donorValue: number // assigned by donor when added to box
}

export interface DonationCenter {
    name: string
    address: string
}

export interface Box {
    center: DonationCenter | null // null means no box in progress
    boxItems: BoxItem[]
}

// What Complete Box Donation sends to the server: the center and, per entry, the catalog item and its value.
export interface DonationRequest {
    donationCenterName: string
    items: { iid: number, value: number }[]
}

export function buildDonationRequest(box: Box): DonationRequest | null {
    if (box.center == null || box.boxItems.length === 0)
        return null

    return {
        donationCenterName: box.center.name,
        items: box.boxItems.map(i => ({ iid: i.item.iid, value: i.donorValue })),
    }
}

export class BoxModel {
    private nextID = 1
    private box: Box = {
        center: null,
        boxItems: [],
    }

    // Box init. Refused while a box is already in progress
    startBox(center: DonationCenter): boolean {
        if (this.box.center != null)
            return false

        this.box.center = { ...center }

        return true
    }

    // Cancels the box in progress so a new one can be started
    clearBox(): void {
        this.box = { center: null, boxItems: [] }
        this.nextID = 1
    }

    // Restores a box that was saved earlier
    // Returns false and changes nothing if the saved data is not a usable box
    loadBox(saved: Box): boolean {
        if (saved == null || !Array.isArray(saved.boxItems))
            return false

        if (saved.center == null && saved.boxItems.length > 0)
            return false

        this.box = {
            center: saved.center == null ? null : { ...saved.center },
            boxItems: saved.boxItems.map(i => ({ ...i })),
        }
        // Continue numbering after the highest ID already in the box
        this.nextID = this.box.boxItems.reduce((max, i) => Math.max(max, i.boxItemID), 0) + 1

        return true
    }

    addItem(item: Item, donorValue: number): boolean {
        if (this.box.center == null)
            return false

        if (!Number.isFinite(donorValue) || donorValue < 0)
            return false

        if (donorValue > item.upperPriceValue || donorValue < item.lowerPriceValue)
            return false

        const newBoxItem: BoxItem = {
            boxItemID: this.nextID,
            item: item,
            donorValue: donorValue,
        }

        this.box.boxItems.push(newBoxItem)
        this.nextID++

        return true
    }

    getBoxItem(boxItemID: number): BoxItem | undefined {
        return this.box.boxItems.find(i => i.boxItemID === boxItemID)
    }

    removeBoxItem(boxItemID: number): boolean {
        const index = this.box.boxItems.findIndex(i => i.boxItemID === boxItemID)

        if (index === -1)
            return false

        this.box.boxItems.splice(index, 1)

        return true
    }

    hasBox(): boolean {
        return this.box.center != null
    }

    // Returns a copy, so callers cannot change the box behind the model's back
    getBox(): Box {
        return {
            center: this.box.center == null ? null : { ...this.box.center },
            boxItems: this.box.boxItems.map(i => ({ ...i })),
        }
    }

    getItemCount(): number {
        return this.box.boxItems.length
    }

    // Fair market value of the box: the sum of the donor's values
    getTotalValue(): number {
        return this.box.boxItems.reduce((total, i) => total + i.donorValue, 0)
    }
}