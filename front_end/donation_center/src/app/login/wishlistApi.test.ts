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

import {
    addWishlistItem,
    listWishlistCatalog,
    loadWishlist,
    removeWishlistItem
} from "./wishlistApi";

// Mock network requests to prevent AWS access.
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

const validWishlistItem = {
    categoryItemID: 1,
    name: "Jacket",
    category: "Clothing"
};

const validCatalogItem = {
    iid: 1,
    itemName: "Jacket",
    categoryName: "Clothing"
};

beforeEach(() => {
    vi.resetAllMocks();
});

describe("Add wishlist item", () => {

    it("returns the updated wishlist", async () => {
        request.mockResolvedValue({
            wishlist: [validWishlistItem]
        });

        expect(
            await addWishlistItem(token, 1)
        ).toEqual([validWishlistItem]);
    });

    it("sends the correct authenticated request", async () => {
        request.mockResolvedValue({
            wishlist: [validWishlistItem]
        });

        await addWishlistItem(token, 1);

        expect(request).toHaveBeenCalledExactlyOnceWith(
            "addWishlistItem",
            {
                method: "POST",
                token,
                body: { categoryItemID: 1 }
            }
        );
    });

    it.each([
        0,
        -1,
        1.5,
        NaN,
        Infinity,
        Number.MAX_SAFE_INTEGER + 1
    ])("rejects invalid item ID %s", async id => {
        await expect(
            addWishlistItem(token, id)
        ).rejects.toThrow("Select a catalog item first.");

        expect(request).not.toHaveBeenCalled();
    });

    it.each([
        "",
        " ",
        "invalid token"
    ])("rejects invalid authentication token", async invalidToken => {
        await expect(
            addWishlistItem(invalidToken, 1)
        ).rejects.toMatchObject({
            statusCode: 401
        });

        expect(request).not.toHaveBeenCalled();
    });

    it("preserves authentication failures", async () => {
        request.mockRejectedValue(
            new DonationCenterApiError("Session expired", 401)
        );

        await expect(
            addWishlistItem(token, 1)
        ).rejects.toMatchObject({
            statusCode: 401
        });
    });

    it("preserves duplicate item errors", async () => {
        request.mockRejectedValue(
            new DonationCenterApiError(
                "This item is already on your wishlist",
                400
            )
        );

        await expect(
            addWishlistItem(token, 1)
        ).rejects.toMatchObject({
            statusCode: 400
        });
    });

    it("preserves catalog busy errors", async () => {
        request.mockRejectedValue(
            new DonationCenterApiError(
                "Catalog is busy. Please try again.",
                503
            )
        );

        await expect(
            addWishlistItem(token, 1)
        ).rejects.toMatchObject({
            statusCode: 503
        });
    });

    it.each([
        null,
        {},
        { wishlist: null },
        { wishlist: "invalid" },
        { wishlist: [null] },
        { wishlist: [{ ...validWishlistItem, categoryItemID: "1" }] },
        { wishlist: [{ ...validWishlistItem, name: "" }] },
        { wishlist: [{ ...validWishlistItem, category: " " }] }
    ])("rejects malformed wishlist responses", async response => {
        request.mockResolvedValue(response);

        await expect(
            addWishlistItem(token, 1)
        ).rejects.toThrow("unexpected response");
    });

    it("accepts nullable wishlist names", async () => {
        const item = {
            categoryItemID: 1,
            name: null,
            category: null
        };

        request.mockResolvedValue({
            wishlist: [item]
        });

        expect(
            await addWishlistItem(token, 1)
        ).toEqual([item]);
    });

    it("rejects duplicate wishlist IDs", async () => {
        request.mockResolvedValue({
            wishlist: [
                validWishlistItem,
                validWishlistItem
            ]
        });

        await expect(
            addWishlistItem(token, 1)
        ).rejects.toThrow("duplicate item IDs");
    });

    it("rejects a response missing the requested item", async () => {
        request.mockResolvedValue({
            wishlist: [{
                ...validWishlistItem,
                categoryItemID: 2
            }]
        });

        await expect(
            addWishlistItem(token, 1)
        ).rejects.toThrow("Unable to confirm");
    });

    it("rejects an empty wishlist after adding an item", async () => {
        request.mockResolvedValue({
            wishlist: []
        });

        await expect(
            addWishlistItem(token, 1)
        ).rejects.toThrow("Unable to confirm");
    });
});

