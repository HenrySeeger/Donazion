import {
    describe,
    it,
    expect,
    vi,
    beforeEach
} from "vitest";

import { donationCenterRequest } from "./donationCenterApi";

import {
    registerDonationCenter,
    validateRegistration,
    type RegistrationData
} from "./registrationApi";

// Prevents requests from reaching AWS.
vi.mock("./donationCenterApi", async importOriginal => {
    const original =
        await importOriginal<typeof import("./donationCenterApi")>();

    return {
        ...original,
        donationCenterRequest: vi.fn()
    };
});

const request = vi.mocked(donationCenterRequest);

const validRegistration: RegistrationData = {
    name: "Test Donation Center",
    streetAddress: "123 Main Street",
    latitude: 42.2626,
    longitude: -71.8023,
    username: "test-user",
    password: "test-password"
};

const validResponse = {
    name: "Test Donation Center",
    message: "Donation center registered successfully"
};

describe("Donation Center registration", () => {

    beforeEach(() => {
        vi.resetAllMocks();
    });

    // VALID REGISTRATION DATA

    it("accepts valid registration data", () => {
        expect(
            validateRegistration(validRegistration)
        ).toEqual(validRegistration);
    });

    it("trims names, addresses and usernames", () => {

        expect(
            validateRegistration({
                ...validRegistration,
                name: " Test Donation Center ",
                streetAddress: " 123 Main Street ",
                username: " test-user "
            })
        ).toEqual(validRegistration);
    });

    it("preserves password whitespace", () => {

        const password = " test-password ";

        expect(
            validateRegistration({
                ...validRegistration,
                password
            }).password
        ).toBe(password);
    });

    it("does not modify the original registration", () => {

        const registration = {
            ...validRegistration,
            name: " Test Donation Center "
        };

        validateRegistration(registration);

        expect(registration.name)
            .toBe(" Test Donation Center ");
    });

    it("accepts zero coordinates", () => {
        expect(() =>
            validateRegistration({
                ...validRegistration,
                latitude: 0,
                longitude: 0
            })
        ).not.toThrow();
    });

    it.each([
        [-90, -180],
        [90, 180],
        [-90, 180],
        [90, -180]
    ])(
        "accepts boundary coordinates %s, %s",
        (latitude, longitude) => {

            expect(() =>
                validateRegistration({
                    ...validRegistration,
                    latitude,
                    longitude
                })
            ).not.toThrow();
        }
    );

    // REQUIRED FIELDS

    it.each([
        "name",
        "streetAddress",
        "username",
        "password"
    ] as const)(
        "rejects an empty %s",
        field => {

            expect(() =>
                validateRegistration({
                    ...validRegistration,
                    [field]: ""
                })
            ).toThrow("Fill in all registration fields.");
        }
    );

    it.each([
        "name",
        "streetAddress",
        "username",
        "password"
    ] as const)(
        "rejects a whitespace-only %s",
        field => {

            expect(() =>
                validateRegistration({
                    ...validRegistration,
                    [field]: "   "
                })
            ).toThrow("Fill in all registration fields.");
        }
    );

    // NAME AND ADDRESS LIMITS

    it.each([
        "name",
        "streetAddress",
        "username"
    ] as const)(
        "accepts 100 characters in %s",
        field => {

            expect(() =>
                validateRegistration({
                    ...validRegistration,
                    [field]: "A".repeat(100)
                })
            ).not.toThrow();
        }
    );

    it.each([
        "name",
        "streetAddress",
        "username"
    ] as const)(
        "rejects 101 characters in %s",
        field => {

            expect(() =>
                validateRegistration({
                    ...validRegistration,
                    [field]: "A".repeat(101)
                })
            ).toThrow("100 characters");
        }
    );

    it("accepts Unicode names within the character limit", () => {
        expect(() =>
            validateRegistration({
                ...validRegistration,
                name: "😀".repeat(100)
            })
        ).not.toThrow();
    });

    // PASSWORD BYTE LIMITS

    it("accepts a 72-byte password", () => {
        expect(() =>
            validateRegistration({
                ...validRegistration,
                password: "A".repeat(72)
            })
        ).not.toThrow();
    });

    it("rejects a 73-byte password", () => {
        expect(() =>
            validateRegistration({
                ...validRegistration,
                password: "A".repeat(73)
            })
        ).toThrow("72 bytes or fewer");
    });

    it("accepts Unicode passwords totaling 72 bytes", () => {
        expect(() =>
            validateRegistration({
                ...validRegistration,
                password: "😀".repeat(18)
            })
        ).not.toThrow();
    });

    it("rejects Unicode passwords exceeding 72 bytes", () => {
        expect(() =>
            validateRegistration({
                ...validRegistration,
                password: "😀".repeat(19)
            })
        ).toThrow("72 bytes or fewer");
    });

    // COORDINATE VALIDATION

    it.each([
        -90.001,
        90.001,
        NaN,
        Infinity,
        -Infinity
    ])(
        "rejects invalid latitude: %s",
        latitude => {

            expect(() =>
                validateRegistration({
                    ...validRegistration,
                    latitude
                })
            ).toThrow("Latitude must be between -90 and 90.");
        }
    );

    it.each([
        -180.001,
        180.001,
        NaN,
        Infinity,
        -Infinity
    ])(
        "rejects invalid longitude: %s",
        longitude => {

            expect(() =>
                validateRegistration({
                    ...validRegistration,
                    longitude
                })
            ).toThrow(
                "Longitude must be between -180 and 180."
            );
        }
    );

    // API INTEGRATION

    it("calls the correct registration endpoint", async () => {

        request.mockResolvedValue(validResponse);

        await registerDonationCenter(validRegistration);

        expect(request).toHaveBeenCalledExactlyOnceWith(
            "registerDonationCenter",
            { body: validRegistration }
        );
    });

    it("sends normalized registration fields", async () => {

        request.mockResolvedValue(validResponse);

        await registerDonationCenter({
            ...validRegistration,
            name: " Test Donation Center ",
            streetAddress: " 123 Main Street ",
            username: " test-user "
        });

        expect(request).toHaveBeenCalledWith(
            "registerDonationCenter",
            { body: validRegistration }
        );
    });

    it("returns the confirmed registration result", async () => {

        request.mockResolvedValue(validResponse);

        expect(
            await registerDonationCenter(validRegistration)
        ).toEqual(validResponse);
    });

    it("does not contact the API for invalid input", async () => {

        await expect(
            registerDonationCenter({
                ...validRegistration,
                latitude: 100
            })
        ).rejects.toThrow("Latitude");

        expect(request).not.toHaveBeenCalled();
    });

    // MALFORMED API RESPONSES

    it.each(
        [null, undefined, {}, [], "success", 123]
            .map(value => [value])
    )(
        "rejects malformed registration response: %s",
        async response => {

            request.mockResolvedValue(response);

            await expect(
                registerDonationCenter(validRegistration)
            ).rejects.toThrow(
                "unexpected registration response"
            );
        }
    );

    it("rejects a missing donation center name", async () => {

        request.mockResolvedValue({
            message: validResponse.message
        });

        await expect(
            registerDonationCenter(validRegistration)
        ).rejects.toThrow(
            "unexpected registration response"
        );
    });

    it("rejects a mismatched donation center name", async () => {

        request.mockResolvedValue({
            ...validResponse,
            name: "Different Donation Center"
        });

        await expect(
            registerDonationCenter(validRegistration)
        ).rejects.toThrow(
            "unexpected registration response"
        );
    });

    it("rejects a missing success message", async () => {

        request.mockResolvedValue({
            name: validResponse.name
        });

        await expect(
            registerDonationCenter(validRegistration)
        ).rejects.toThrow(
            "unexpected registration response"
        );
    });

    it("rejects an unexpected success message", async () => {

        request.mockResolvedValue({
            ...validResponse,
            message: "Unknown result"
        });

        await expect(
            registerDonationCenter(validRegistration)
        ).rejects.toThrow(
            "unexpected registration response"
        );
    });

    // API ERRORS

    it("propagates duplicate username errors", async () => {

        request.mockRejectedValue(
            new Error("Username already in use")
        );

        await expect(
            registerDonationCenter(validRegistration)
        ).rejects.toThrow("Username already in use");
    });

    it("propagates server errors", async () => {

        request.mockRejectedValue(
            new Error("Could not register the donation center")
        );

        await expect(
            registerDonationCenter(validRegistration)
        ).rejects.toThrow(
            "Could not register the donation center"
        );
    });

    it("propagates network errors", async () => {

        request.mockRejectedValue(
            new Error("Network Error")
        );

        await expect(
            registerDonationCenter(validRegistration)
        ).rejects.toThrow("Network Error");
    });
});