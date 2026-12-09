import { test } from "node:test";
import assert from "node:assert/strict";

import {
    mapDonationCenters,
    calculateDistance,
    validCoordinates
} from "../lib/mapDonationCenters/mapDonationCenters.mjs";

// Creates a mock database without connecting to AWS.
function mockDatabase(rows = []) {
    return {
        execute: async () => [rows]
    };
}

// Creates a sample donation center.
function sampleCenter(overrides = {}) {
    return {
        name: "Test Center",
        address: "100 Institute Road",
        latitude: 42.2746,
        longitude: -71.8063,
        ...overrides
    };
}

// Parses the Lambda response body.
function body(response) {
    return JSON.parse(response.body);
}

// Tests valid request formats.
test("accepts a direct request", async () => {
    const response = await mapDonationCenters(
        mockDatabase(),
        { zipCode: "01609" }
    );

    assert.equal(response.statusCode, 200);
    assert.equal(body(response).zipCode, "01609");
});

test("accepts a JSON string request body", async () => {
    const response = await mapDonationCenters(
        mockDatabase(),
        { body: '{"zipCode":"01609"}' }
    );

    assert.equal(response.statusCode, 200);
});

test("accepts an object request body", async () => {
    const response = await mapDonationCenters(
        mockDatabase(),
        { body: { zipCode: "01609" } }
    );

    assert.equal(response.statusCode, 200);
});

test("preserves leading zero in ZIP code", async () => {
    const response = await mapDonationCenters(
        mockDatabase(),
        { zipCode: "01609" }
    );

    assert.equal(body(response).zipCode, "01609");
});

test("trims surrounding ZIP code whitespace", async () => {
    const response = await mapDonationCenters(
        mockDatabase(),
        { zipCode: " 01609 " }
    );

    assert.equal(response.statusCode, 200);
    assert.equal(body(response).zipCode, "01609");
});

test("returns correct ZIP location information", async () => {
    const response = await mapDonationCenters(
        mockDatabase(),
        { zipCode: "01609" }
    );

    const location = body(response).location;

    assert.equal(location.city, "Worcester");
    assert.equal(location.state, "MA");
    assert.ok(validCoordinates(
        location.latitude,
        location.longitude
    ));
});

// Tests invalid requests.
const invalidRequests = [
    ["missing request", null],
    ["missing ZIP code", {}],
    ["empty ZIP code", { zipCode: "" }],
    ["alphabetical ZIP code", { zipCode: "abcde" }],
    ["short ZIP code", { zipCode: "0160" }],
    ["long ZIP code", { zipCode: "016090" }],
    ["numeric ZIP code", { zipCode: 12345 }],
    ["unknown ZIP code", { zipCode: "00000" }],
    ["malformed JSON", { body: "{" }],
    ["null body", { body: null }],
    ["array body", { body: [] }]
];

for (const [description, request] of invalidRequests) {
    test(`rejects ${description}`, async () => {
        const response = await mapDonationCenters(
            mockDatabase(),
            request
        );

        assert.equal(response.statusCode, 400);
        assert.equal(typeof body(response).error, "string");
    });
}

test("does not query database for invalid ZIP code", async () => {
    let called = false;

    const db = {
        execute: async () => {
            called = true;
            return [[]];
        }
    };

    await mapDonationCenters(db, { zipCode: "abcde" });

    assert.equal(called, false);
});

// Tests coordinate validation.
test("accepts valid coordinates", () => {
    assert.equal(validCoordinates(42, -71), true);
    assert.equal(validCoordinates(0, 0), true);
    assert.equal(validCoordinates(90, 180), true);
    assert.equal(validCoordinates(-90, -180), true);
});

test("rejects out-of-range coordinates", () => {
    assert.equal(validCoordinates(91, 0), false);
    assert.equal(validCoordinates(-91, 0), false);
    assert.equal(validCoordinates(0, 181), false);
    assert.equal(validCoordinates(0, -181), false);
});

test("rejects non-finite coordinates", () => {
    assert.equal(validCoordinates(NaN, 0), false);
    assert.equal(validCoordinates(0, Infinity), false);
    assert.equal(validCoordinates(-Infinity, 0), false);
});

test("rejects non-numeric coordinates", () => {
    assert.equal(validCoordinates("42", -71), false);
    assert.equal(validCoordinates(null, 0), false);
});

// Tests geographic distance calculations.
test("identical coordinates have zero distance", () => {
    assert.equal(calculateDistance(42, -71, 42, -71), 0);
});

test("one degree at the equator is approximately 69 miles", () => {
    const distance = calculateDistance(0, 0, 0, 1);

    assert.ok(distance > 68 && distance < 70);
});

