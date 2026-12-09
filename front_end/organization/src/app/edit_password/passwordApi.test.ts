import {
    describe,
    it,
    expect,
    vi,
    beforeEach,
    afterEach
} from "vitest";

import { awsInstance } from "../AWS";

import {
    validatePasswords,
    changeOrganizationPassword
} from "./passwordApi";

// Prevent requests from reaching AWS.
vi.mock("../AWS", () => ({
    awsInstance: {
        post: vi.fn()
    }
}));

const request = vi.mocked(awsInstance.post);

const TOKEN_KEY = "organizationToken";
const TOKEN = "test-organization-token";

const OLD_PASSWORD = "old-password-123";
const NEW_PASSWORD = "new-password-456";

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
    })
};

describe("Organization password change API", () => {

    beforeEach(() => {
        vi.resetAllMocks();

        storage.clear();
        storage.set(TOKEN_KEY, TOKEN);

        vi.stubGlobal("sessionStorage", sessionMock);
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    function respond(data: unknown, status = 200) {
        request.mockResolvedValue({
            data,
            status
        });
    }

    function changePassword() {
        return changeOrganizationPassword(
            OLD_PASSWORD,
            NEW_PASSWORD,
            NEW_PASSWORD
        );
    }

    // PASSWORD VALIDATION

    it("accepts valid passwords", () => {
        expect(() =>
            validatePasswords(
                OLD_PASSWORD,
                NEW_PASSWORD,
                NEW_PASSWORD
            )
        ).not.toThrow();
    });

    it.each([
        ["", NEW_PASSWORD, NEW_PASSWORD],
        [OLD_PASSWORD, "", NEW_PASSWORD],
        [OLD_PASSWORD, NEW_PASSWORD, ""]
    ])(
        "rejects missing password fields",
        (oldPassword, newPassword1, newPassword2) => {
            expect(() =>
                validatePasswords(
                    oldPassword,
                    newPassword1,
                    newPassword2
                )
            ).toThrow("All password fields are required.");
        }
    );

    it("rejects mismatched new passwords", () => {
        expect(() =>
            validatePasswords(
                OLD_PASSWORD,
                NEW_PASSWORD,
                "different-password"
            )
        ).toThrow("New passwords do not match.");
    });

    it("rejects short passwords", () => {
        expect(() =>
            validatePasswords(
                OLD_PASSWORD,
                "short",
                "short"
            )
        ).toThrow(
            "New password must contain at least 12 characters."
        );
    });

    it("accepts a twelve-character password", () => {
        expect(() =>
            validatePasswords(
                OLD_PASSWORD,
                "123456789012",
                "123456789012"
            )
        ).not.toThrow();
    });

    it("rejects reuse of the current password", () => {
        expect(() =>
            validatePasswords(
                OLD_PASSWORD,
                OLD_PASSWORD,
                OLD_PASSWORD
            )
        ).toThrow(
            "New password must be different from the current password."
        );
    });

    it("does not contact AWS with invalid passwords", async () => {
        await expect(
            changeOrganizationPassword(
                OLD_PASSWORD,
                "short",
                "short"
            )
        ).rejects.toThrow();

        expect(request).not.toHaveBeenCalled();
    });

    // AUTHENTICATION

    it("rejects missing authentication", async () => {
        storage.delete(TOKEN_KEY);

        await expect(changePassword())
            .rejects.toThrow("Please log in again.");

        expect(request).not.toHaveBeenCalled();
    });

    it("rejects whitespace authentication", async () => {
        storage.set(TOKEN_KEY, "   ");

        await expect(changePassword())
            .rejects.toThrow("Please log in again.");

        expect(request).not.toHaveBeenCalled();
    });

    it("sends the correct endpoint and password fields", async () => {
        respond({
            message: "Password changed successfully."
        });

        await changePassword();

        expect(request).toHaveBeenCalledWith(
            "changePassword",
            {
                oldPassword: OLD_PASSWORD,
                newPassword1: NEW_PASSWORD,
                newPassword2: NEW_PASSWORD
            },
            expect.any(Object)
        );
    });

    it("includes the authentication token", async () => {
        respond({
            message: "Password changed successfully."
        });

        await changePassword();

        expect(request).toHaveBeenCalledWith(
            "changePassword",
            expect.any(Object),
            expect.objectContaining({
                headers: {
                    Authorization: `Bearer ${TOKEN}`
                }
            })
        );
    });

    // SUCCESSFUL PASSWORD CHANGES

    it("accepts a successful direct response", async () => {
        respond({
            message: "Password changed successfully."
        });

        await expect(changePassword())
            .resolves.toBeUndefined();

        expect(storage.has(TOKEN_KEY)).toBe(false);
    });

    it("accepts a successful wrapped JSON response", async () => {
        respond({
            statusCode: 200,
            body: JSON.stringify({
                message: "Password changed successfully."
            })
        });

        await expect(changePassword())
            .resolves.toBeUndefined();

        expect(storage.has(TOKEN_KEY)).toBe(false);
    });

    it("accepts a successful wrapped object response", async () => {
        respond({
            statusCode: 200,
            body: {
                message: "Password changed successfully."
            }
        });

        await expect(changePassword())
            .resolves.toBeUndefined();

        expect(storage.has(TOKEN_KEY)).toBe(false);
    });

    it("preserves a newer login token", async () => {
        request.mockImplementation(async () => {
            storage.set(TOKEN_KEY, "new-token");

            return {
                status: 200,
                data: {
                    message: "Password changed successfully."
                }
            };
        });

        await changePassword();

        expect(storage.get(TOKEN_KEY))
            .toBe("new-token");
    });

    // AUTHENTICATION FAILURES

    it("preserves the session for an incorrect current password", async () => {
        respond({
            statusCode: 401,
            body: {
                message: "Invalid organization or current password."
            }
        });

        await expect(changePassword())
            .rejects.toThrow(
                "Invalid organization or current password."
            );

        expect(storage.get(TOKEN_KEY)).toBe(TOKEN);
    });

    it.each([
        "Authentication required.",
        "Invalid or expired token.",
        "Authentication token is no longer valid."
    ])("clears invalid sessions: %s", async message => {
        respond({
            statusCode: 401,
            body: { message }
        });

        await expect(changePassword())
            .rejects.toThrow("Your session has expired.");

        expect(storage.has(TOKEN_KEY)).toBe(false);
    });

    it("handles direct HTTP authentication failures", async () => {
        respond({
            message: "Invalid or expired token."
        }, 401);

        await expect(changePassword())
            .rejects.toThrow("Your session has expired.");

        expect(storage.has(TOKEN_KEY)).toBe(false);
    });

    it("does not clear a newer session on an expired-token response", async () => {
        request.mockImplementation(async () => {
            storage.set(TOKEN_KEY, "new-token");

            return {
                status: 401,
                data: {
                    message: "Invalid or expired token."
                }
            };
        });

        await expect(changePassword())
            .rejects.toThrow("Your session has expired.");

        expect(storage.get(TOKEN_KEY))
            .toBe("new-token");
    });

    // ERROR HANDLING

    it("handles concurrent password changes", async () => {
        respond({
            statusCode: 409,
            body: {
                message: "Password changed elsewhere. Please try again."
            }
        });

        await expect(changePassword())
            .rejects.toThrow("Password changed elsewhere.");

        expect(storage.get(TOKEN_KEY)).toBe(TOKEN);
    });

    it("handles backend validation errors", async () => {
        respond({
            statusCode: 400,
            body: {
                message: "Invalid password."
            }
        });

        await expect(changePassword())
            .rejects.toThrow("Invalid password.");
    });

    it("handles backend error fields", async () => {
        respond({
            statusCode: 400,
            body: {
                error: "Invalid request."
            }
        });

        await expect(changePassword())
            .rejects.toThrow("Invalid request.");
    });

    it("handles server failures", async () => {
        respond({
            statusCode: 500,
            body: {
                message: "Internal server error."
            }
        });

        await expect(changePassword())
            .rejects.toThrow("Internal server error.");

        expect(storage.get(TOKEN_KEY)).toBe(TOKEN);
    });

    it("rejects malformed JSON", async () => {
        respond({
            statusCode: 200,
            body: "invalid JSON"
        });

        await expect(changePassword())
            .rejects.toThrow(
                "invalid password change response"
            );
    });

    it.each(
        [null, undefined, [], {}, "invalid"]
            .map(value => [value])
    )("rejects malformed success responses: %s", async data => {
        respond(data);

        await expect(changePassword())
            .rejects.toThrow(
                "The password change could not be confirmed."
            );

        expect(storage.get(TOKEN_KEY)).toBe(TOKEN);
    });

    it("rejects HTTP failure despite wrapped success", async () => {
        respond({
            statusCode: 200,
            body: {
                message: "Password changed successfully."
            }
        }, 500);

        await expect(changePassword()).rejects.toThrow();

        expect(storage.get(TOKEN_KEY)).toBe(TOKEN);
    });

    it("handles missing error messages", async () => {
        respond({
            statusCode: 400,
            body: {}
        });

        await expect(changePassword())
            .rejects.toThrow("Password change failed.");
    });

    it("propagates network failures without clearing the session", async () => {
        request.mockRejectedValue(
            new Error("Network Error")
        );

        await expect(changePassword())
            .rejects.toThrow("Network Error");

        expect(storage.get(TOKEN_KEY)).toBe(TOKEN);
    });
});