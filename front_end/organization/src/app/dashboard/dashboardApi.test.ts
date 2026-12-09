import { describe, it, expect, vi, beforeEach } from "vitest";
import { catalogRequest } from "../catalogApi";
import {
    getDashboard,
    parseDashboardResponse
} from "./dashboardApi";

// Prevent requests from reaching AWS.
vi.mock("../catalogApi", () => ({
    catalogRequest: vi.fn()
}));

const request = vi.mocked(catalogRequest);

const validDashboard = {
    numDonationCenters: 5,
    numItems: 20,
    avgItemsPerDonationCenter: 4,
    totalInventoryValue: 500,
    avgInventoryValuePerDonationCenter: 100,
    numCategories: 3,
    numCategoryItems: 15,
    lowestLow: 5,
    highestHigh: 100
};

describe("Organization dashboard API", () => {
    beforeEach(() => {
        vi.resetAllMocks();
    });

    it("accepts valid dashboard statistics", () => {
        expect(
            parseDashboardResponse(validDashboard)
        ).toEqual(validDashboard);
    });

    it("accepts an empty dashboard", () => {
        const empty = Object.fromEntries(
            Object.keys(validDashboard).map(
                key => [key, 0]
            )
        );

        expect(
            parseDashboardResponse(empty)
        ).toEqual(empty);
    });

    it("accepts fractional monetary values and averages", () => {
        const payload = {
            ...validDashboard,
            avgItemsPerDonationCenter: 4.25,
            totalInventoryValue: 501.25,
            avgInventoryValuePerDonationCenter: 100.25
        };

        expect(
            parseDashboardResponse(payload)
        ).toEqual(payload);
    });

    it.each(
        [null, undefined, [], "invalid", 123]
            .map(value => [value])
    )("rejects malformed response: %s", payload => {
        expect(() =>
            parseDashboardResponse(payload)
        ).toThrow("invalid dashboard statistics");
    });

    // Each dashboard statistic is required.
    it.each(Object.keys(validDashboard))(
        "rejects missing statistic: %s",
        field => {
            const payload: Record<string, unknown> = {
                ...validDashboard
            };

            delete payload[field];

            expect(() =>
                parseDashboardResponse(payload)
            ).toThrow("invalid dashboard statistics");
        }
    );

    it.each([
        -1,
        NaN,
        Infinity,
        null,
        "100"
    ])("rejects invalid inventory value: %s", value => {
        expect(() =>
            parseDashboardResponse({
                ...validDashboard,
                totalInventoryValue: value
            })
        ).toThrow("invalid dashboard statistics");
    });

    it.each([
        "numDonationCenters",
        "numItems",
        "numCategories",
        "numCategoryItems"
    ])("rejects fractional count: %s", field => {
        expect(() =>
            parseDashboardResponse({
                ...validDashboard,
                [field]: 1.5
            })
        ).toThrow("invalid dashboard statistics");
    });

    it("rejects reversed inventory value ranges", () => {
        expect(() =>
            parseDashboardResponse({
                ...validDashboard,
                lowestLow: 200,
                highestHigh: 100
            })
        ).toThrow("invalid inventory value range");
    });

    it("calls the correct dashboard endpoint", async () => {
        request.mockResolvedValue(validDashboard);

        await getDashboard();

        expect(request).toHaveBeenCalledWith(
            "orgShowDashboard"
        );
    });

    it("returns validated dashboard data", async () => {
        request.mockResolvedValue(validDashboard);

        expect(await getDashboard())
            .toEqual(validDashboard);
    });

    it("rejects malformed successful responses", async () => {
        request.mockResolvedValue({});

        await expect(getDashboard())
            .rejects.toThrow("invalid dashboard statistics");
    });

    it("propagates expired session errors", async () => {
        request.mockRejectedValue(
            new Error("Your session has expired.")
        );

        await expect(getDashboard())
            .rejects.toThrow("Your session has expired.");
    });

    it("propagates network errors", async () => {
        request.mockRejectedValue(
            new Error("Network Error")
        );

        await expect(getDashboard())
            .rejects.toThrow("Network Error");
    });
});