import test from 'node:test'
import assert from 'node:assert/strict'

import {
    completeBox,
    completeBoxWithLock
} from '../lib/completeBoxDonation/completeBoxDonation.mjs'

// Creates a valid donation request for testing.
function validRequest() {
    return {
        donationCenterName: 'Test Center',
        items: [
            { iid: 1, value: 25 }
        ]
    }
}

// Creates a mock database without connecting to AWS.
function mockDatabase(options = {}) {
    const calls = []

    return {
        calls,

        async execute(sql, values) {
            calls.push({ sql, values })

            if (sql.includes('FROM donation_centers')) {
                return [options.centers ?? [
                    { matches: 1, activeMatches: 1 }
                ]]
            }

            if (sql.includes('FROM category_items')) {
                return [options.catalog ?? [
                    {
                        iid: 1,
                        itemName: 'Coat',
                        lowValue: 10,
                        highValue: 40
                    }
                ]]
            }

            if (sql.includes('INSERT INTO donated_items')) {
                return [{ affectedRows: values.length / 3 }]
            }

            throw new Error(`Unexpected SQL: ${sql}`)
        }
    }
}

// Verify that a valid donation is recorded correctly.
test('Successfully completes a valid donation', async () => {
    const db = mockDatabase()

    const result = await completeBox(db, validRequest())

    assert.deepEqual(result, {
        donationCenterName: 'Test Center',
        itemCount: 1,
        totalValue: 25
    })

    assert.equal(db.calls.length, 3)

    assert.ok(
        db.calls[2].sql.includes('INSERT INTO donated_items')
    )

    assert.deepEqual(
        db.calls[2].values,
        ['Test Center', 25, 1]
    )
})

// Invalid requests must be rejected before accessing the database.
const invalidRequests = [
    ['Missing request', undefined],
    ['Missing donation center', { items: [{ iid: 1, value: 25 }] }],
    ['Empty donation center', { ...validRequest(), donationCenterName: '' }],
    ['Whitespace donation center', { ...validRequest(), donationCenterName: '   ' }],
    ['Numeric donation center', { ...validRequest(), donationCenterName: 123 }],
    ['Missing items', { donationCenterName: 'Test Center' }],
    ['Empty box', { ...validRequest(), items: [] }],
    ['Invalid items array', { ...validRequest(), items: {} }]
]

for (const [description, request] of invalidRequests) {
    test(`Rejects ${description}`, async () => {
        const db = mockDatabase()

        await assert.rejects(
            () => completeBox(db, request)
        )

        // Invalid requests must not execute any SQL.
        assert.equal(db.calls.length, 0)
    })
}

// Reject invalid catalog item IDs.
const invalidIDs = [
    null,
    undefined,
    '',
    '1',
    0,
    -1,
    1.5,
    NaN,
    Infinity,
    true,
    Number.MAX_SAFE_INTEGER + 1
]

for (const iid of invalidIDs) {
    test(`Rejects invalid item ID: ${String(iid)}`, async () => {
        const db = mockDatabase()

        await assert.rejects(
            () => completeBox(db, {
                ...validRequest(),
                items: [{ iid, value: 25 }]
            }),
            /positive integer/
        )

        assert.equal(db.calls.length, 0)
    })
}

// Reject invalid donation values.
const invalidValues = [
    null,
    undefined,
    '',
    '25',
    -1,
    NaN,
    Infinity,
    -Infinity,
    true
]

for (const value of invalidValues) {
    test(`Rejects invalid donation value: ${String(value)}`, async () => {
        const db = mockDatabase()

        await assert.rejects(
            () => completeBox(db, {
                ...validRequest(),
                items: [{ iid: 1, value }]
            }),
            /valid value/
        )

        assert.equal(db.calls.length, 0)
    })
}

