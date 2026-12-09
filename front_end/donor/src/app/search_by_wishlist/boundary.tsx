import React from 'react'

export interface DonationCenter {
    name: string
    address: string
}

export interface CatalogItem {
    iid: number
    itemName: string
    categoryName: string
}

export default function SearchResults(props: {
    items: CatalogItem[]
    selectedIID: number | null
    donationCenters: DonationCenter[]
    searchedItemName: string
    errorMessage: string
    hasSearched: boolean
    isLoading: boolean
    isSearching: boolean
    onSelect: (iid: number | null) => void
    onSearch: () => void
}) {
    const [category, setCategory] = React.useState('')

    // Generates the available categories and their items.
    const categories = [
        ...new Set(props.items.map((item) => item.categoryName))
    ].sort()

    const itemsInCategory = props.items.filter(
        (item) => item.categoryName === category
    )

    // Disables selection while loading or searching.
    const busy = props.isLoading || props.isSearching

    // Resets the selected item when the category changes.
    function chooseCategory(name: string) {
        if (busy) return

        setCategory(name)
        props.onSelect(null)
    }

    const count = props.donationCenters.length

    const showResults =
        !busy &&
        props.errorMessage === '' &&
        props.hasSearched

    const cell = {
        border: '1px solid white',
        padding: '6px 12px',
        textAlign: 'left' as const
    }

    return (
        <div>
            <h1>Who wants what you have?</h1>

            <p>
                Pick an item to find the centers that have it
                on their wish list.
            </p>

            {/* Category selection */}
            <label>
                Category{' '}
                <select
                    value={category}
                    disabled={busy || categories.length === 0}
                    onChange={(e) => chooseCategory(e.target.value)}
                >
                    <option value="">Choose a category</option>

                    {categories.map((name) => (
                        <option key={name} value={name}>
                            {name}
                        </option>
                    ))}
                </select>
            </label>{' '}

            {/* Item selection */}
            <label>
                Item{' '}
                <select
                    value={props.selectedIID ?? ''}
                    disabled={busy || category === ''}
                    onChange={(e) =>
                        props.onSelect(
                            e.target.value === ''
                                ? null
                                : Number(e.target.value)
                        )
                    }
                >
                    <option value="">Choose an item</option>

                    {itemsInCategory.map((item) => (
                        <option key={item.iid} value={item.iid}>
                            {item.itemName}
                        </option>
                    ))}
                </select>
            </label>{' '}

            {/* Prevents repeated or invalid searches */}
            <button
                onClick={props.onSearch}
                disabled={busy || props.selectedIID === null}
            >
                {props.isSearching ? 'Searching...' : 'Search'}
            </button>

            {/* Catalog loading status */}
            {props.isLoading && (
                <p role="status">Loading item catalog...</p>
            )}

            {/* Empty catalog status */}
            {!props.isLoading &&
                props.items.length === 0 &&
                props.errorMessage === '' && (
                    <p>No catalog items are currently available.</p>
                )}

            {/* Search progress */}
            {props.isSearching && (
                <p role="status">
                    Searching for donation centers...
                </p>
            )}

            {/* API and validation errors */}
            {props.errorMessage !== '' && (
                <p role="alert">{props.errorMessage}</p>
            )}

            {/* Successful search with no matches */}
            {showResults && count === 0 && (
                <p>
                    No centers have &ldquo;{props.searchedItemName}&rdquo;
                    {' '}on their wish list.
                </p>
            )}

            {/* Successful search with matching centers */}
            {showResults && count > 0 && (
                <div>
                    <p>
                        <b>
                            {count}{' '}
                            {count === 1
                                ? 'center has'
                                : 'centers have'}
                        </b>
                        {' '}&ldquo;{props.searchedItemName}&rdquo;
                        {' '}on their wish list.
                    </p>

                    <table style={{
                        borderCollapse: 'collapse',
                        marginTop: '10px'
                    }}>
                        <thead>
                            <tr>
                                <th style={cell}>Name</th>
                                <th style={cell}>Street Address</th>
                            </tr>
                        </thead>

                        <tbody>
                            {props.donationCenters.map((dc, index) => (
                                <tr key={JSON.stringify([
                                    dc.name,
                                    dc.address,
                                    index
                                ])}>
                                    <td style={cell}>{dc.name}</td>
                                    <td style={cell}>{dc.address}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    )
}