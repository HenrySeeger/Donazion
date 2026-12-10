import test from 'node:test'
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'

import bcrypt from '../lib/loginDonationCenter/node_modules/bcryptjs/index.js'
import jwt from '../lib/loginDonationCenter/node_modules/jsonwebtoken/index.js'

import {
    loginDonationCenter
} from '../lib/loginDonationCenter/loginDonationCenter.mjs'

// Fake credentials used exclusively for automated testing.
const PASSWORD = 'TestPassword123!'
const TEST_SECRET = 'fake-secret-for-automated-testing-only'
const AUDIENCE = 'donazion:donation-center'

// Generate a password hash for the mock account.
const passwordHash = await bcrypt.hash(PASSWORD, 4)

// Creates a valid login request.
function validRequest() {
    return {
        username: 'test_center',
        password: PASSWORD
    }
}

// Creates a valid donation center account.
function validCenter(overrides = {}) {
    return {
        name: 'Test Donation Center',
        username: 'test_center',
        password_hash: passwordHash,
        is_active: 1,
        center_name_count: 1,
        ...overrides
    }
}

// Creates a mock database without accessing AWS.
function mockDatabase(options = {}) {
    const calls = []

    return {
        calls,

        async execute(sql, values) {
            calls.push({ sql, values })

            if (options.databaseError) {
                throw new Error('Database failure')
            }

            return [options.rows ?? [validCenter()]]
        }
    }
}

// Returns a fake secret without accessing AWS.
async function mockSecretProvider(path) {
    assert.equal(path, '/donazion/prod/JWT_SECRET')

    return TEST_SECRET
}

// Fails the test if a rejected account requests a JWT secret.
async function forbiddenSecretProvider() {
    assert.fail('Rejected login must not request a JWT secret')
}

// Verify successful login and token generation.
test('Logs in a uniquely named active donation center', async () => {
    const db = mockDatabase()

    const result = await loginDonationCenter(
        db,
        mockSecretProvider,
        validRequest()
    )

    assert.equal(result.name, 'Test Donation Center')
    assert.equal(typeof result.token, 'string')

    // Recreate the expected signing secret.
    const signingSecret = createHmac(
        'sha256',
        TEST_SECRET
    ).update(AUDIENCE).digest('hex')

    // Verify the actual JWT signature and claims.
    const claims = jwt.verify(
        result.token,
        signingSecret,
        {
            algorithms: ['HS256'],
            audience: AUDIENCE
        }
    )

    assert.equal(claims.sub, 'test_center')
    assert.equal(claims.aud, AUDIENCE)
    assert.equal(claims.exp - claims.iat, 3600)

    // Verify that the SQL checks name uniqueness.
    assert.ok(
        db.calls[0].sql.includes('center_name_count')
    )

    assert.deepEqual(
        db.calls[0].values,
        ['test_center']
    )
})

// Reject duplicate donation center names.
test('Rejects duplicate donation center names', async () => {
    const db = mockDatabase({
        rows: [
            validCenter({
                center_name_count: 2
            })
        ]
    })

    await assert.rejects(
        () => loginDonationCenter(
            db,
            forbiddenSecretProvider,
            validRequest()
        ),
        /Donation center name conflict/
    )
})

// Accept numeric database values returned as strings.
test('Accepts numeric database strings', async () => {
    const db = mockDatabase({
        rows: [
            validCenter({
                center_name_count: '1',
                is_active: '1'
            })
        ]
    })

    const result = await loginDonationCenter(
        db,
        mockSecretProvider,
        validRequest()
    )

    assert.equal(typeof result.token, 'string')
})

// Reject an incorrect password.
test('Rejects incorrect passwords', async () => {
    const db = mockDatabase()

    await assert.rejects(
        () => loginDonationCenter(
            db,
            forbiddenSecretProvider,
            {
                ...validRequest(),
                password: 'IncorrectPassword'
            }
        ),
        /Invalid login credentials/
    )
})

// Reject accounts that do not exist.
test('Rejects nonexistent accounts', async () => {
    const db = mockDatabase({
        rows: []
    })

    await assert.rejects(
        () => loginDonationCenter(
            db,
            forbiddenSecretProvider,
            validRequest()
        ),
        /Invalid login credentials/
    )
})

// Reject inactive accounts.
test('Rejects inactive donation centers', async () => {
    const db = mockDatabase({
        rows: [
            validCenter({
                is_active: 0
            })
        ]
    })

    await assert.rejects(
        () => loginDonationCenter(
            db,
            forbiddenSecretProvider,
            validRequest()
        ),
        /registration is inactive/
    )
})

// Reject missing or invalid center names.
for (const name of [null, '', '   ']) {
    test(`Rejects invalid center name: ${JSON.stringify(name)}`, async () => {
        const db = mockDatabase({
            rows: [
                validCenter({ name })
            ]
        })

        await assert.rejects(
            () => loginDonationCenter(
                db,
                forbiddenSecretProvider,
                validRequest()
            ),
            /Donation center name conflict/
        )
    })
}

// Reject invalid center name counts.
for (const count of [0, 2, null, undefined, 'invalid']) {
    test(`Rejects invalid center count: ${String(count)}`, async () => {
        const db = mockDatabase({
            rows: [
                validCenter({
                    center_name_count: count
                })
            ]
        })

        await assert.rejects(
            () => loginDonationCenter(
                db,
                forbiddenSecretProvider,
                validRequest()
            ),
            /Donation center name conflict/
        )
    })
}

// Handle database failures safely.
test('Rejects login after database failure', async () => {
    const db = mockDatabase({
        databaseError: true
    })

    await assert.rejects(
        () => loginDonationCenter(
            db,
            forbiddenSecretProvider,
            validRequest()
        ),
        /Could not sign in/
    )
})

// Reject malformed login requests before accessing the database.
const invalidRequests = [
    ['missing request', undefined],
    ['missing username', { password: PASSWORD }],
    ['blank username', { ...validRequest(), username: '   ' }],
    ['missing password', { username: 'test_center' }],
    ['blank password', { ...validRequest(), password: '   ' }],
    ['oversized username', { ...validRequest(), username: 'a'.repeat(101) }],
    ['oversized password', { ...validRequest(), password: 'a'.repeat(73) }]
]

for (const [description, request] of invalidRequests) {
    test(`Rejects ${description}`, async () => {
        const db = mockDatabase()

        await assert.rejects(
            () => loginDonationCenter(
                db,
                forbiddenSecretProvider,
                request
            )
        )

        assert.equal(db.calls.length, 0)
    })
}