import test from 'node:test'
import assert from 'node:assert/strict'

import {
    registerDonationCenter
} from '../lib/registerDonationCenter/registerDonationCenter.mjs'

// Creates a valid registration request.
function validRequest() {
    return {
        name: 'Test Donation Center',
        streetAddress: '100 Institute Road',
        latitude: 42.2746,
        longitude: -71.8068,
        username: 'test_registration',
        password: 'TestPassword123!'
    }
}

// Creates a mock database without accessing AWS.
function mockDatabase(options = {}) {
    const calls = []

    const connection = {
        async execute(sql, values) {
            calls.push({ sql, values })

            if (sql.includes('GET_LOCK')) {
                if (options.lockError) {
                    throw new Error('Lock failed')
                }

                return [[{
                    acquired: options.lockResult ?? 1
                }]]
            }

            if (sql.includes('SELECT name')) {
                return [options.existingCenters ?? []]
            }

            if (sql.includes('INSERT INTO donation_centers')) {
                if (options.insertError) {
                    throw options.insertError
                }

                return [{ affectedRows: 1 }]
            }

            if (sql.includes('RELEASE_LOCK')) {
                if (options.releaseError) {
                    throw new Error('Release failed')
                }

                return [[{
                    released: options.releaseResult ?? 1
                }]]
            }

            throw new Error(`Unexpected SQL: ${sql}`)
        },

        release() {
            calls.push({ action: 'release' })
        },

        destroy() {
            calls.push({ action: 'destroy' })
        }
    }

    return {
        calls,

        async getConnection() {
            return connection
        }
    }
}

// Checks whether the registration attempted an insertion.
function attemptedInsert(db) {
    return db.calls.some(call =>
        call.sql?.includes('INSERT INTO donation_centers')
    )
}

// Checks whether the advisory lock was released.
function releasedLock(db) {
    return db.calls.some(call =>
        call.sql?.includes('RELEASE_LOCK')
    )
}

// Checks whether the connection was safely returned.
function releasedConnection(db) {
    return db.calls.some(call =>
        call.action === 'release'
    )
}

// Checks whether an unsafe connection was destroyed.
function destroyedConnection(db) {
    return db.calls.some(call =>
        call.action === 'destroy'
    )
}

// Successful registration.
test('Registers a uniquely named donation center', async () => {
    const db = mockDatabase()

    const result = await registerDonationCenter(
        db,
        validRequest()
    )

    assert.deepEqual(result, {
        message: 'Donation center registered successfully',
        name: 'Test Donation Center'
    })

    assert.ok(attemptedInsert(db))
    assert.ok(releasedLock(db))
    assert.ok(releasedConnection(db))
    assert.equal(destroyedConnection(db), false)

    // Verify that the lock precedes the duplicate check
    // and the duplicate check precedes insertion.
    assert.ok(db.calls[0].sql.includes('GET_LOCK'))
    assert.ok(db.calls[1].sql.includes('SELECT name'))
    assert.ok(db.calls[2].sql.includes('INSERT INTO'))
})

// Reject duplicate active and inactive center names.
for (const is_active of [0, 1]) {
    test(`Rejects duplicate center name with active status ${is_active}`, async () => {
        const db = mockDatabase({
            existingCenters: [{
                name: 'Test Donation Center',
                is_active
            }]
        })

        await assert.rejects(
            () => registerDonationCenter(db, validRequest()),
            /Donation center name already in use/
        )

        assert.equal(attemptedInsert(db), false)
        assert.ok(releasedLock(db))
        assert.ok(releasedConnection(db))
    })
}

// Reject a username that already exists.
test('Rejects duplicate username', async () => {
    const error = new Error('Duplicate entry')
    error.code = 'ER_DUP_ENTRY'

    const db = mockDatabase({
        insertError: error
    })

    await assert.rejects(
        () => registerDonationCenter(db, validRequest()),
        /Username already in use/
    )

    assert.ok(releasedLock(db))
    assert.ok(releasedConnection(db))
})

// Reject registration when the database lock is busy.
test('Rejects registration when lock is unavailable', async () => {
    const db = mockDatabase({
        lockResult: 0
    })

    await assert.rejects(
        () => registerDonationCenter(db, validRequest()),
        /temporarily busy/
    )

    assert.equal(attemptedInsert(db), false)
    assert.equal(releasedLock(db), false)
    assert.ok(releasedConnection(db))
})

// Destroy connections when lock acquisition fails.
test('Destroys connection after lock acquisition failure', async () => {
    const db = mockDatabase({
        lockError: true
    })

    await assert.rejects(
        () => registerDonationCenter(db, validRequest()),
        /Could not register/
    )

    assert.equal(attemptedInsert(db), false)
    assert.equal(releasedConnection(db), false)
    assert.ok(destroyedConnection(db))
})

