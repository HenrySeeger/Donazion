'use client'
import React from 'react'
import { Box, BoxModel, DonationCenter, Item } from '../model/box'

const STORAGE_KEY = 'donazion-box'
const NO_BOX: Box = { center: null, boxItems: [] }

// Holds the one BoxModel for the donor app, and tells React when it changes.
function createBoxStore() {
    const model = new BoxModel()
    const listeners = new Set<() => void>()
    let snapshot: Box = NO_BOX
    let restored = false

    function restore() {
        if (restored || typeof window === 'undefined') return
        restored = true
        try {
            const saved = sessionStorage.getItem(STORAGE_KEY)
            if (saved != null && model.loadBox(JSON.parse(saved))) {
                snapshot = model.getBox()
            }
        } catch {
            // Unreadable saved data: start with no box.
        }
    }

    // Runs one change on the model, then publishes a fresh copy of the box.
    function change<T>(action: (model: BoxModel) => T): T {
        restore()
        const result = action(model)
        snapshot = model.getBox()
        try {
            sessionStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot))
        } catch {
            // Storage unavailable or full: the box still works until the tab closes.
        }
        listeners.forEach((listener) => listener())
        return result
    }

    return {
        subscribe(listener: () => void) {
            listeners.add(listener)
            return () => { listeners.delete(listener) }
        },
        getSnapshot() {
            restore()
            return snapshot
        },
        getServerSnapshot() {
            return NO_BOX
        },
        change,
    }
}

interface BoxContextValue {
    box: Box
    itemCount: number
    totalValue: number
    completing: boolean
    beginSubmission: () => boolean
    finishSubmission: (success: boolean) => void
    startBox: (center: DonationCenter) => boolean
    addItem: (item: Item, donorValue: number) => boolean
    removeItem: (boxItemID: number) => boolean
    clearBox: () => void
}

const BoxContext = React.createContext<BoxContextValue | null>(null)

export function BoxProvider(props: { children: React.ReactNode }) {
    const [store] = React.useState(createBoxStore)
    const [completing, setCompleting] = React.useState(false)
    const submissionLock = React.useRef(false)
    const box = React.useSyncExternalStore(store.subscribe, store.getSnapshot, store.getServerSnapshot)

    const value: BoxContextValue = {
        box: box,
        itemCount: box.boxItems.length,
        totalValue: box.boxItems.reduce(
            (total, i) => total + i.donorValue, 0
        ),

        completing: completing,

        // Acquire the submission lock immediately.
        beginSubmission: () => {
            if (submissionLock.current)
                return false

            const currentBox = store.getSnapshot()

            if (
                currentBox.center == null ||
                currentBox.boxItems.length === 0
            )
                return false

            submissionLock.current = true
            setCompleting(true)

            return true
        },

        // Release the lock after the request finishes.
        finishSubmission: (success) => {
            if (!submissionLock.current)
                return

            try {
                // Only clear the box after confirmed success.
                if (success) {
                    store.change((model) => model.clearBox())
                }
            } finally {
                submissionLock.current = false
                setCompleting(false)
            }
        },

        // Prevent box modifications during submission.
        startBox: (center) => {
            if (submissionLock.current)
                return false

            return store.change((model) => model.startBox(center))
        },

        addItem: (item, donorValue) => {
            if (submissionLock.current)
                return false

            return store.change(
                (model) => model.addItem(item, donorValue)
            )
        },

        removeItem: (boxItemID) => {
            if (submissionLock.current)
                return false

            return store.change(
                (model) => model.removeBoxItem(boxItemID)
            )
        },

        clearBox: () => {
            if (submissionLock.current)
                return

            store.change((model) => model.clearBox())
        },
    }

    return <BoxContext.Provider value={value}>{props.children}</BoxContext.Provider>
}

export function useBox(): BoxContextValue {
    const value = React.useContext(BoxContext)
    if (value == null) {
        throw new Error('useBox must be used inside <BoxProvider>')
    }
    return value
}