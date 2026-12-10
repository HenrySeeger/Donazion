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

import { loadDashboard } from "./dashboardApi";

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

const validTotals = {
    inventoryCount: 5,
    inventoryValue: 125
};

describe("Donation Center dashboard", () => {

    beforeEach(() => {
        vi.resetAllMocks();
    });

    // SUCCESSFUL RESPONSES

    it("returns valid dashboard totals", async () => {
        request.mockResolvedValue(validTotals);

        expect(
            await loadDashboard(token)
        ).toEqual(validTotals);
    });

    it("accepts an empty inventory", async () => {
        const totals = {
            inventoryCount: 0,
            inventoryValue: 0
        };

        request.mockResolvedValue(totals);

        expect(
            await loadDashboard(token)
        ).toEqual(totals);
    });

    it("accepts fractional monetary values", async () => {
        const totals = {
            inventoryCount: 3,
            inventoryValue: 25.75
        };

        request.mockResolvedValue(totals);

        expect(
            await loadDashboard(token)
        ).toEqual(totals);
    });

    it("sends the correct authenticated GET request", async () => {
        const controller = new AbortController();

        request.mockResolvedValue(validTotals);

        await loadDashboard(token, controller.signal);

        expect(request).toHaveBeenCalledExactlyOnceWith(
            "dcShowDashboard",
            {
                method: "GET",
                token,
                signal: controller.signal
            }
        );
    });

    // AUTHENTICATION

    it.each([
        "",
        " ",
        "invalid token"
    ])("rejects invalid authentication tokens", async invalidToken => {
        await expect(
            loadDashboard(invalidToken)
        ).rejects.toMatchObject({
            statusCode: 401
        });

        expect(request).not.toHaveBeenCalled();
    });

    it("preserves expired session errors", async () => {
        request.mockRejectedValue(
            new DonationCenterApiError(
                "Session expired",
                401
            )
        );

        await expect(
            loadDashboard(token)
        ).rejects.toMatchObject({
            statusCode: 401
        });
    });

    // INVALID RESPONSES

    it.each([
        null,
        {},
        { ...validTotals, inventoryCount: -1 },
        { ...validTotals, inventoryCount: 1.5 },
        { ...validTotals, inventoryCount: "5" },
        { ...validTotals, inventoryCount: Infinity },
        { ...validTotals, inventoryValue: -25 },
        { ...validTotals, inventoryValue: "125" },
        { ...validTotals, inventoryValue: NaN },
        { ...validTotals, inventoryValue: Infinity }
    ])("rejects invalid dashboard responses", async response => {
        request.mockResolvedValue(response);

        await expect(
            loadDashboard(token)
        ).rejects.toThrow("unexpected response");
    });

    // BACKEND FAILURE

    it("preserves backend request failures", async () => {
        request.mockRejectedValue(
            new DonationCenterApiError(
                "Could not load dashboard",
                500
            )
        );

        await expect(
            loadDashboard(token)
        ).rejects.toMatchObject({
            statusCode: 500
        });
    });
});