// Reject missing, inactive, and ambiguous donation centers.
const invalidCenters = [
    ['Nonexistent center', 0, 0, /was not found/],
    ['Inactive center', 1, 0, /was not found/],
    ['Two active centers', 2, 2, /More than one/],
    ['Active and inactive duplicate centers', 2, 1, /More than one/],
    ['Two inactive centers', 2, 0, /was not found/]
]

for (const [description, matches, activeMatches, expectedError] of invalidCenters) {
    test(`Rejects ${description}`, async () => {
        const db = mockDatabase({
            centers: [{ matches, activeMatches }]
        })

        await assert.rejects(
            () => completeBox(db, validRequest()),
            expectedError
        )

        // Only the donation center lookup should execute.
        assert.equal(db.calls.length, 1)

        assert.ok(
            db.calls[0].sql.includes('FROM donation_centers')
        )
    })
}

// Verify that surrounding whitespace is removed from center names.
test('Trims donation center name', async () => {
    const db = mockDatabase()

    const result = await completeBox(db, {
        ...validRequest(),
        donationCenterName: '  Test Center  '
    })

    assert.equal(result.donationCenterName, 'Test Center')
    assert.deepEqual(db.calls[0].values, ['Test Center'])
    assert.deepEqual(db.calls[2].values, ['Test Center', 25, 1])
})

// Creates a valid catalog record with optional overrides.
function catalogItem(overrides = {}) {
    return {
        iid: 1,
        itemName: 'Coat',
        lowValue: 10,
        highValue: 40,
        ...overrides
    }
}

// Reject missing catalog items.
test('Rejects missing catalog item', async () => {
    const db = mockDatabase({ catalog: [] })

    await assert.rejects(
        () => completeBox(db, validRequest()),
        /not in the catalog/
    )

    assert.equal(db.calls.length, 2)
})

// Reject duplicate catalog records.
test('Rejects duplicate catalog item IDs', async () => {
    const db = mockDatabase({
        catalog: [
            catalogItem(),
            catalogItem({ itemName: 'Jacket' })
        ]
    })

    await assert.rejects(
        () => completeBox(db, validRequest()),
        /duplicate catalog records/
    )

    assert.equal(db.calls.length, 2)
})

// Reject invalid catalog price ranges.
const invalidRanges = [
    ['Null minimum', null, 40],
    ['Null maximum', 10, null],
    ['Undefined minimum', undefined, 40],
    ['Undefined maximum', 10, undefined],
    ['Negative minimum', -10, 40],
    ['Negative maximum', 10, -40],
    ['Reversed range', 40, 10],
    ['Nonnumeric minimum', 'invalid', 40],
    ['Nonnumeric maximum', 10, 'invalid'],
    ['Infinite minimum', Infinity, 40],
    ['Infinite maximum', 10, Infinity]
]

for (const [description, lowValue, highValue] of invalidRanges) {
    test(`Rejects invalid catalog range: ${description}`, async () => {
        const db = mockDatabase({
            catalog: [catalogItem({ lowValue, highValue })]
        })

        await assert.rejects(
            () => completeBox(db, validRequest()),
            /invalid catalog price range/
        )

        // No donation should be inserted.
        assert.equal(db.calls.length, 2)
    })
}

// Reject values outside the allowed range.
for (const value of [9, 41]) {
    test(`Rejects out-of-range donation value: ${value}`, async () => {
        const db = mockDatabase()

        await assert.rejects(
            () => completeBox(db, {
                ...validRequest(),
                items: [{ iid: 1, value }]
            }),
            /must be between/
        )

        assert.equal(db.calls.length, 2)
    })
}

// Accept values exactly at the minimum and maximum.
for (const value of [10, 40]) {
    test(`Accepts boundary donation value: ${value}`, async () => {
        const db = mockDatabase()

        const result = await completeBox(db, {
            ...validRequest(),
            items: [{ iid: 1, value }]
        })

        assert.equal(result.totalValue, value)
        assert.equal(db.calls.length, 3)
        assert.deepEqual(
            db.calls[2].values,
            ['Test Center', value, 1]
        )
    })
}

