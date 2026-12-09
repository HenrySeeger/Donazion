import {
    describe,
    it,
    expect,
    vi,
    beforeEach,
    afterEach
} from "vitest";

import { awsInstance } from "./AWS";
import { catalogRequest } from "./catalogApi";

// Prevent requests from reaching the live AWS backend.
vi.mock("./AWS", () => ({
    awsInstance: {
        post: vi.fn()
    }
}));

const request = vi.mocked(awsInstance.post);

// Simulates browser session storage.
const storage = new Map<string, string>();

const sessionMock = {
    getItem: vi.fn((key: string) =>
        storage.get(key) ?? null
    ),

    setItem: vi.fn((key: string, value: string) => {
        storage.set(key, value);
    }),

    removeItem: vi.fn((key: string) => {
        storage.delete(key);
    }),

    clear: vi.fn(() => storage.clear())
};

const TOKEN_KEY = "organizationToken";
const TOKEN = "test-organization-token";

describe("Organization catalog API", () => {

    beforeEach(() => {
        vi.resetAllMocks();

        storage.clear();
        storage.set(TOKEN_KEY, TOKEN);

        vi.stubGlobal("sessionStorage", sessionMock);
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    // Creates a simulated AWS response.
    function respond(data: unknown, status = 200) {
        request.mockResolvedValue({
            data,
            status
        });
    }

    it("calls the correct endpoint", async () => {
        respond({ categories: [] });

        await catalogRequest("catalogItems");

        expect(request).toHaveBeenCalledWith(
            "catalogItems",
            {},
            expect.any(Object)
        );
    });

    it("includes the authentication token", async () => {
        respond({ categories: [] });

        await catalogRequest("catalogItems");

        expect(request).toHaveBeenCalledWith(
            "catalogItems",
            {},
            expect.objectContaining({
                headers: {
                    Authorization: `Bearer ${TOKEN}`
                }
            })
        );
    });

    it("preserves the request payload", async () => {
        respond({ success: true });

        const payload = {
            CID: 1,
            name: "Test Category"
        };

        await catalogRequest("testEndpoint", payload);

        expect(request).toHaveBeenCalledWith(
            "testEndpoint",
            payload,
            expect.any(Object)
        );
    });

    it("rejects missing authentication", async () => {
        storage.delete(TOKEN_KEY);

        await expect(
            catalogRequest("catalogItems")
        ).rejects.toThrow("Please log in again.");

        expect(request).not.toHaveBeenCalled();
    });

    it("rejects empty authentication", async () => {
        storage.set(TOKEN_KEY, "");

        await expect(
            catalogRequest("catalogItems")
        ).rejects.toThrow("Please log in again.");

        expect(request).not.toHaveBeenCalled();
    });

    it("rejects whitespace authentication", async () => {
        storage.set(TOKEN_KEY, "   ");

        await expect(
            catalogRequest("catalogItems")
        ).rejects.toThrow("Please log in again.");
    });

    it("accepts a direct API response", async () => {
        const payload = { categories: [] };

        respond(payload);

        expect(
            await catalogRequest("catalogItems")
        ).toEqual(payload);
    });

    it("accepts a wrapped JSON response", async () => {
        const payload = { categories: [] };

        respond({
            statusCode: 200,
            body: JSON.stringify(payload)
        });

        expect(
            await catalogRequest("catalogItems")
        ).toEqual(payload);
    });

    it("accepts a wrapped object response", async () => {
        const payload = { categories: [] };

        respond({
            statusCode: 200,
            body: payload
        });

        expect(
            await catalogRequest("catalogItems")
        ).toEqual(payload);
    });

    it("accepts an array response", async () => {
        respond([]);

        expect(
            await catalogRequest("catalogItems")
        ).toEqual([]);
    });

    it("rejects malformed JSON", async () => {
        respond({
            statusCode: 200,
            body: "invalid JSON"
        });

        await expect(
            catalogRequest("catalogItems")
        ).rejects.toThrow(
            "The server returned an invalid response."
        );
    });

    it("handles an HTTP 401 response", async () => {
        respond({}, 401);

        await expect(
            catalogRequest("catalogItems")
        ).rejects.toThrow("Your session has expired.");

        expect(storage.has(TOKEN_KEY)).toBe(false);
    });

    it("handles a wrapped 401 response", async () => {
        respond({
            statusCode: 401,
            body: "{}"
        });

        await expect(
            catalogRequest("catalogItems")
        ).rejects.toThrow("Your session has expired.");

        expect(storage.has(TOKEN_KEY)).toBe(false);
    });

    it("clears expired sessions despite malformed JSON", async () => {
        respond({
            statusCode: 401,
            body: "invalid JSON"
        });

        await expect(
            catalogRequest("catalogItems")
        ).rejects.toThrow("Your session has expired.");

        expect(storage.has(TOKEN_KEY)).toBe(false);
    });

    it("preserves a newer authentication token", async () => {
        request.mockImplementation(async () => {
            storage.set(TOKEN_KEY, "new-token");

            return {
                status: 401,
                data: {}
            };
        });

        await expect(
            catalogRequest("catalogItems")
        ).rejects.toThrow("Your session has expired.");

        expect(storage.get(TOKEN_KEY)).toBe("new-token");
    });

    it("preserves authentication on successful requests", async () => {
        respond({ categories: [] });

        await catalogRequest("catalogItems");

        expect(storage.get(TOKEN_KEY)).toBe(TOKEN);
    });

    it.each([
        "invalid",
        99,
        600,
        200.5,
        Infinity
    ])("rejects invalid status code: %s", async statusCode => {
        respond({
            statusCode,
            body: {}
        });

        await expect(
            catalogRequest("catalogItems")
        ).rejects.toThrow(
            "The server returned an invalid status code."
        );
    });

    it("accepts numeric string status codes", async () => {
        respond({
            statusCode: "200",
            body: "{}"
        });

        expect(
            await catalogRequest("catalogItems")
        ).toEqual({});
    });

    it("displays backend message errors", async () => {
        respond({
            statusCode: 400,
            body: {
                message: "Invalid category."
            }
        });

        await expect(
            catalogRequest("catalogItems")
        ).rejects.toThrow("Invalid category.");
    });

    it("displays backend error fields", async () => {
        respond({
            statusCode: 400,
            body: {
                error: "Invalid item."
            }
        });

        await expect(
            catalogRequest("catalogItems")
        ).rejects.toThrow("Invalid item.");
    });

    it("handles HTTP server errors", async () => {
        respond({
            message: "Server unavailable."
        }, 500);

        await expect(
            catalogRequest("catalogItems")
        ).rejects.toThrow("Server unavailable.");
    });

    it("rejects unsuccessful wrapped responses", async () => {
        respond({
            statusCode: 500,
            body: "{}"
        });

        await expect(
            catalogRequest("catalogItems")
        ).rejects.toThrow("Catalog request failed.");
    });

    it("rejects HTTP failure despite wrapped success", async () => {
        respond({
            statusCode: 200,
            body: "{}"
        }, 500);

        await expect(
            catalogRequest("catalogItems")
        ).rejects.toThrow("Catalog request failed.");
    });

    it("handles missing backend error messages", async () => {
        respond({
            statusCode: 400,
            body: {
                message: ""
            }
        });

        await expect(
            catalogRequest("catalogItems")
        ).rejects.toThrow("Catalog request failed.");
    });

    it("propagates network failures", async () => {
        request.mockRejectedValue(
            new Error("Network Error")
        );

        await expect(
            catalogRequest("catalogItems")
        ).rejects.toThrow("Network Error");
    });
});