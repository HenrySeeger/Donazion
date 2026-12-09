'use client'

import React from 'react'
import SearchResults, { DonationCenter, CatalogItem } from './boundary'
import DonorTabs from '../donor_tabs'
import { loadWishlistCatalog, searchWishlist } from './wishlistApi'

export default function Home() {
    const [donationCenters, setDonationCenters] =
        React.useState<DonationCenter[]>([])

    const [selectedIID, setSelectedIID] =
        React.useState<number | null>(null)

    const [errorMessage, setErrorMessage] = React.useState('')
    const [hasSearched, setHasSearched] = React.useState(false)
    const [searchedItemName, setSearchedItemName] = React.useState('')
    const [items, setItems] = React.useState<CatalogItem[]>([])

    const [isLoading, setIsLoading] = React.useState(true)
    const [isSearching, setIsSearching] = React.useState(false)

    // Prevents multiple simultaneous search requests.
    const searchLock = React.useRef(false)

    // Loads the validated catalog when the page opens.
    React.useEffect(() => {
        let cancelled = false

        async function loadItems() {
            try {
                const catalog = await loadWishlistCatalog()

                if (!cancelled) {
                    setItems(catalog)
                    setErrorMessage('')
                }
            } catch (error) {
                if (!cancelled) {
                    setErrorMessage(
                        error instanceof Error
                            ? error.message
                            : 'Could not load the item list.'
                    )
                }
            } finally {
                if (!cancelled) {
                    setIsLoading(false)
                }
            }
        }

        loadItems()

        return () => {
            cancelled = true
        }
    }, [])

    // Clears previous results when the selected item changes.
    function selectItem(iid: number | null) {
        if (searchLock.current || isLoading) {
            return
        }

        setSelectedIID(iid)
        setDonationCenters([])
        setHasSearched(false)
        setSearchedItemName('')
        setErrorMessage('')
    }

    // Searches for donation centers requesting the selected item.
    async function searchByItem() {
        if (searchLock.current || isLoading) {
            return
        }

        const selectedItem = items.find(
            (item) => item.iid === selectedIID
        )

        if (!selectedItem) {
            setDonationCenters([])
            setErrorMessage('Choose an item to search for.')
            setHasSearched(false)
            return
        }

        // Locks the search until the request finishes.
        searchLock.current = true
        setIsSearching(true)

        // Clears results from previous searches.
        setDonationCenters([])
        setErrorMessage('')
        setHasSearched(false)
        setSearchedItemName(selectedItem.itemName)

        try {
            const centers = await searchWishlist(selectedItem.iid)

            setDonationCenters(centers)
            setHasSearched(true)
        } catch (error) {
            setDonationCenters([])
            setHasSearched(false)

            setErrorMessage(
                error instanceof Error
                    ? error.message
                    : 'Could not reach the server. Please try again.'
            )
        } finally {
            searchLock.current = false
            setIsSearching(false)
        }
    }

    return (
        <div>
            <DonorTabs current="/search_by_wishlist" />

            <SearchResults
                items={items}
                selectedIID={selectedIID}
                searchedItemName={searchedItemName}
                donationCenters={donationCenters}
                errorMessage={errorMessage}
                hasSearched={hasSearched}
                isLoading={isLoading}
                isSearching={isSearching}
                onSelect={selectItem}
                onSearch={searchByItem}
            />
        </div>
    )
}