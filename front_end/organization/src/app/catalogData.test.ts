import {
    describe,
    it,
    expect,
    vi,
    beforeEach
} from "vitest";

import { catalogRequest } from "./catalogApi";

import {
    getCatalog,
    parseCatalogResponse
} from "./catalogData";

// Prevents requests from reaching AWS.
vi.mock("./catalogApi", () => ({
    catalogRequest: vi.fn()
}));

const request = vi.mocked(catalogRequest);

const validItem = {
    IID: 1,
    name: "Jacket",
    low: 10,
    high: 50
};

const validCategory = {
    CID: 1,
    name: "Clothing",
    items: [validItem]
};

const validCatalog = {
    categories: [validCategory]
};

const INVALID = "invalid catalog information";

describe("Organization catalog data", () => {

    beforeEach(() => {
        vi.resetAllMocks();
    });

    // VALID CATALOG RESPONSES

    it("accepts a valid catalog", () => {
        expect(
            parseCatalogResponse(validCatalog)
        ).toEqual([validCategory]);
    });

    it("accepts an empty catalog", () => {
        expect(
            parseCatalogResponse({ categories: [] })
        ).toEqual([]);
    });

    it("accepts an empty category", () => {
        const category = {
            ...validCategory,
            items: []
        };

        expect(
            parseCatalogResponse({
                categories: [category]
            })
        ).toEqual([category]);
    });

    it("accepts multiple categories", () => {
        const categories = [
            validCategory,
            {
                CID: 2,
                name: "Furniture",
                items: []
            }
        ];

        expect(
            parseCatalogResponse({ categories })
        ).toEqual(categories);
    });

    it("accepts a zero-value item", () => {
        const category = {
            ...validCategory,
            items: [
                {
                    ...validItem,
                    low: 0,
                    high: 0
                }
            ]
        };

        expect(
            parseCatalogResponse({
                categories: [category]
            })
        ).toEqual([category]);
    });

    it("accepts equal low and high values", () => {
        expect(() =>
            parseCatalogResponse({
                categories: [{
                    ...validCategory,
                    items: [{
                        ...validItem,
                        low: 50,
                        high: 50
                    }]
                }]
            })
        ).not.toThrow();
    });

    it("accepts the maximum supported monetary value", () => {
        expect(() =>
            parseCatalogResponse({
                categories: [{
                    ...validCategory,
                    items: [{
                        ...validItem,
                        high: 9999999999
                    }]
                }]
            })
        ).not.toThrow();
    });

    it("ignores additional compatibility fields", () => {
        expect(
            parseCatalogResponse({
                ...validCatalog,
                items: []
            })
        ).toEqual([validCategory]);
    });

    // MALFORMED RESPONSES

    it.each(
        [null, undefined, [], {}, "invalid", 123]
            .map(value => [value])
    )("rejects malformed payload: %s", payload => {
        expect(() =>
            parseCatalogResponse(payload)
        ).toThrow(INVALID);
    });

    it.each([
        null,
        {},
        "invalid",
        123
    ])("rejects invalid categories field: %s", categories => {
        expect(() =>
            parseCatalogResponse({ categories })
        ).toThrow(INVALID);
    });

    it.each(
        [null, undefined, [], {}, "invalid", 123]
            .map(value => [value])
    )("rejects malformed category: %s", category => {
        expect(() =>
            parseCatalogResponse({
                categories: [category]
            })
        ).toThrow(INVALID);
    });

    // CATEGORY VALIDATION

    it.each([
        0,
        -1,
        1.5,
        NaN,
        Infinity,
        "1",
        null
    ])("rejects invalid category ID: %s", CID => {
        expect(() =>
            parseCatalogResponse({
                categories: [{
                    ...validCategory,
                    CID
                }]
            })
        ).toThrow(INVALID);
    });

    it.each([
        "",
        "   ",
        null,
        123,
        "A".repeat(101)
    ])("rejects invalid category name: %s", name => {
        expect(() =>
            parseCatalogResponse({
                categories: [{
                    ...validCategory,
                    name
                }]
            })
        ).toThrow(INVALID);
    });

    it("rejects duplicate category IDs", () => {
        expect(() =>
            parseCatalogResponse({
                categories: [
                    validCategory,
                    {
                        ...validCategory,
                        name: "Furniture",
                        items: []
                    }
                ]
            })
        ).toThrow(INVALID);
    });

    it("rejects a category without an item array", () => {
        expect(() =>
            parseCatalogResponse({
                categories: [{
                    ...validCategory,
                    items: null
                }]
            })
        ).toThrow(INVALID);
    });

    // ITEM VALIDATION

    it.each(
        [null, undefined, [], {}, "invalid", 123]
            .map(value => [value])
    )("rejects malformed item: %s", item => {
        expect(() =>
            parseCatalogResponse({
                categories: [{
                    ...validCategory,
                    items: [item]
                }]
            })
        ).toThrow(INVALID);
    });

    it.each([
        0,
        -1,
        1.5,
        NaN,
        Infinity,
        "1",
        null
    ])("rejects invalid item ID: %s", IID => {
        expect(() =>
            parseCatalogResponse({
                categories: [{
                    ...validCategory,
                    items: [{
                        ...validItem,
                        IID
                    }]
                }]
            })
        ).toThrow(INVALID);
    });

    it.each([
        "",
        "   ",
        null,
        123,
        "A".repeat(101)
    ])("rejects invalid item name: %s", name => {
        expect(() =>
            parseCatalogResponse({
                categories: [{
                    ...validCategory,
                    items: [{
                        ...validItem,
                        name
                    }]
                }]
            })
        ).toThrow(INVALID);
    });

    it("rejects duplicate item IDs within a category", () => {
        expect(() =>
            parseCatalogResponse({
                categories: [{
                    ...validCategory,
                    items: [validItem, validItem]
                }]
            })
        ).toThrow(INVALID);
    });

    it("rejects duplicate item IDs across categories", () => {
        expect(() =>
            parseCatalogResponse({
                categories: [
                    validCategory,
                    {
                        CID: 2,
                        name: "Furniture",
                        items: [validItem]
                    }
                ]
            })
        ).toThrow(INVALID);
    });

    // MONETARY VALUE VALIDATION

    it.each([
        -1,
        1.5,
        NaN,
        Infinity,
        "10",
        null,
        10000000000
    ])("rejects invalid low value: %s", low => {
        expect(() =>
            parseCatalogResponse({
                categories: [{
                    ...validCategory,
                    items: [{
                        ...validItem,
                        low
                    }]
                }]
            })
        ).toThrow(INVALID);
    });

    it.each([
        -1,
        50.5,
        NaN,
        Infinity,
        "50",
        null,
        10000000000
    ])("rejects invalid high value: %s", high => {
        expect(() =>
            parseCatalogResponse({
                categories: [{
                    ...validCategory,
                    items: [{
                        ...validItem,
                        high
                    }]
                }]
            })
        ).toThrow(INVALID);
    });

    it("rejects reversed monetary value ranges", () => {
        expect(() =>
            parseCatalogResponse({
                categories: [{
                    ...validCategory,
                    items: [{
                        ...validItem,
                        low: 100,
                        high: 50
                    }]
                }]
            })
        ).toThrow(INVALID);
    });

    // API INTEGRATION

    it("calls the correct catalog endpoint", async () => {
        request.mockResolvedValue(validCatalog);

        await getCatalog();

        expect(request).toHaveBeenCalledWith(
            "catalogItems"
        );
    });

    it("returns validated catalog data", async () => {
        request.mockResolvedValue(validCatalog);

        expect(await getCatalog())
            .toEqual([validCategory]);
    });

    it("rejects malformed successful responses", async () => {
        request.mockResolvedValue({});

        await expect(getCatalog())
            .rejects.toThrow(INVALID);
    });

    it("propagates authentication errors", async () => {
        request.mockRejectedValue(
            new Error("Your session has expired.")
        );

        await expect(getCatalog())
            .rejects.toThrow("Your session has expired.");
    });

    it("propagates network errors", async () => {
        request.mockRejectedValue(
            new Error("Network Error")
        );

        await expect(getCatalog())
            .rejects.toThrow("Network Error");
    });
});