// Release the lock when database insertion fails.
test('Releases lock after insertion failure', async () => {
    const db = mockDatabase({
        insertError: new Error('Database failure')
    })

    await assert.rejects(
        () => registerDonationCenter(db, validRequest()),
        /Could not register/
    )

    assert.ok(releasedLock(db))
    assert.ok(releasedConnection(db))
})

// Destroy connections when lock release fails.
test('Destroys connection after lock release failure', async () => {
    const db = mockDatabase({
        releaseError: true
    })

    await registerDonationCenter(db, validRequest())

    assert.equal(releasedConnection(db), false)
    assert.ok(destroyedConnection(db))
})

// Destroy connections when release cannot be confirmed.
test('Destroys connection when lock release is unconfirmed', async () => {
    const db = mockDatabase({
        releaseResult: 0
    })

    await registerDonationCenter(db, validRequest())

    assert.equal(releasedConnection(db), false)
    assert.ok(destroyedConnection(db))
})

// Reject invalid requests before accessing the database.
const invalidRequests = [
    ['missing request', undefined],
    ['missing name', { ...validRequest(), name: '' }],
    ['blank name', { ...validRequest(), name: '   ' }],
    ['missing username', { ...validRequest(), username: '' }],
    ['missing password', { ...validRequest(), password: '' }],
    ['missing address', { ...validRequest(), streetAddress: '' }],
    ['invalid latitude', { ...validRequest(), latitude: 100 }],
    ['invalid longitude', { ...validRequest(), longitude: 200 }]
]

for (const [description, request] of invalidRequests) {
    test(`Rejects ${description}`, async () => {
        const db = mockDatabase()

        await assert.rejects(
            () => registerDonationCenter(db, request)
        )

        assert.equal(db.calls.length, 0)
    })
}

// Simulates concurrent registrations using a shared database lock.
test('Prevents concurrent registrations with the same center name', async () => {
    const registeredCenters = []
    const waitingConnections = []

    let locked = false

    // Simulates MySQL advisory lock acquisition.
    async function acquireLock() {
        if (!locked) {
            locked = true
            return
        }

        await new Promise(resolve => {
            waitingConnections.push(resolve)
        })
    }

    // Transfers the lock to the next waiting connection.
    function releaseLock() {
        const next = waitingConnections.shift()

        if (next) {
            next()
        } else {
            locked = false
        }
    }

    // Creates independent connections sharing one mock database.
    const db = {
        async getConnection() {
            let ownsLock = false

            return {
                async execute(sql, values) {
                    if (sql.includes('GET_LOCK')) {
                        await acquireLock()
                        ownsLock = true

                        return [[{ acquired: 1 }]]
                    }

                    if (sql.includes('RELEASE_LOCK')) {
                        assert.ok(ownsLock)

                        ownsLock = false
                        releaseLock()

                        return [[{ released: 1 }]]
                    }

                    // Database operations must occur while locked.
                    assert.ok(ownsLock)

                    if (sql.includes('SELECT name')) {
                        return [
                            registeredCenters.filter(
                                center => center.name === values[0]
                            )
                        ]
                    }

                    if (sql.includes('INSERT INTO donation_centers')) {
                        registeredCenters.push({
                            name: values[0],
                            username: values[4]
                        })

                        return [{ affectedRows: 1 }]
                    }

                    throw new Error(`Unexpected SQL: ${sql}`)
                },

                release() {
                    assert.equal(ownsLock, false)
                },

                destroy() {
                    if (ownsLock) {
                        ownsLock = false
                        releaseLock()
                    }
                }
            }
        }
    }

    // Submit two registrations with identical center names
    // but different usernames.
    const results = await Promise.allSettled([
        registerDonationCenter(db, {
            ...validRequest(),
            username: 'concurrent_user_1'
        }),

        registerDonationCenter(db, {
            ...validRequest(),
            username: 'concurrent_user_2'
        })
    ])

    const successful = results.filter(
        result => result.status === 'fulfilled'
    )

    const rejected = results.filter(
        result => result.status === 'rejected'
    )

    // Exactly one registration should succeed.
    assert.equal(successful.length, 1)
    assert.equal(rejected.length, 1)
    assert.equal(registeredCenters.length, 1)

    assert.match(
        rejected[0].reason.message,
        /Donation center name already in use/
    )

    // Ensure no database locks remain held.
    assert.equal(locked, false)
    assert.equal(waitingConnections.length, 0)
})