test("distance is symmetric", () => {
    const forward = calculateDistance(42, -71, 43, -72);
    const reverse = calculateDistance(43, -72, 42, -71);

    assert.ok(Math.abs(forward - reverse) < 0.000001);
});

test("opposite points produce a finite distance", () => {
    const distance = calculateDistance(0, 0, 0, 180);

    assert.ok(Number.isFinite(distance));
    assert.ok(distance > 12000 && distance < 13000);
});

// Tests donation center results.
test("returns donation center information", async () => {
    const response = await mapDonationCenters(
        mockDatabase([sampleCenter()]),
        { zipCode: "01609" }
    );

    const centers = body(response).donationCenters;

    assert.equal(response.statusCode, 200);
    assert.equal(centers.length, 1);
    assert.equal(centers[0].name, "Test Center");
    assert.ok(centers[0].distanceMiles >= 0);
});

test("sorts donation centers nearest first", async () => {
    const response = await mapDonationCenters(
        mockDatabase([
            sampleCenter({
                name: "Far Center",
                latitude: 35,
                longitude: -80
            }),
            sampleCenter({
                name: "Near Center"
            })
        ]),
        { zipCode: "01609" }
    );

    const centers = body(response).donationCenters;

    assert.equal(centers[0].name, "Near Center");
    assert.ok(
        centers[0].distanceMiles < centers[1].distanceMiles
    );
});

test("filters identical duplicate centers", async () => {
    const response = await mapDonationCenters(
        mockDatabase([sampleCenter(), sampleCenter()]),
        { zipCode: "01609" }
    );

    assert.equal(body(response).donationCenters.length, 1);
});

test("preserves distinct centers", async () => {
    const response = await mapDonationCenters(
        mockDatabase([
            sampleCenter({ name: "Center A" }),
            sampleCenter({ name: "Center B" })
        ]),
        { zipCode: "01609" }
    );

    assert.equal(body(response).donationCenters.length, 2);
});

test("accepts MySQL decimal strings", async () => {
    const response = await mapDonationCenters(
        mockDatabase([
            sampleCenter({
                latitude: "42.2746",
                longitude: "-71.8063"
            })
        ]),
        { zipCode: "01609" }
    );

    const center = body(response).donationCenters[0];

    assert.equal(center.latitude, 42.2746);
    assert.equal(center.longitude, -71.8063);
});

test("filters invalid coordinate records", async () => {
    const response = await mapDonationCenters(
        mockDatabase([
            sampleCenter({ latitude: 100 }),
            sampleCenter({ longitude: -200 }),
            sampleCenter({ latitude: null }),
            sampleCenter({ latitude: "" }),
            sampleCenter({ latitude: "invalid" })
        ]),
        { zipCode: "01609" }
    );

    assert.equal(body(response).donationCenters.length, 0);
});

test("filters invalid names and addresses", async () => {
    const response = await mapDonationCenters(
        mockDatabase([
            sampleCenter({ name: "" }),
            sampleCenter({ address: "" }),
            sampleCenter({ name: null }),
            sampleCenter({ address: null })
        ]),
        { zipCode: "01609" }
    );

    assert.equal(body(response).donationCenters.length, 0);
});

test("handles no donation centers", async () => {
    const response = await mapDonationCenters(
        mockDatabase(),
        { zipCode: "01609" }
    );

    assert.equal(response.statusCode, 200);
    assert.deepEqual(body(response).donationCenters, []);
});

test("queries active centers with coordinates", async () => {
    let query = "";

    const db = {
        execute: async sql => {
            query = sql;
            return [[]];
        }
    };

    await mapDonationCenters(db, { zipCode: "01609" });

    assert.match(query, /is_active\s*=\s*1/i);
    assert.match(query, /latitude IS NOT NULL/i);
    assert.match(query, /longitude IS NOT NULL/i);
});

// Tests unexpected server failures.
test("returns 500 for database failure without exposing details", async () => {
    const db = {
        execute: async () => {
            throw new Error("Internal database information");
        }
    };

    const response = await mapDonationCenters(
        db,
        { zipCode: "01609" }
    );

    assert.equal(response.statusCode, 500);
    assert.equal(
        body(response).error,
        "Unable to retrieve donation centers. Please try again."
    );

    assert.ok(
        !response.body.includes("Internal database information")
    );
});

test("includes CORS response headers", async () => {
    const response = await mapDonationCenters(
        mockDatabase(),
        { zipCode: "01609" }
    );

    assert.equal(
        response.headers["Access-Control-Allow-Origin"],
        "*"
    );
});