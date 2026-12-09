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

import { removeDonationCenter } from "./removalApi";

// Prevents actual account deactivation on AWS.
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

const validResponse = {
    active: false,
    message: "Donation center registration deactivated"
};

describe("Donation Center removal", () => {

    beforeEach(() => {
        vi.resetAllMocks();
    });

    // SUCCESSFUL ACCOUNT REMOVAL

    it("accepts confirmed account deactivation", async () => {

        request.mockResolvedValue(validResponse);

        expect(
            await removeDonationCenter(token)
        ).toEqual({
            active: false,
            message: "Donation center registration deactivated."
        });
    });

    it("calls the correct authenticated POST endpoint", async () => {

        request.mockResolvedValue(validResponse);

        await removeDonationCenter(token);

        expect(request).toHaveBeenCalledExactlyOnceWith(
            "removeDonationCenter",
            {
                method: "POST",
                token
            }
        );
    });

    it("accepts explicit deactivation without a message", async () => {

        request.mockResolvedValue({
            active: false
        });

        expect(
            await removeDonationCenter(token)
        ).toMatchObject({
            active: false
        });
    });

    it("ignores unrelated response fields", async () => {

        request.mockResolvedValue({
            ...validResponse,
            name: "Test Donation Center"
        });

        expect(
            await removeDonationCenter(token)
        ).toEqual({
            active: false,
            message: "Donation center registration deactivated."
        });
    });

    // AUTHENTICATION VALIDATION

    it.each([
        "",
        "   ",
        "\t\n",
        " token",
        "token ",
        "token with spaces",
        "token\nvalue"
    ])("rejects invalid tokens: %s", async invalidToken => {

        await expect(
            removeDonationCenter(invalidToken)
        ).rejects.toMatchObject({
            statusCode: 401,
            message: "Please log in again."
        });

        expect(request).not.toHaveBeenCalled();
    });

    // MALFORMED RESPONSES

    it.each(
        [null, undefined, {}, [], "success", 123]
            .map(value => [value])
    )(
        "rejects malformed removal responses: %s",
        async response => {

            request.mockResolvedValue(response);

            await expect(
                removeDonationCenter(token)
            ).rejects.toThrow(
                "could not confirm donation center deactivation"
            );
        }
    );

    it.each([
        true,
        null,
        undefined,
        0,
        1,
        "false",
        "true"
    ])(
        "rejects unconfirmed deactivation: %s",
        async active => {

            request.mockResolvedValue({
                active,
                message: validResponse.message
            });

            await expect(
                removeDonationCenter(token)
            ).rejects.toThrow(
                "could not confirm donation center deactivation"
            );
        }
    );

    // API ERROR HANDLING

    it("preserves expired-session errors", async () => {

        request.mockRejectedValue(
            new DonationCenterApiError(
                "Authentication failed",
                401
            )
        );

        await expect(
            removeDonationCenter(token)
        ).rejects.toMatchObject({
            statusCode: 401,
            message: "Authentication failed"
        });
    });

    it("preserves forbidden request errors", async () => {

        request.mockRejectedValue(
            new DonationCenterApiError(
                "Forbidden",
                403
            )
        );

        await expect(
            removeDonationCenter(token)
        ).rejects.toMatchObject({
            statusCode: 403
        });
    });

    it("preserves backend removal errors", async () => {

        request.mockRejectedValue(
            new DonationCenterApiError(
                "Could not remove donation center",
                500
            )
        );

        await expect(
            removeDonationCenter(token)
        ).rejects.toMatchObject({
            statusCode: 500,
            message: "Could not remove donation center"
        });
    });

    it("propagates network errors", async () => {

        request.mockRejectedValue(
            new Error("Network Error")
        );

        await expect(
            removeDonationCenter(token)
        ).rejects.toThrow("Network Error");
    });

    it("does not automatically retry failed removal requests", async () => {

        request.mockRejectedValue(
            new Error("Network Error")
        );

        await expect(
            removeDonationCenter(token)
        ).rejects.toThrow("Network Error");

        expect(request).toHaveBeenCalledTimes(1);
    });
});