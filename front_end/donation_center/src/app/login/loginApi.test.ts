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

import { loginDonationCenter } from "./loginApi";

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

const username = "test-user";
const password = "test-password";

const validSession = {
    name: "Test Donation Center",
    token: "test-token"
};

describe("Donation Center login", () => {

    beforeEach(() => {
        vi.resetAllMocks();
    });

    // SUCCESSFUL AUTHENTICATION

    it("returns a valid authenticated session", async () => {

        request.mockResolvedValue(validSession);

        expect(
            await loginDonationCenter(username, password)
        ).toEqual(validSession);
    });

    it("calls the correct login endpoint", async () => {

        request.mockResolvedValue(validSession);

        await loginDonationCenter(username, password);

        expect(request).toHaveBeenCalledExactlyOnceWith(
            "loginDonationCenter",
            {
                body: {
                    username,
                    password
                }
            }
        );
    });

    it("trims surrounding username whitespace", async () => {

        request.mockResolvedValue(validSession);

        await loginDonationCenter(
            " test-user ",
            password
        );

        expect(request).toHaveBeenCalledWith(
            "loginDonationCenter",
            {
                body: {
                    username,
                    password
                }
            }
        );
    });

    it("preserves password whitespace", async () => {

        request.mockResolvedValue(validSession);

        await loginDonationCenter(
            username,
            " test-password "
        );

        expect(request).toHaveBeenCalledWith(
            "loginDonationCenter",
            {
                body: {
                    username,
                    password: " test-password "
                }
            }
        );
    });

    it("ignores unrelated response fields", async () => {

        request.mockResolvedValue({
            ...validSession,
            message: "Login successful"
        });

        expect(
            await loginDonationCenter(username, password)
        ).toEqual(validSession);
    });

    // REQUIRED CREDENTIALS

    it.each([
        "",
        "   ",
        "\t\n"
    ])("rejects blank usernames: %s", async value => {

        await expect(
            loginDonationCenter(value, password)
        ).rejects.toThrow(
            "Enter username and password."
        );

        expect(request).not.toHaveBeenCalled();
    });

    it.each([
        "",
        "   ",
        "\t\n"
    ])("rejects blank passwords: %s", async value => {

        await expect(
            loginDonationCenter(username, value)
        ).rejects.toThrow(
            "Enter username and password."
        );

        expect(request).not.toHaveBeenCalled();
    });

    // USERNAME LENGTH VALIDATION

    it("accepts a 100-character username", async () => {

        request.mockResolvedValue(validSession);

        await expect(
            loginDonationCenter(
                "A".repeat(100),
                password
            )
        ).resolves.toEqual(validSession);
    });

    it("rejects a 101-character username", async () => {

        await expect(
            loginDonationCenter(
                "A".repeat(101),
                password
            )
        ).rejects.toThrow(
            "Invalid login credentials."
        );

        expect(request).not.toHaveBeenCalled();
    });

    it("accepts Unicode usernames within the limit", async () => {

        request.mockResolvedValue(validSession);

        await expect(
            loginDonationCenter(
                "😀".repeat(100),
                password
            )
        ).resolves.toEqual(validSession);
    });

    it("rejects Unicode usernames exceeding the limit", async () => {

        await expect(
            loginDonationCenter(
                "😀".repeat(101),
                password
            )
        ).rejects.toThrow(
            "Invalid login credentials."
        );

        expect(request).not.toHaveBeenCalled();
    });

    // PASSWORD BYTE VALIDATION

    it("accepts a 72-byte password", async () => {

        request.mockResolvedValue(validSession);

        await expect(
            loginDonationCenter(
                username,
                "A".repeat(72)
            )
        ).resolves.toEqual(validSession);
    });

    it("rejects a 73-byte password", async () => {

        await expect(
            loginDonationCenter(
                username,
                "A".repeat(73)
            )
        ).rejects.toThrow(
            "Invalid login credentials."
        );

        expect(request).not.toHaveBeenCalled();
    });

    it("accepts Unicode passwords totaling 72 bytes", async () => {

        request.mockResolvedValue(validSession);

        await expect(
            loginDonationCenter(
                username,
                "😀".repeat(18)
            )
        ).resolves.toEqual(validSession);
    });

    it("rejects Unicode passwords exceeding 72 bytes", async () => {

        await expect(
            loginDonationCenter(
                username,
                "😀".repeat(19)
            )
        ).rejects.toThrow(
            "Invalid login credentials."
        );

        expect(request).not.toHaveBeenCalled();
    });

    // MALFORMED API RESPONSES

    it.each(
        [null, undefined, {}, [], "success", 123]
            .map(value => [value])
    )(
        "rejects malformed login response: %s",
        async response => {

            request.mockResolvedValue(response);

            await expect(
                loginDonationCenter(username, password)
            ).rejects.toThrow(
                "unexpected login response"
            );
        }
    );

    it.each([
        "",
        "   ",
        null,
        undefined,
        123
    ])("rejects an invalid center name: %s", async name => {

        request.mockResolvedValue({
            ...validSession,
            name
        });

        await expect(
            loginDonationCenter(username, password)
        ).rejects.toThrow(
            "unexpected login response"
        );
    });

    it.each([
        "",
        "   ",
        null,
        undefined,
        123,
        "token with spaces",
        " token",
        "token ",
        "token\nvalue"
    ])("rejects an invalid token: %s", async token => {

        request.mockResolvedValue({
            ...validSession,
            token
        });

        await expect(
            loginDonationCenter(username, password)
        ).rejects.toThrow(
            "unexpected login response"
        );
    });

    // API ERROR HANDLING

    it("propagates invalid credential errors", async () => {

        request.mockRejectedValue(
            new Error("Invalid login credentials")
        );

        await expect(
            loginDonationCenter(username, password)
        ).rejects.toThrow(
            "Invalid login credentials"
        );
    });

    it("propagates inactive account errors", async () => {

        request.mockRejectedValue(
            new Error(
                "Donation center registration is inactive"
            )
        );

        await expect(
            loginDonationCenter(username, password)
        ).rejects.toThrow(
            "Donation center registration is inactive"
        );
    });

    it("preserves typed authentication errors", async () => {

        request.mockRejectedValue(
            new DonationCenterApiError(
                "Authentication failed",
                401
            )
        );

        await expect(
            loginDonationCenter(username, password)
        ).rejects.toMatchObject({
            statusCode: 401,
            message: "Authentication failed"
        });
    });

    it("propagates server errors", async () => {

        request.mockRejectedValue(
            new Error("Could not sign in")
        );

        await expect(
            loginDonationCenter(username, password)
        ).rejects.toThrow("Could not sign in");
    });

    it("propagates network errors", async () => {

        request.mockRejectedValue(
            new Error("Network Error")
        );

        await expect(
            loginDonationCenter(username, password)
        ).rejects.toThrow("Network Error");
    });
});