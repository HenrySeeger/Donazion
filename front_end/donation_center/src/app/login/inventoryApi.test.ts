import {
    describe,
    it,
    expect,
    vi,
    beforeEach
} from "vitest";

import {
    donationCenterRequest,
    DonationCenterApiError
} from "../donationCenterApi";

import { listInventory } from "./inventoryApi";

// Prevents requests from reaching AWS.
vi.mock("../donationCenterApi", async importOriginal => {
    const original =
        await importOriginal<typeof import("../donationCenterApi")>();

    return {
        ...original,
        donationCenterRequest: vi.fn()
    };
});

const request = vi.mocked(donationCenterRequest);

const token = "test-token";

const validItem = {
    categoryItemID: 1,
    itemName: "Jacket",
    value: 25
};

const validPage = {
    items: [validItem],
    page: 1,
    pageSize: 10,
    hasNextPage: false
};

describe("Donation Center inventory", () => {

    beforeEach(() => {
        vi.resetAllMocks();
    });

    // SUCCESSFUL INVENTORY RESPONSES

    it("returns a valid inventory page", async () => {
        request.mockResolvedValue(validPage);

        expect(
            await listInventory(token, 1, 10)
        ).toEqual(validPage);
    });

    it("accepts an empty inventory", async () => {

        const response = {
            ...validPage,
            items: []
        };

        request.mockResolvedValue(response);

        expect(
            await listInventory(token, 1, 10)
        ).toEqual(response);
    });

    it("accepts nullable inventory fields", async () => {

        const response = {
            ...validPage,
            items: [{
                categoryItemID: null,
                itemName: null,
                value: null
            }]
        };

        request.mockResolvedValue(response);

        expect(
            await listInventory(token, 1, 10)
        ).toEqual(response);
    });

    it("accepts zero monetary values", async () => {

        const response = {
            ...validPage,
            items: [{
                ...validItem,
                value: 0
            }]
        };

        request.mockResolvedValue(response);

        expect(
            await listInventory(token, 1, 10)
        ).toEqual(response);
    });

    it("accepts decimal monetary values", async () => {

        const response = {
            ...validPage,
            items: [{
                ...validItem,
                value: 25.50
            }]
        };

        request.mockResolvedValue(response);

        expect(
            await listInventory(token, 1, 10)
        ).toEqual(response);
    });

    it("accepts repeated donated catalog items", async () => {

        const response = {
            ...validPage,
            items: [validItem, validItem]
        };

        request.mockResolvedValue(response);

        expect(
            await listInventory(token, 1, 10)
        ).toEqual(response);
    });

    it("accepts a full page with additional results", async () => {

        const response = {
            ...validPage,
            items: Array.from(
                { length: 10 },
                () => ({ ...validItem })
            ),
            hasNextPage: true
        };

        request.mockResolvedValue(response);

        expect(
            await listInventory(token, 1, 10)
        ).toEqual(response);
    });

    it("accepts a subsequent inventory page", async () => {

        const response = {
            ...validPage,
            page: 2
        };

        request.mockResolvedValue(response);

        expect(
            await listInventory(token, 2, 10)
        ).toEqual(response);
    });

    // REQUEST CONSTRUCTION

    it("calls the correct authenticated GET endpoint", async () => {

        request.mockResolvedValue(validPage);

        await listInventory(token, 1, 10);

        expect(request).toHaveBeenCalledExactlyOnceWith(
            "listInventory?page=1&pageSize=10",
            {
                method: "GET",
                token,
                signal: undefined
            }
        );
    });

    it("forwards the cancellation signal", async () => {

        request.mockResolvedValue(validPage);

        const controller = new AbortController();

        await listInventory(
            token,
            1,
            10,
            controller.signal
        );

        expect(request).toHaveBeenCalledWith(
            "listInventory?page=1&pageSize=10",
            {
                method: "GET",
                token,
                signal: controller.signal
            }
        );
    });

    // AUTHENTICATION VALIDATION

    it.each(["", "   ", "\t\n"])(
        "rejects blank tokens: %s",
        async invalidToken => {

            await expect(
                listInventory(invalidToken, 1, 10)
            ).rejects.toMatchObject({
                statusCode: 401
            });

            expect(request).not.toHaveBeenCalled();
        }
    );

    // PAGINATION VALIDATION

    it.each([
        0,
        -1,
        1.5,
        NaN,
        Infinity
    ])("rejects invalid page numbers: %s", async page => {

        await expect(
            listInventory(token, page, 10)
        ).rejects.toThrow(
            "Invalid inventory pagination."
        );

        expect(request).not.toHaveBeenCalled();
    });

    it.each([
        0,
        -1,
        1.5,
        101,
        NaN,
        Infinity
    ])("rejects invalid page sizes: %s", async pageSize => {

        await expect(
            listInventory(token, 1, pageSize)
        ).rejects.toThrow(
            "Invalid inventory pagination."
        );

        expect(request).not.toHaveBeenCalled();
    });

    it("rejects unsafe pagination offsets", async () => {

        await expect(
            listInventory(
                token,
                Number.MAX_SAFE_INTEGER,
                100
            )
        ).rejects.toThrow(
            "Invalid inventory pagination."
        );

        expect(request).not.toHaveBeenCalled();
    });

    it.each([1, 100])(
        "accepts boundary page sizes: %s",
        async pageSize => {

            request.mockResolvedValue({
                ...validPage,
                pageSize
            });

            await expect(
                listInventory(token, 1, pageSize)
            ).resolves.toMatchObject({
                pageSize
            });
        }
    );

    // MALFORMED RESPONSES

    it.each(
        [null, undefined, {}, [], "invalid", 123]
            .map(value => [value])
    )(
        "rejects malformed inventory responses: %s",
        async response => {

            request.mockResolvedValue(response);

            await expect(
                listInventory(token, 1, 10)
            ).rejects.toThrow(
                "unexpected response"
            );
        }
    );

    it.each([
        "items",
        "page",
        "pageSize",
        "hasNextPage"
    ])("rejects missing response field: %s", async field => {

        const response: Record<string, unknown> = {
            ...validPage
        };

        delete response[field];

        request.mockResolvedValue(response);

        await expect(
            listInventory(token, 1, 10)
        ).rejects.toThrow(
            "unexpected response"
        );
    });

    it("rejects an incorrect returned page number", async () => {

        request.mockResolvedValue({
            ...validPage,
            page: 2
        });

        await expect(
            listInventory(token, 1, 10)
        ).rejects.toThrow(
            "unexpected response"
        );
    });

    it("rejects an incorrect returned page size", async () => {

        request.mockResolvedValue({
            ...validPage,
            pageSize: 25
        });

        await expect(
            listInventory(token, 1, 10)
        ).rejects.toThrow(
            "unexpected response"
        );
    });

    it("rejects oversized inventory pages", async () => {

        request.mockResolvedValue({
            ...validPage,
            items: Array.from(
                { length: 11 },
                () => ({ ...validItem })
            )
        });

        await expect(
            listInventory(token, 1, 10)
        ).rejects.toThrow(
            "unexpected response"
        );
    });

    it("rejects inconsistent next-page indicators", async () => {

        request.mockResolvedValue({
            ...validPage,
            hasNextPage: true
        });

        await expect(
            listInventory(token, 1, 10)
        ).rejects.toThrow(
            "unexpected response"
        );
    });

    it("rejects nonboolean next-page indicators", async () => {

        request.mockResolvedValue({
            ...validPage,
            hasNextPage: "false"
        });

        await expect(
            listInventory(token, 1, 10)
        ).rejects.toThrow(
            "unexpected response"
        );
    });

    // INDIVIDUAL INVENTORY RECORD VALIDATION

    it.each(
        [null, undefined, {}, [], "invalid", 123]
            .map(value => [value])
    )("rejects malformed inventory items: %s", async item => {

        request.mockResolvedValue({
            ...validPage,
            items: [item]
        });

        await expect(
            listInventory(token, 1, 10)
        ).rejects.toThrow(
            "unexpected response"
        );
    });

    it.each([
        "categoryItemID",
        "itemName",
        "value"
    ])("rejects missing item field: %s", async field => {

        const item: Record<string, unknown> = {
            ...validItem
        };

        delete item[field];

        request.mockResolvedValue({
            ...validPage,
            items: [item]
        });

        await expect(
            listInventory(token, 1, 10)
        ).rejects.toThrow(
            "unexpected response"
        );
    });

    it.each([
        -1,
        1.5,
        NaN,
        Infinity,
        "1"
    ])("rejects invalid catalog item IDs: %s", async categoryItemID => {

        request.mockResolvedValue({
            ...validPage,
            items: [{
                ...validItem,
                categoryItemID
            }]
        });

        await expect(
            listInventory(token, 1, 10)
        ).rejects.toThrow(
            "unexpected response"
        );
    });

    it.each([
        "",
        "   ",
        123,
        true
    ])("rejects invalid item names: %s", async itemName => {

        request.mockResolvedValue({
            ...validPage,
            items: [{
                ...validItem,
                itemName
            }]
        });

        await expect(
            listInventory(token, 1, 10)
        ).rejects.toThrow(
            "unexpected response"
        );
    });

    it.each([
        -1,
        NaN,
        Infinity,
        -Infinity,
        "25",
        true
    ])("rejects invalid item values: %s", async value => {

        request.mockResolvedValue({
            ...validPage,
            items: [{
                ...validItem,
                value
            }]
        });

        await expect(
            listInventory(token, 1, 10)
        ).rejects.toThrow(
            "unexpected response"
        );
    });

    // API ERROR HANDLING

    it("preserves authentication failures", async () => {

        request.mockRejectedValue(
            new DonationCenterApiError(
                "Login with active donation center account",
                401
            )
        );

        await expect(
            listInventory(token, 1, 10)
        ).rejects.toMatchObject({
            statusCode: 401
        });
    });

    it("propagates unavailable inventory errors", async () => {

        request.mockRejectedValue(
            new DonationCenterApiError(
                "Inventory unavailable for this center",
                400
            )
        );

        await expect(
            listInventory(token, 1, 10)
        ).rejects.toThrow(
            "Inventory unavailable for this center"
        );
    });

    it("propagates server errors", async () => {

        request.mockRejectedValue(
            new Error("Could not load inventory")
        );

        await expect(
            listInventory(token, 1, 10)
        ).rejects.toThrow(
            "Could not load inventory"
        );
    });

    it("propagates network errors", async () => {

        request.mockRejectedValue(
            new Error("Network Error")
        );

        await expect(
            listInventory(token, 1, 10)
        ).rejects.toThrow("Network Error");
    });

    it("propagates cancelled requests", async () => {

        request.mockRejectedValue(
            new DOMException(
                "Request aborted",
                "AbortError"
            )
        );

        await expect(
            listInventory(token, 1, 10)
        ).rejects.toMatchObject({
            name: "AbortError"
        });
    });
});