// MySQL may return DECIMAL columns as strings.
test('Accepts numeric database strings', async () => {
    const db = mockDatabase({
        catalog: [
            catalogItem({
                iid: '1',
                lowValue: '10',
                highValue: '40'
            })
        ]
    })

    const result = await completeBox(db, validRequest())

    assert.equal(result.totalValue, 25)
    assert.equal(db.calls.length, 3)
})

// Verify that multiple different items are recorded together.
test('Completes a donation with multiple different items', async () => {
    const db = mockDatabase({
        catalog: [
            catalogItem(),
            catalogItem({
                iid: 2,
                itemName: 'Blanket',
                lowValue: 5,
                highValue: 20
            })
        ]
    })

    const result = await completeBox(db, {
        ...validRequest(),
        items: [
            { iid: 1, value: 25 },
            { iid: 2, value: 15 }
        ]
    })

    assert.equal(result.itemCount, 2)
    assert.equal(result.totalValue, 40)
    assert.equal(db.calls.length, 3)

    // Both items must be inserted using one SQL statement.
    assert.deepEqual(db.calls[2].values, [
        'Test Center', 25, 1,
        'Test Center', 15, 2
    ])
})

// Allow multiple copies of the same catalog item.
test('Completes a donation with repeated items', async () => {
    const db = mockDatabase()

    const result = await completeBox(db, {
        ...validRequest(),
        items: [
            { iid: 1, value: 25 },
            { iid: 1, value: 15 },
            { iid: 1, value: 10 }
        ]
    })

    assert.equal(result.itemCount, 3)
    assert.equal(result.totalValue, 50)

    // The catalog should only look up the unique item ID.
    assert.deepEqual(db.calls[1].values, [1])

    assert.deepEqual(db.calls[2].values, [
        'Test Center', 25, 1,
        'Test Center', 15, 1,
        'Test Center', 10, 1
    ])
})

// Reject the entire donation if one item has an invalid value.
test('Rejects entire donation when one item is invalid', async () => {
    const db = mockDatabase()

    await assert.rejects(
        () => completeBox(db, {
            ...validRequest(),
            items: [
                { iid: 1, value: 25 },
                { iid: 1, value: 100 }
            ]
        }),
        /must be between/
    )

    // No items should be inserted.
    assert.equal(db.calls.length, 2)
})

// Reject the entire donation if one item is missing.
test('Rejects entire donation when one item is missing', async () => {
    const db = mockDatabase()

    await assert.rejects(
        () => completeBox(db, {
            ...validRequest(),
            items: [
                { iid: 1, value: 25 },
                { iid: 999, value: 15 }
            ]
        }),
        /not in the catalog/
    )

    assert.equal(db.calls.length, 2)
})

// Allow zero-value donations when permitted by the catalog.
test('Accepts zero-value donation within catalog range', async () => {
    const db = mockDatabase({
        catalog: [
            catalogItem({ lowValue: 0 })
        ]
    })

    const result = await completeBox(db, {
        ...validRequest(),
        items: [{ iid: 1, value: 0 }]
    })

    assert.equal(result.itemCount, 1)
    assert.equal(result.totalValue, 0)
    assert.deepEqual(db.calls[2].values, [
        'Test Center', 0, 1
    ])
})

// Creates a mock dedicated database connection.
function mockLockedDatabase(options = {}) {
    const db = mockDatabase(options)
    const operations = []

    const connection = {
        async execute(sql, values) {
            if (sql.includes('GET_LOCK')) {
                operations.push('acquire')

                if (options.acquireError) {
                    throw new Error('Lock acquisition failed')
                }

                return [[{
                    acquired: 'acquired' in options ? options.acquired : 1
                }]]
            }

            if (sql.includes('RELEASE_LOCK')) {
                operations.push('unlock')

                if (options.releaseError) {
                    throw new Error('Lock release failed')
                }

                return [[{
                    released: 'released' in options ? options.released : 1
                }]]
            }

            operations.push('query')

            if (
                options.insertError &&
                sql.includes('INSERT INTO donated_items')
            ) {
                throw new Error('Insert failed')
            }

            return db.execute(sql, values)
        },

        release() {
            operations.push('release')
        },

        destroy() {
            operations.push('destroy')
        }
    }

    return {
        operations,
        calls: db.calls,

        async getConnection() {
            operations.push('connect')
            return connection
        }
    }
}