describe("Wishlist catalog", () => {

    it("returns available catalog items", async () => {
        request.mockResolvedValue({
            items: [validCatalogItem]
        });

        expect(
            await listWishlistCatalog()
        ).toEqual([validCatalogItem]);
    });

    it("accepts an empty catalog", async () => {
        request.mockResolvedValue({ items: [] });

        expect(
            await listWishlistCatalog()
        ).toEqual([]);
    });

    it("passes the cancellation signal", async () => {
        const controller = new AbortController();

        request.mockResolvedValue({ items: [] });

        await listWishlistCatalog(controller.signal);

        expect(request).toHaveBeenCalledExactlyOnceWith(
            "listCategoryItems",
            {
                method: "POST",
                signal: controller.signal
            }
        );
    });

    it.each([
        null,
        {},
        { items: null },
        { items: "invalid" },
        { items: [null] },
        { items: [{ ...validCatalogItem, iid: 0 }] },
        { items: [{ ...validCatalogItem, iid: "1" }] },
        { items: [{ ...validCatalogItem, itemName: "" }] },
        { items: [{ ...validCatalogItem, categoryName: " " }] }
    ])("rejects malformed catalog responses", async response => {
        request.mockResolvedValue(response);

        await expect(
            listWishlistCatalog()
        ).rejects.toThrow("unexpected response");
    });

    it("rejects duplicate catalog IDs", async () => {
        request.mockResolvedValue({
            items: [
                validCatalogItem,
                validCatalogItem
            ]
        });

        await expect(
            listWishlistCatalog()
        ).rejects.toThrow("duplicate item IDs");
    });

    it("preserves catalog request failures", async () => {
        request.mockRejectedValue(
            new Error("Catalog unavailable")
        );

        await expect(
            listWishlistCatalog()
        ).rejects.toThrow("Catalog unavailable");
    });
});


// Tests for retrieving the donation center's saved wishlist.
describe("Load wishlist", () => {

    it("returns saved wishlist items", async () => {
        request.mockResolvedValue({
            wishlist: [validWishlistItem]
        });

        expect(
            await loadWishlist(token)
        ).toEqual([validWishlistItem]);
    });

    it("accepts an empty wishlist", async () => {
        request.mockResolvedValue({ wishlist: [] });

        expect(
            await loadWishlist(token)
        ).toEqual([]);
    });

    it("sends the correct authenticated GET request", async () => {
        const controller = new AbortController();

        request.mockResolvedValue({ wishlist: [] });

        await loadWishlist(token, controller.signal);

        expect(request).toHaveBeenCalledExactlyOnceWith(
            "wishlist",
            {
                method: "GET",
                token,
                signal: controller.signal
            }
        );
    });

    it.each([
        "",
        " ",
        "invalid token"
    ])("rejects invalid authentication tokens", async invalidToken => {
        await expect(
            loadWishlist(invalidToken)
        ).rejects.toMatchObject({
            statusCode: 401
        });

        expect(request).not.toHaveBeenCalled();
    });

    it.each([
        null,
        {},
        { wishlist: null },
        { wishlist: "invalid" },
        { wishlist: [null] },
        { wishlist: [{ ...validWishlistItem, categoryItemID: "1" }] },
        { wishlist: [{ ...validWishlistItem, name: "" }] },
        { wishlist: [{ ...validWishlistItem, category: " " }] }
    ])("rejects malformed wishlist responses", async response => {
        request.mockResolvedValue(response);

        await expect(
            loadWishlist(token)
        ).rejects.toThrow("unexpected response");
    });

    it("rejects duplicate wishlist IDs", async () => {
        request.mockResolvedValue({
            wishlist: [
                validWishlistItem,
                validWishlistItem
            ]
        });

        await expect(
            loadWishlist(token)
        ).rejects.toThrow("duplicate item IDs");
    });

    it("preserves authentication failures", async () => {
        request.mockRejectedValue(
            new DonationCenterApiError("Session expired", 401)
        );

        await expect(
            loadWishlist(token)
        ).rejects.toMatchObject({
            statusCode: 401
        });
    });

    it("preserves server failures", async () => {
        request.mockRejectedValue(
            new DonationCenterApiError("Could not load wishlist", 500)
        );

        await expect(
            loadWishlist(token)
        ).rejects.toMatchObject({
            statusCode: 500
        });
    });
});

