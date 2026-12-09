import {
    donationCenterRequest,
    isRecord
} from "./donationCenterApi";

// Represents the registration request.
export interface RegistrationData {
    name: string;
    streetAddress: string;
    latitude: number;
    longitude: number;
    username: string;
    password: string;
}

// Represents a successful registration.
export interface RegistrationResult {
    name: string;
    message: string;
}

// Validates and normalizes registration fields.
export function validateRegistration(
    registration: RegistrationData
): RegistrationData {

    const normalized = {
        ...registration,
        name: registration.name.trim(),
        streetAddress: registration.streetAddress.trim(),
        username: registration.username.trim()
    };

    // Requires all registration fields.
    if (
        !normalized.name ||
        !normalized.streetAddress ||
        !normalized.username ||
        !normalized.password.trim()
    ) {
        throw new Error(
            "Fill in all registration fields."
        );
    }

    // Matches backend name and address restrictions.
    if (Array.from(normalized.name).length > 100) {
        throw new Error(
            "Donation center name must not exceed 100 characters."
        );
    }

    if (Array.from(normalized.streetAddress).length > 100) {
        throw new Error(
            "Street address must not exceed 100 characters."
        );
    }

    if (Array.from(normalized.username).length > 100) {
        throw new Error(
            "Username must not exceed 100 characters."
        );
    }

    // Matches the backend bcrypt password limit.
    const passwordBytes = new TextEncoder()
        .encode(normalized.password).length;

    if (passwordBytes > 72) {
        throw new Error(
            "Password must be 72 bytes or fewer."
        );
    }

    // Validates latitude.
    if (
        !Number.isFinite(normalized.latitude) ||
        normalized.latitude < -90 ||
        normalized.latitude > 90
    ) {
        throw new Error(
            "Latitude must be between -90 and 90."
        );
    }

    // Validates longitude.
    if (
        !Number.isFinite(normalized.longitude) ||
        normalized.longitude < -180 ||
        normalized.longitude > 180
    ) {
        throw new Error(
            "Longitude must be between -180 and 180."
        );
    }

    return normalized;
}

// Submits a validated registration request.
export async function registerDonationCenter(
    registration: RegistrationData
): Promise<RegistrationResult> {

    const body = validateRegistration(registration);

    const result = await donationCenterRequest(
        "registerDonationCenter",
        { body }
    );

    // Verifies that registration actually succeeded.
    if (
        !isRecord(result) ||
        typeof result.name !== "string" ||
        result.name !== body.name ||
        result.message !==
            "Donation center registered successfully"
    ) {
        throw new Error(
            "The API returned an unexpected registration response. " +
            "Verify the registration before trying again."
        );
    }

    return {
        name: result.name,
        message: result.message
    };
}