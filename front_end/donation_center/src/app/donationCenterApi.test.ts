import {
    describe,
    it,
    expect,
    vi,
    beforeEach,
    afterEach
} from "vitest";

import {
    donationCenterRequest,
    DonationCenterApiError
} from "./donationCenterApi";

const BASE_URL = "https://example.com/prod/donazion";
const mockFetch = vi.fn();

const validLogin = {
    name: "Test Donation Center",
    token: "test-token"
};

// Creates a simulated API response.
function respond(data: unknown, status = 200) {
    mockFetch.mockResolvedValue(
        new Response(JSON.stringify(data), {
            status,
            headers: {
                "Content-Type": "application/json"
            }
        })
    );
}

describe("Donation Center shared API", () => {

    beforeEach(() => {
        vi.resetAllMocks();
        vi.stubGlobal("fetch", mockFetch);

        vi.stubEnv(
            "NEXT_PUBLIC_DONAZION_API_URL",
            BASE_URL
        );
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.unstubAllEnvs();
    });

    // SUCCESSFUL RESPONSES

    it("accepts a direct API response", async () => {
        respond(validLogin);

        expect(
            await donationCenterRequest(
                "loginDonationCenter"
            )
        ).toEqual(validLogin);
    });

    it("accepts a wrapped JSON response", async () => {
        respond({
            statusCode: 200,
            body: JSON.stringify(validLogin)
        });

        expect(
            await donationCenterRequest(
                "loginDonationCenter"
            )
        ).toEqual(validLogin);
    });

    it("accepts a wrapped object response", async () => {
        respond({
            statusCode: 200,
            body: validLogin
        });

        expect(
            await donationCenterRequest(
                "loginDonationCenter"
            )
        ).toEqual(validLogin);
    });

    it("accepts a string status code", async () => {
        respond({
            statusCode: "200",
            body: validLogin
        });

        expect(
            await donationCenterRequest(
                "loginDonationCenter"
            )
        ).toEqual(validLogin);
    });

    it("accepts HTTP 201 responses", async () => {
        respond({
            message: "Registered"
        }, 201);

        expect(
            await donationCenterRequest(
                "registerDonationCenter"
            )
        ).toEqual({
            message: "Registered"
        });
    });

    // REQUEST CONFIGURATION

    it("uses POST by default", async () => {
        respond(validLogin);

        await donationCenterRequest(
            "loginDonationCenter"
        );

        expect(mockFetch).toHaveBeenCalledWith(
            `${BASE_URL}/loginDonationCenter`,
            expect.objectContaining({
                method: "POST"
            })
        );
    });

    it("serializes the request body", async () => {
        respond(validLogin);

        const body = {
            username: "test-user",
            password: "test-password"
        };

        await donationCenterRequest(
            "loginDonationCenter",
            { body }
        );

        expect(mockFetch).toHaveBeenCalledWith(
            `${BASE_URL}/loginDonationCenter`,
            expect.objectContaining({
                body: JSON.stringify(body)
            })
        );
    });

    it("includes JSON content type for POST", async () => {
        respond(validLogin);

        await donationCenterRequest(
            "loginDonationCenter"
        );

        expect(mockFetch).toHaveBeenCalledWith(
            expect.any(String),
            expect.objectContaining({
                headers: {
                    "Content-Type": "application/json"
                }
            })
        );
    });

    it("supports authenticated GET requests", async () => {
        respond({
            items: [],
            hasNextPage: false
        });

        await donationCenterRequest(
            "listInventory?page=1&pageSize=10",
            {
                method: "GET",
                token: "test-token"
            }
        );

        expect(mockFetch).toHaveBeenCalledWith(
            `${BASE_URL}/listInventory?page=1&pageSize=10`,
            expect.objectContaining({
                method: "GET",
                headers: {
                    Authorization: "Bearer test-token"
                },
                body: undefined
            })
        );
    });

    it("includes authorization for POST requests", async () => {
        respond({ active: false });

        await donationCenterRequest(
            "removeDonationCenter",
            {
                token: "test-token"
            }
        );

        expect(mockFetch).toHaveBeenCalledWith(
            expect.any(String),
            expect.objectContaining({
                headers: {
                    "Content-Type": "application/json",
                    Authorization: "Bearer test-token"
                }
            })
        );
    });

    it("forwards the request cancellation signal", async () => {
        respond({ items: [] });

        const controller = new AbortController();

        await donationCenterRequest(
            "listInventory",
            {
                method: "GET",
                signal: controller.signal
            }
        );

        expect(mockFetch).toHaveBeenCalledWith(
            expect.any(String),
            expect.objectContaining({
                signal: controller.signal
            })
        );
    });

    it("normalizes duplicate URL slashes", async () => {
        vi.stubEnv(
            "NEXT_PUBLIC_DONAZION_API_URL",
            BASE_URL + "/"
        );

        respond(validLogin);

        await donationCenterRequest(
            "/loginDonationCenter"
        );

        expect(mockFetch).toHaveBeenCalledWith(
            `${BASE_URL}/loginDonationCenter`,
            expect.any(Object)
        );
    });

    // CONFIGURATION VALIDATION

    it.each(["", "   ", undefined])(
        "rejects missing API configuration: %s",
        async apiURL => {

            vi.stubEnv(
                "NEXT_PUBLIC_DONAZION_API_URL",
                apiURL
            );

            await expect(
                donationCenterRequest(
                    "loginDonationCenter"
                )
            ).rejects.toThrow("API URL is missing");

            expect(mockFetch).not.toHaveBeenCalled();
        }
    );

    it.each(["", "   "])(
        "rejects blank authentication tokens: %s",
        async token => {

            await expect(
                donationCenterRequest(
                    "listInventory",
                    { token }
                )
            ).rejects.toMatchObject({
                statusCode: 401
            });

            expect(mockFetch).not.toHaveBeenCalled();
        }
    );

    // HTTP ERRORS

    it.each([400, 401, 403, 409, 500, 503])(
        "rejects HTTP status %s",
        async status => {

            respond({
                error: "Request rejected"
            }, status);

            await expect(
                donationCenterRequest("testEndpoint")
            ).rejects.toMatchObject({
                statusCode: status,
                message: "Request rejected"
            });
        }
    );

    it("creates a typed API error", async () => {
        respond({
            error: "Authentication required"
        }, 401);

        await expect(
            donationCenterRequest("listInventory")
        ).rejects.toBeInstanceOf(
            DonationCenterApiError
        );
    });

    it("uses backend message fields", async () => {
        respond({
            message: "Username already in use"
        }, 409);

        await expect(
            donationCenterRequest(
                "registerDonationCenter"
            )
        ).rejects.toThrow("Username already in use");
    });

    it("uses fallback messages when necessary", async () => {
        respond({}, 500);

        await expect(
            donationCenterRequest("testEndpoint")
        ).rejects.toThrow(
            "Donation center request failed."
        );
    });

    // WRAPPED LAMBDA ERRORS

    it.each([400, 401, 409, 500, 503])(
        "rejects wrapped Lambda status %s",
        async status => {

            respond({
                statusCode: status,
                body: JSON.stringify({
                    error: "Lambda request failed"
                })
            });

            await expect(
                donationCenterRequest("testEndpoint")
            ).rejects.toMatchObject({
                statusCode: status,
                message: "Lambda request failed"
            });
        }
    );

    it("rejects HTTP errors despite wrapped success", async () => {
        respond({
            statusCode: 200,
            body: validLogin
        }, 500);

        await expect(
            donationCenterRequest("testEndpoint")
        ).rejects.toMatchObject({
            statusCode: 500
        });
    });

    it("recognizes wrapped authentication failures", async () => {
        respond({
            statusCode: 401,
            body: {
                error: "Login required"
            }
        });

        await expect(
            donationCenterRequest("listInventory")
        ).rejects.toMatchObject({
            statusCode: 401,
            message: "Login required"
        });
    });

    it("recognizes non-proxy Lambda errors", async () => {
        respond({
            errorMessage: "Invalid login credentials"
        });

        await expect(
            donationCenterRequest(
                "loginDonationCenter"
            )
        ).rejects.toThrow(
            "Invalid login credentials"
        );
    });

    // MALFORMED RESPONSES

    it.each(
        [
            null,
            true,
            {},
            [],
            99,
            600,
            200.5,
            "invalid",
            "2000"
        ].map(value => [value])
    )("rejects invalid Lambda status: %s", async statusCode => {

        respond({
            statusCode,
            body: validLogin
        });

        await expect(
            donationCenterRequest("testEndpoint")
        ).rejects.toThrow("invalid status code");
    });

    it("rejects malformed wrapped JSON", async () => {
        respond({
            statusCode: 200,
            body: "{invalid JSON"
        });

        await expect(
            donationCenterRequest("testEndpoint")
        ).rejects.toThrow("invalid response");
    });

    it("preserves error status with malformed wrapped JSON", async () => {
        respond({
            statusCode: 401,
            body: "{invalid JSON"
        });

        await expect(
            donationCenterRequest("testEndpoint")
        ).rejects.toMatchObject({
            statusCode: 401
        });
    });

    it("rejects non-JSON successful responses", async () => {
        mockFetch.mockResolvedValue(
            new Response("Not JSON", {
                status: 200
            })
        );

        await expect(
            donationCenterRequest("testEndpoint")
        ).rejects.toThrow("invalid response");
    });

    it("preserves HTTP errors with non-JSON bodies", async () => {
        mockFetch.mockResolvedValue(
            new Response("Server error", {
                status: 500
            })
        );

        await expect(
            donationCenterRequest("testEndpoint")
        ).rejects.toMatchObject({
            statusCode: 500
        });
    });

    // NETWORK ERRORS

    it("propagates network failures", async () => {
        mockFetch.mockRejectedValue(
            new Error("Network Error")
        );

        await expect(
            donationCenterRequest("testEndpoint")
        ).rejects.toThrow("Network Error");
    });

    it("propagates cancelled requests", async () => {
        mockFetch.mockRejectedValue(
            new DOMException(
                "Request aborted",
                "AbortError"
            )
        );

        await expect(
            donationCenterRequest("listInventory")
        ).rejects.toMatchObject({
            name: "AbortError"
        });
    });
});