// Successful donations must acquire and release the lock.
test('Acquires and releases lock on successful donation', async () => {
    const db = mockLockedDatabase()

    const result = await completeBoxWithLock(db, validRequest())

    assert.equal(result.totalValue, 25)

    assert.deepEqual(db.operations, [
        'connect',
        'acquire',
        'query',
        'query',
        'query',
        'unlock',
        'release'
    ])
})

// Reject donations when the catalog lock is unavailable.
test('Rejects donation when catalog is busy', async () => {
    const db = mockLockedDatabase({ acquired: 0 })

    await assert.rejects(
        () => completeBoxWithLock(db, validRequest()),
        /catalog is busy/
    )

    assert.deepEqual(db.operations, [
        'connect',
        'acquire',
        'release'
    ])

    assert.equal(db.calls.length, 0)
})

// Release the lock even when donation validation fails.
test('Releases lock after validation failure', async () => {
    const db = mockLockedDatabase()

    await assert.rejects(
        () => completeBoxWithLock(db, {
            ...validRequest(),
            items: []
        }),
        /box is empty/
    )

    assert.deepEqual(db.operations, [
        'connect',
        'acquire',
        'unlock',
        'release'
    ])
})

// Release the lock even when database insertion fails.
test('Releases lock after insertion failure', async () => {
    const db = mockLockedDatabase({ insertError: true })

    await assert.rejects(
        () => completeBoxWithLock(db, validRequest()),
        /Insert failed/
    )

    assert.deepEqual(db.operations, [
        'connect',
        'acquire',
        'query',
        'query',
        'query',
        'unlock',
        'release'
    ])
})

// Destroy the connection when lock acquisition is uncertain.
test('Destroys connection after lock acquisition error', async () => {
    const db = mockLockedDatabase({ acquireError: true })

    await assert.rejects(
        () => completeBoxWithLock(db, validRequest()),
        /Lock acquisition failed/
    )

    assert.deepEqual(db.operations, [
        'connect',
        'acquire',
        'destroy'
    ])

    assert.equal(db.calls.length, 0)
})

// Discard the connection if lock cleanup fails.
test('Destroys connection after lock release failure', async () => {
    const db = mockLockedDatabase({ releaseError: true })

    const result = await completeBoxWithLock(db, validRequest())

    assert.equal(result.totalValue, 25)

    assert.deepEqual(db.operations, [
        'connect',
        'acquire',
        'query',
        'query',
        'query',
        'unlock',
        'destroy'
    ])
})

// Reject uncertain lock acquisition responses.
for (const acquired of [null, undefined, 2, 'invalid']) {
    test(`Rejects uncertain lock acquisition: ${acquired}`, async () => {
        const db = mockLockedDatabase({ acquired })

        await assert.rejects(
            () => completeBoxWithLock(db, validRequest()),
            /Unable to determine catalog lock status/
        )

        assert.deepEqual(db.operations, [
            'connect',
            'acquire',
            'destroy'
        ])

        assert.equal(db.calls.length, 0)
    })
}

// Destroy connections when lock release cannot be confirmed.
for (const released of [null, undefined, 0]) {
    test(`Handles uncertain lock release: ${released}`, async () => {
        const db = mockLockedDatabase({ released })

        const result = await completeBoxWithLock(db, validRequest())

        assert.equal(result.totalValue, 25)

        assert.deepEqual(db.operations, [
            'connect',
            'acquire',
            'query',
            'query',
            'query',
            'unlock',
            'destroy'
        ])
    })
}