import {
    describe,
    it,
    expect,
    vi,
    beforeEach
} from "vitest";

import { catalogRequest } from "../catalogApi";
import { listDonationCenters } from "./centersApi";

// Prevent requests from reaching the live AWS backend.
vi.mock("../catalogApi", () => ({
    catalogRequest: vi.fn()
}));

const request = vi.mocked(catalogRequest);

// Example donation center returned by the backend.
const validCenter = {
    name: "Test Donation Center",
    address: "123 Test Street",
    inventoryCount: 15,
    inventoryValue: 250.50
};

describe("Organization donation center API", () => {

    beforeEach(() => {
        vi.resetAllMocks();
    });

    // SUCCESSFUL RESPONSES

    it("calls the correct endpoint", async () => {
        request.mockResolvedValue([]);

        await listDonationCenters();

        expect(request).toHaveBeenCalledWith(
            "listDonationCenters"
        );
    });

    it("accepts a valid donation center", async () => {
        request.mockResolvedValue([validCenter]);

        expect(await listDonationCenters())
            .toEqual([validCenter]);
    });

    it("accepts multiple donation centers", async () => {
        const centers = [
            validCenter,
            {
                ...validCenter,
                name: "Second Donation Center"
            }
        ];

        request.mockResolvedValue(centers);

        expect(await listDonationCenters())
            .toEqual(centers);
    });

    it("accepts an empty donation center list", async () => {
        request.mockResolvedValue([]);

        expect(await listDonationCenters())
            .toEqual([]);
    });

    it("accepts a center with no inventory", async () => {
        const center = {
            ...validCenter,
            inventoryCount: 0,
            inventoryValue: 0
        };

        request.mockResolvedValue([center]);

        expect(await listDonationCenters())
            .toEqual([center]);
    });

    it("accepts fractional monetary values", async () => {
        const center = {
            ...validCenter,
            inventoryValue: 123.45
        };

        request.mockResolvedValue([center]);

        expect(await listDonationCenters())
            .toEqual([center]);
    });

    it("preserves the original center order", async () => {
        const centers = [
            { ...validCenter, name: "Center B" },
            { ...validCenter, name: "Center A" }
        ];

        request.mockResolvedValue(centers);

        expect(await listDonationCenters())
            .toEqual(centers);
    });

    // RESPONSE VALIDATION

    it.each(
        [null, undefined, {}, "invalid", 123]
            .map(value => [value])
    )("rejects invalid response: %s", async payload => {
        request.mockResolvedValue(payload);

        await expect(listDonationCenters())
            .rejects.toThrow(
                "invalid donation center information"
            );
    });

    it.each(
        [null, undefined, [], "invalid", 123]
            .map(value => [value])
    )("rejects invalid center: %s", async center => {
        request.mockResolvedValue([center]);

        await expect(listDonationCenters())
            .rejects.toThrow(
                "invalid donation center information"
            );
    });

    it.each([
        "name",
        "inventoryCount",
        "inventoryValue"
    ])("rejects missing field: %s", async field => {
        const center: Record<string, unknown> = {
            ...validCenter
        };

        delete center[field];

        request.mockResolvedValue([center]);

        await expect(listDonationCenters())
            .rejects.toThrow(
                "invalid donation center information"
            );
    });

    // DONATION CENTER NAME VALIDATION

    it.each([
        "",
        "   ",
        null,
        123
    ])("rejects invalid center name: %s", async name => {
        request.mockResolvedValue([
            {
                ...validCenter,
                name
            }
        ]);

        await expect(listDonationCenters())
            .rejects.toThrow(
                "invalid donation center information"
            );
    });

    // INVENTORY COUNT VALIDATION

    it.each([
        -1,
        1.5,
        NaN,
        Infinity,
        "15",
        null,
        Number.MAX_SAFE_INTEGER + 1
    ])("rejects invalid inventory count: %s", async inventoryCount => {
        request.mockResolvedValue([
            {
                ...validCenter,
                inventoryCount
            }
        ]);

        await expect(listDonationCenters())
            .rejects.toThrow(
                "invalid donation center information"
            );
    });

    // INVENTORY VALUE VALIDATION

    it.each([
        -1,
        NaN,
        Infinity,
        "250.50",
        null
    ])("rejects invalid inventory value: %s", async inventoryValue => {
        request.mockResolvedValue([
            {
                ...validCenter,
                inventoryValue
            }
        ]);

        await expect(listDonationCenters())
            .rejects.toThrow(
                "invalid donation center information"
            );
    });

    it("rejects lists containing an invalid center", async () => {
        request.mockResolvedValue([
            validCenter,
            {
                ...validCenter,
                inventoryCount: -1
            }
        ]);

        await expect(listDonationCenters())
            .rejects.toThrow(
                "invalid donation center information"
            );
    });

    // API ERROR HANDLING

    it("propagates expired session errors", async () => {
        request.mockRejectedValue(
            new Error("Your session has expired.")
        );

        await expect(listDonationCenters())
            .rejects.toThrow("Your session has expired.");
    });

    it("propagates server errors", async () => {
        request.mockRejectedValue(
            new Error("Unable to retrieve donation centers.")
        );

        await expect(listDonationCenters())
            .rejects.toThrow(
                "Unable to retrieve donation centers."
            );
    });

    it("propagates network errors", async () => {
        request.mockRejectedValue(
            new Error("Network Error")
        );

        await expect(listDonationCenters())
            .rejects.toThrow("Network Error");
    });
});