import test from "node:test";
import assert from "node:assert/strict";

import {
    searchDonationCenters
} from "../lib/searchDonationCentersByWishlist/searchDonationCentersByWishlist.mjs";

// Creates a mock database without connecting to AWS.
function createMockDatabase(rows = []) {
    const calls = [];

    return {
        calls,

        async execute(sql, values) {
            calls.push({ sql, values });
            return [rows];
        }
    };
}

// Verify successful searches with matching donation centers.
test("Returns matching donation centers", async () => {
    const centers = [
        { name: "Center A", address: "123 Main Street" },
        { name: "Center B", address: "456 Park Street" }
    ];

    const db = createMockDatabase(centers);
    const response = await searchDonationCenters(db, { iid: 1 });

    assert.equal(response.statusCode, 200);
    assert.deepEqual(JSON.parse(response.body), {
        donationCenters: centers
    });

    assert.equal(db.calls.length, 1);
    assert.deepEqual(db.calls[0].values, [1]);
});

// Verify successful searches with no matching centers.
test("Returns an empty array when no centers match", async () => {
    const db = createMockDatabase();

    const response = await searchDonationCenters(db, { iid: 1 });

    assert.equal(response.statusCode, 200);
    assert.deepEqual(JSON.parse(response.body), {
        donationCenters: []
    });
});

// Verify API Gateway string request bodies.
test("Accepts a JSON string request body", async () => {
    const db = createMockDatabase();

    const response = await searchDonationCenters(db, {
        body: JSON.stringify({ iid: 5 })
    });

    assert.equal(response.statusCode, 200);
    assert.deepEqual(db.calls[0].values, [5]);
});

// Verify API Gateway object request bodies.
test("Accepts an object request body", async () => {
    const db = createMockDatabase();

    const response = await searchDonationCenters(db, {
        body: { iid: 5 }
    });

    assert.equal(response.statusCode, 200);
    assert.deepEqual(db.calls[0].values, [5]);
});

// Verify malformed JSON is rejected before querying the database.
test("Rejects malformed JSON", async () => {
    const db = createMockDatabase();

    const response = await searchDonationCenters(db, {
        body: "{invalid"
    });

    assert.equal(response.statusCode, 400);
    assert.equal(db.calls.length, 0);
});

// Test invalid item IDs individually.
const invalidIDs = [
    ["undefined", undefined],
    ["null", null],
    ["zero", 0],
    ["negative number", -1],
    ["decimal", 1.5],
    ["numeric string", "1"],
    ["empty string", ""],
    ["boolean true", true],
    ["boolean false", false],
    ["array", [1]],
    ["object", {}],
    ["NaN", NaN],
    ["Infinity", Infinity],
    ["unsafe integer", Number.MAX_SAFE_INTEGER + 1],
    ["SQL injection string", "1 OR 1=1"]
];

for (const [description, iid] of invalidIDs) {
    test(`Rejects invalid item ID: ${description}`, async () => {
        const db = createMockDatabase();

        const response = await searchDonationCenters(db, { iid });

        assert.equal(response.statusCode, 400);
        assert.equal(db.calls.length, 0);
    });
}

// Verify missing or invalid request objects.
const invalidRequests = [
    ["undefined event", undefined],
    ["null event", null],
    ["empty event", {}],
    ["empty body", { body: {} }],
    ["null JSON body", { body: "null" }],
    ["array body", { body: "[]" }]
];

for (const [description, event] of invalidRequests) {
    test(`Rejects invalid request: ${description}`, async () => {
        const db = createMockDatabase();

        const response = await searchDonationCenters(db, event);

        assert.equal(response.statusCode, 400);
        assert.equal(db.calls.length, 0);
    });
}

// Verify the SQL retains the intended search conditions.
test("Uses parameterized SQL and filters active centers", async () => {
    const db = createMockDatabase();

    await searchDonationCenters(db, { iid: 10 });

    const { sql, values } = db.calls[0];

    assert.match(sql, /SELECT DISTINCT/i);
    assert.match(sql, /JOIN donation_centers/i);
    assert.match(sql, /w\.IID\s*=\s*\?/i);
    assert.match(sql, /dc\.is_active\s*=\s*1/i);
    assert.match(sql, /ORDER BY dc\.name/i);

    assert.deepEqual(values, [10]);
});

// Verify database failures do not expose internal details.
test("Returns a generic error when the database fails", async () => {
    const db = {
        async execute() {
            throw new Error("Internal database failure");
        }
    };

    const response = await searchDonationCenters(db, { iid: 1 });

    assert.equal(response.statusCode, 500);

    assert.deepEqual(JSON.parse(response.body), {
        error: "Unable to search donation centers."
    });
});