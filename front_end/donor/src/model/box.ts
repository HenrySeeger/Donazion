export interface Item {
    iid: number
    itemName: string
    categoryName: string
    upperPriceValue: number
    lowerPriceValue: number
}

export interface BoxItem {
    boxItemID: number // assigned by system when added to box
    item: Item,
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

        // Reject invalid donation center information.
        if (
            center == null ||
            typeof center.name !== 'string' ||
            center.name.trim() === '' ||
            typeof center.address !== 'string' ||
            center.address.trim() === ''
        )
            return false

        this.box.center = { ...center }
        return true
    }

    // Cancels the box in progress so a new one can be started
    clearBox(): void {
        this.box = { center: null, boxItems: [] }
        this.nextID = 1
    }

    // Restores a saved box only if all its data is valid.
    loadBox(saved: Box): boolean {
        if (saved == null || !Array.isArray(saved.boxItems))
            return false

        // A box without a center cannot contain items.
        if (saved.center == null && saved.boxItems.length > 0)
            return false

        // Validate the donation center.
        if (saved.center != null) {
            if (
                typeof saved.center.name !== 'string' ||
                saved.center.name.trim() === '' ||
                typeof saved.center.address !== 'string' ||
                saved.center.address.trim() === ''
            )
                return false
        }

        const usedIDs = new Set<number>()

        // Validate every saved item before modifying the model.
        for (const entry of saved.boxItems) {
            if (entry == null || entry.item == null)
                return false

            if (
                !Number.isSafeInteger(entry.boxItemID) ||
                entry.boxItemID <= 0 ||
                entry.boxItemID >= Number.MAX_SAFE_INTEGER ||
                usedIDs.has(entry.boxItemID)
            )
                return false

            usedIDs.add(entry.boxItemID)

            const item = entry.item

            // Validate catalog item information.
            if (
                !Number.isSafeInteger(item.iid) ||
                item.iid <= 0 ||
                typeof item.itemName !== 'string' ||
                item.itemName.trim() === '' ||
                typeof item.categoryName !== 'string' ||
                item.categoryName.trim() === ''
            )
                return false

            // Validate catalog price ranges.
            if (
                !Number.isFinite(item.lowerPriceValue) ||
                !Number.isFinite(item.upperPriceValue) ||
                item.lowerPriceValue < 0 ||
                item.upperPriceValue < item.lowerPriceValue
            )
                return false

            // Validate the donor's assigned value.
            if (
                !Number.isFinite(entry.donorValue) ||
                entry.donorValue < item.lowerPriceValue ||
                entry.donorValue > item.upperPriceValue
            )
                return false
        }

        // Restore only after every validation has passed.
        this.box = {
            center: saved.center == null
                ? null
                : { ...saved.center },

            boxItems: saved.boxItems.map(i => ({
                ...i,
                item: { ...i.item }
            })),
        }

        // Continue numbering after the highest existing ID.
        this.nextID = this.box.boxItems.reduce(
            (max, i) => Math.max(max, i.boxItemID), 0
        ) + 1

        return true
    }

    addItem(item: Item, donorValue: number): boolean {
        if (this.box.center == null)
            return false

        // Validate the catalog item.
        if (
            item == null ||
            !Number.isSafeInteger(item.iid) ||
            item.iid <= 0 ||
            typeof item.itemName !== 'string' ||
            item.itemName.trim() === '' ||
            typeof item.categoryName !== 'string' ||
            item.categoryName.trim() === ''
        )
            return false

        // Validate the catalog price range.
        if (
            !Number.isFinite(item.lowerPriceValue) ||
            !Number.isFinite(item.upperPriceValue) ||
            item.lowerPriceValue < 0 ||
            item.upperPriceValue < item.lowerPriceValue
        )
            return false

        // Validate the assigned donation value.
        if (!Number.isFinite(donorValue) || donorValue < 0)
            return false

        if (
            donorValue > item.upperPriceValue ||
            donorValue < item.lowerPriceValue
        )
            return false

        // Prevent invalid or overflowing entry IDs.
        if (
            !Number.isSafeInteger(this.nextID) ||
            this.nextID <= 0 ||
            this.nextID >= Number.MAX_SAFE_INTEGER
        )
            return false

        const newBoxItem: BoxItem = {
            boxItemID: this.nextID,
            item: { ...item },
            donorValue: donorValue,
        }

        this.box.boxItems.push(newBoxItem)
        this.nextID++

        return true
    }

    getBoxItem(boxItemID: number): BoxItem | undefined {
        const entry = this.box.boxItems.find(
            i => i.boxItemID === boxItemID
        )

        // Return a copy to protect the internal model.
        return entry === undefined
            ? undefined
            : { ...entry, item: { ...entry.item } }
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
            boxItems: this.box.boxItems.map(i => ({
                ...i,
                item: { ...i.item }
            })),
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