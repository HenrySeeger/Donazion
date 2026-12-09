import { test } from 'node:test'
import assert from 'node:assert/strict'
import { listCategoryItems } from '../lib/listCategoryItems/listCategoryItems.mjs'

// Represents a valid catalog record returned by MySQL.
const validRow = {
    iid: '1',
    itemName: 'Winter Coat',
    categoryName: 'Clothing',
    lowerPriceValue: '10',
    upperPriceValue: '40'
}

// Creates a mock database connection.
function mockDatabase(rows) {
    return {
        async execute() {
            return [rows]
        }
    }
}

// Verifies that invalid database records return
// a generic error without exposing internal details.
async function assertInvalidRows(rows) {
    const response = await listCategoryItems(mockDatabase(rows))

    assert.equal(response.statusCode, 500)

    assert.deepEqual(JSON.parse(response.body), {
        error: 'Unable to retrieve category items.'
    })
}

// Successful catalog retrieval.
test('Returns valid catalog items with numeric values', async () => {
    const response = await listCategoryItems(
        mockDatabase([validRow])
    )

    assert.equal(response.statusCode, 200)

    assert.deepEqual(JSON.parse(response.body), {
        items: [{
            iid: 1,
            itemName: 'Winter Coat',
            categoryName: 'Clothing',
            lowerPriceValue: 10,
            upperPriceValue: 40
        }]
    })
})

test('Accepts numeric database values', async () => {
    const response = await listCategoryItems(
        mockDatabase([{
            ...validRow,
            iid: 1,
            lowerPriceValue: 10,
            upperPriceValue: 40
        }])
    )

    assert.equal(response.statusCode, 200)
})

test('Returns an empty catalog when no items exist', async () => {
    const response = await listCategoryItems(mockDatabase([]))

    assert.equal(response.statusCode, 200)
    assert.deepEqual(JSON.parse(response.body), { items: [] })
})

test('Returns multiple valid catalog items', async () => {
    const response = await listCategoryItems(
        mockDatabase([
            validRow,
            {
                ...validRow,
                iid: '2',
                itemName: 'Blanket'
            }
        ])
    )

    assert.equal(response.statusCode, 200)
    assert.equal(JSON.parse(response.body).items.length, 2)
})

test('Accepts a zero minimum value', async () => {
    const response = await listCategoryItems(
        mockDatabase([{
            ...validRow,
            lowerPriceValue: '0'
        }])
    )

    assert.equal(response.statusCode, 200)
    assert.equal(
        JSON.parse(response.body).items[0].lowerPriceValue,
        0
    )
})

test('Accepts equal minimum and maximum values', async () => {
    const response = await listCategoryItems(
        mockDatabase([{
            ...validRow,
            lowerPriceValue: '20',
            upperPriceValue: '20'
        }])
    )

    assert.equal(response.statusCode, 200)
})

test('Accepts decimal price values', async () => {
    const response = await listCategoryItems(
        mockDatabase([{
            ...validRow,
            lowerPriceValue: '10.25',
            upperPriceValue: '40.75'
        }])
    )

    assert.equal(response.statusCode, 200)

    const item = JSON.parse(response.body).items[0]

    assert.equal(item.lowerPriceValue, 10.25)
    assert.equal(item.upperPriceValue, 40.75)
})

// Invalid catalog item IDs.
const invalidIDs = [
    ['null', null],
    ['undefined', undefined],
    ['empty string', ''],
    ['whitespace', '   '],
    ['zero', '0'],
    ['negative', '-1'],
    ['decimal', '1.5'],
    ['nonnumeric', 'abc'],
    ['boolean', true],
    ['infinite', Infinity],
    ['unsafe integer', Number.MAX_SAFE_INTEGER + 1]
]

for (const [description, iid] of invalidIDs) {
    test(`Rejects invalid item ID: ${description}`, async () => {
        await assertInvalidRows([{ ...validRow, iid }])
    })
}

// Invalid minimum and maximum values.
const invalidValues = [
    ['null', null],
    ['undefined', undefined],
    ['empty string', ''],
    ['whitespace', '   '],
    ['negative', '-1'],
    ['nonnumeric', 'abc'],
    ['boolean', true],
    ['infinite', Infinity],
    ['NaN', NaN]
]

for (const [description, value] of invalidValues) {
    test(`Rejects invalid minimum: ${description}`, async () => {
        await assertInvalidRows([{
            ...validRow,
            lowerPriceValue: value
        }])
    })

    test(`Rejects invalid maximum: ${description}`, async () => {
        await assertInvalidRows([{
            ...validRow,
            upperPriceValue: value
        }])
    })
}

test('Rejects a reversed price range', async () => {
    await assertInvalidRows([{
        ...validRow,
        lowerPriceValue: '50',
        upperPriceValue: '10'
    }])
})

// Invalid item and category names.
const invalidNames = [
    ['null', null],
    ['undefined', undefined],
    ['empty string', ''],
    ['whitespace', '   '],
    ['numeric', 123]
]

for (const [description, value] of invalidNames) {
    test(`Rejects invalid item name: ${description}`, async () => {
        await assertInvalidRows([{
            ...validRow,
            itemName: value
        }])
    })

    test(`Rejects invalid category name: ${description}`, async () => {
        await assertInvalidRows([{
            ...validRow,
            categoryName: value
        }])
    })
}

// Duplicate item IDs.
test('Rejects duplicate catalog item IDs', async () => {
    await assertInvalidRows([
        validRow,
        { ...validRow, itemName: 'Different Coat' }
    ])
})

test('Rejects equivalent numeric and string item IDs', async () => {
    await assertInvalidRows([
        validRow,
        { ...validRow, iid: 1 }
    ])
})

test('Rejects the entire catalog when one item is invalid', async () => {
    await assertInvalidRows([
        validRow,
        {
            ...validRow,
            iid: '2',
            lowerPriceValue: null
        }
    ])
})

// Database failure handling.
test('Returns a generic error when the database fails', async () => {
    const db = {
        async execute() {
            throw new Error('Internal database failure')
        }
    }

    const response = await listCategoryItems(db)

    assert.equal(response.statusCode, 500)

    assert.deepEqual(JSON.parse(response.body), {
        error: 'Unable to retrieve category items.'
    })
})

// Verifies the existing SQL query structure.
test('Retrieves catalog items with categories and value ranges', async () => {
    let capturedSQL = ''

    const db = {
        async execute(sql) {
            capturedSQL = sql
            return [[validRow]]
        }
    }

    const response = await listCategoryItems(db)

    assert.equal(response.statusCode, 200)

    assert.match(capturedSQL, /FROM category_items ci/i)
    assert.match(capturedSQL, /JOIN categories c/i)
    assert.match(capturedSQL, /ci\.IID AS iid/i)
    assert.match(capturedSQL, /ci\.low_value AS lowerPriceValue/i)
    assert.match(capturedSQL, /ci\.high_value AS upperPriceValue/i)
    assert.match(capturedSQL, /ORDER BY c\.category_name, ci\.item_name/i)
})

// Verifies that the CORS configuration remains intact.
test('Preserves CORS response headers', async () => {
    const response = await listCategoryItems(
        mockDatabase([validRow])
    )

    assert.equal(
        response.headers['Access-Control-Allow-Origin'],
        '*'
    )

    assert.equal(
        response.headers['Access-Control-Allow-Headers'],
        'Content-Type,Authorization'
    )

    assert.equal(
        response.headers['Access-Control-Allow-Methods'],
        'POST,GET,OPTIONS'
    )
})