// Tests for removing items from the donation center's wishlist.
describe("Remove wishlist item", () => {

    it("returns the remaining wishlist items", async () => {
        const remainingItem = {
            categoryItemID: 2,
            name: "Shoes",
            category: "Clothing"
        };

        request.mockResolvedValue({
            wishlist: [remainingItem]
        });

        expect(
            await removeWishlistItem(token, 1)
        ).toEqual([remainingItem]);
    });

    it("accepts an empty wishlist after removing the last item", async () => {
        request.mockResolvedValue({ wishlist: [] });

        expect(
            await removeWishlistItem(token, 1)
        ).toEqual([]);
    });

    it("sends the correct authenticated POST request", async () => {
        request.mockResolvedValue({ wishlist: [] });

        await removeWishlistItem(token, 1);

        expect(request).toHaveBeenCalledExactlyOnceWith(
            "removeWishlistItem",
            {
                method: "POST",
                token,
                body: { categoryItemID: 1 }
            }
        );
    });

    it.each([
        0,
        -1,
        1.5,
        NaN,
        Infinity,
        Number.MAX_SAFE_INTEGER + 1
    ])("rejects invalid item ID %s", async id => {
        await expect(
            removeWishlistItem(token, id)
        ).rejects.toThrow("Select a catalog item first.");

        expect(request).not.toHaveBeenCalled();
    });

    it.each([
        "",
        " ",
        "invalid token"
    ])("rejects invalid authentication tokens", async invalidToken => {
        await expect(
            removeWishlistItem(invalidToken, 1)
        ).rejects.toMatchObject({
            statusCode: 401
        });

        expect(request).not.toHaveBeenCalled();
    });

    it.each([
        null,
        {},
        { wishlist: null },
        { wishlist: "invalid" },
        { wishlist: [null] },
        { wishlist: [{ ...validWishlistItem, categoryItemID: "1" }] },
        { wishlist: [{ ...validWishlistItem, name: "" }] },
        { wishlist: [{ ...validWishlistItem, category: " " }] }
    ])("rejects malformed wishlist responses", async response => {
        request.mockResolvedValue(response);

        await expect(
            removeWishlistItem(token, 1)
        ).rejects.toThrow("unexpected response");
    });

    it("rejects duplicate wishlist IDs", async () => {
        const remainingItem = {
            ...validWishlistItem,
            categoryItemID: 2
        };

        request.mockResolvedValue({
            wishlist: [remainingItem, remainingItem]
        });

        await expect(
            removeWishlistItem(token, 1)
        ).rejects.toThrow("duplicate item IDs");
    });

    it("rejects a response still containing the removed item", async () => {
        request.mockResolvedValue({
            wishlist: [validWishlistItem]
        });

        await expect(
            removeWishlistItem(token, 1)
        ).rejects.toThrow("Unable to confirm");
    });

    it("preserves authentication failures", async () => {
        request.mockRejectedValue(
            new DonationCenterApiError("Session expired", 401)
        );

        await expect(
            removeWishlistItem(token, 1)
        ).rejects.toMatchObject({
            statusCode: 401
        });
    });

    it("preserves catalog busy errors", async () => {
        request.mockRejectedValue(
            new DonationCenterApiError("Catalog is busy", 503)
        );

        await expect(
            removeWishlistItem(token, 1)
        ).rejects.toMatchObject({
            statusCode: 503
        });
    });

    it("preserves server failures", async () => {
        request.mockRejectedValue(
            new DonationCenterApiError("Could not remove wishlist item", 500)
        );

        await expect(
            removeWishlistItem(token, 1)
        ).rejects.toMatchObject({
            statusCode: 500
        });
    });
});
