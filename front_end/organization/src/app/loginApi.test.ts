import {
    describe,
    it,
    expect,
    vi,
    beforeEach
} from "vitest";

import { awsInstance } from "./AWS";
import { loginOrganization } from "./loginApi";

// Prevent authentication requests from reaching AWS.
vi.mock("./AWS", () => ({
    awsInstance: {
        post: vi.fn()
    }
}));

const request = vi.mocked(awsInstance.post);

const ID = 1;
const PASSWORD = "test-password";
const TOKEN = "test-authentication-token";

describe("Organization login API", () => {

    beforeEach(() => {
        vi.resetAllMocks();
    });

    function respond(data: unknown, status = 200) {
        request.mockResolvedValue({
            data,
            status
        });
    }

    it("calls the correct login endpoint", async () => {
        respond({ token: TOKEN });

        await loginOrganization(ID, PASSWORD);

        expect(request).toHaveBeenCalledWith(
            "loginOrganization",
            {
                orgID: ID,
                password: PASSWORD
            },
            expect.any(Object)
        );
    });

    it("returns a valid authentication token", async () => {
        respond({ token: TOKEN });

        expect(
            await loginOrganization(ID, PASSWORD)
        ).toBe(TOKEN);
    });

    it("accepts a wrapped JSON response", async () => {
        respond({
            statusCode: 200,
            body: JSON.stringify({
                message: "Login successful.",
                token: TOKEN
            })
        });

        expect(
            await loginOrganization(ID, PASSWORD)
        ).toBe(TOKEN);
    });

    it("accepts a wrapped object response", async () => {
        respond({
            statusCode: 200,
            body: { token: TOKEN }
        });

        expect(
            await loginOrganization(ID, PASSWORD)
        ).toBe(TOKEN);
    });

    // Invalid IDs must never reach the backend.
    it.each([
        0,
        -1,
        1.5,
        NaN,
        Infinity,
        Number.MAX_SAFE_INTEGER + 1
    ])("rejects invalid Organization ID: %s", async id => {
        await expect(
            loginOrganization(id, PASSWORD)
        ).rejects.toThrow(
            "Please enter a valid Organization ID."
        );

        expect(request).not.toHaveBeenCalled();
    });

    it("rejects an empty password", async () => {
        await expect(
            loginOrganization(ID, "")
        ).rejects.toThrow(
            "Please enter your password."
        );

        expect(request).not.toHaveBeenCalled();
    });

    it.each([
        null,
        undefined,
        "",
        "   ",
        123,
        {}
    ])("rejects an invalid token: %s", async token => {
        respond({ token });

        await expect(
            loginOrganization(ID, PASSWORD)
        ).rejects.toThrow(
            "The server returned an invalid authentication token."
        );
    });

    it.each(
        [null, undefined, [], "invalid", 123]
            .map(value => [value])
    )("rejects malformed response: %s", async data => {
        respond(data);

        await expect(
            loginOrganization(ID, PASSWORD)
        ).rejects.toThrow(
            "invalid authentication token"
        );
    });

    it("rejects malformed wrapped JSON", async () => {
        respond({
            statusCode: 200,
            body: "invalid JSON"
        });

        await expect(
            loginOrganization(ID, PASSWORD)
        ).rejects.toThrow(
            "invalid login response"
        );
    });

    it("handles incorrect login credentials", async () => {
        respond({
            statusCode: 401,
            body: JSON.stringify({
                message: "Invalid Organization ID or password."
            })
        });

        await expect(
            loginOrganization(ID, PASSWORD)
        ).rejects.toThrow(
            "Invalid Organization ID or password."
        );
    });

    it("handles HTTP authentication failures", async () => {
        respond({
            message: "Invalid credentials."
        }, 401);

        await expect(
            loginOrganization(ID, PASSWORD)
        ).rejects.toThrow("Invalid credentials.");
    });

    it("handles backend error fields", async () => {
        respond({
            statusCode: 400,
            body: {
                error: "Invalid request."
            }
        });

        await expect(
            loginOrganization(ID, PASSWORD)
        ).rejects.toThrow("Invalid request.");
    });

    it("handles internal server errors", async () => {
        respond({
            statusCode: 500,
            body: {
                message: "Internal server error."
            }
        });

        await expect(
            loginOrganization(ID, PASSWORD)
        ).rejects.toThrow("Internal server error.");
    });

    it("rejects HTTP failure despite wrapped success", async () => {
        respond({
            statusCode: 200,
            body: { token: TOKEN }
        }, 500);

        await expect(
            loginOrganization(ID, PASSWORD)
        ).rejects.toThrow("Login failed.");
    });

    it("rejects wrapped failure despite HTTP success", async () => {
        respond({
            statusCode: 401,
            body: { token: TOKEN }
        });

        await expect(
            loginOrganization(ID, PASSWORD)
        ).rejects.toThrow("Login failed.");
    });

    it("handles missing backend error messages", async () => {
        respond({
            statusCode: 400,
            body: {}
        });

        await expect(
            loginOrganization(ID, PASSWORD)
        ).rejects.toThrow("Login failed.");
    });

    it("propagates network errors", async () => {
        request.mockRejectedValue(
            new Error("Network Error")
        );

        await expect(
            loginOrganization(ID, PASSWORD)
        ).rejects.toThrow("Network Error");
    });
});