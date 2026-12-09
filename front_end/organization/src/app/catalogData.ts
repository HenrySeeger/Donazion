import { catalogRequest } from "./catalogApi";

// Represents an existing catalog item.
export interface CatalogItem {
    IID: number;
    name: string;
    low: number;
    high: number;
}

// Represents a category and its associated items.
export interface CatalogCategory {
    CID: number;
    name: string;
    items: CatalogItem[];
}

// Checks whether a value is an object.
function isRecord(
    value: unknown
): value is Record<string, unknown> {
    return (
        value !== null &&
        typeof value === "object" &&
        !Array.isArray(value)
    );
}

// Validates permanent database IDs.
function isValidID(value: unknown): boolean {
    return (
        typeof value === "number" &&
        Number.isSafeInteger(value) &&
        value > 0
    );
}

// Validates category and item names.
function isValidName(value: unknown): boolean {
    return (
        typeof value === "string" &&
        value.trim() !== "" &&
        Array.from(value.trim()).length <= 100
    );
}

// Validates stored monetary values.
function isValidValue(value: unknown): boolean {
    return (
        typeof value === "number" &&
        Number.isSafeInteger(value) &&
        value >= 0 &&
        value <= 9999999999
    );
}

// Validates the catalog returned by the backend.
export function parseCatalogResponse(
    payload: unknown
): CatalogCategory[] {

    const invalidCatalog = () =>
        new Error(
            "The server returned invalid catalog information."
        );

    if (
        !isRecord(payload) ||
        !Array.isArray(payload.categories)
    ) {
        throw invalidCatalog();
    }

    const categoryIDs = new Set<number>();
    const itemIDs = new Set<number>();

    for (const category of payload.categories) {

        if (
            !isRecord(category) ||
            !isValidID(category.CID) ||
            !isValidName(category.name) ||
            !Array.isArray(category.items)
        ) {
            throw invalidCatalog();
        }

        const CID = Number(category.CID);

        // Prevents duplicate permanent category IDs.
        if (categoryIDs.has(CID)) {
            throw invalidCatalog();
        }

        categoryIDs.add(CID);

        for (const item of category.items) {

            if (
                !isRecord(item) ||
                !isValidID(item.IID) ||
                !isValidName(item.name) ||
                !isValidValue(item.low) ||
                !isValidValue(item.high) ||
                Number(item.low) > Number(item.high)
            ) {
                throw invalidCatalog();
            }

            const IID = Number(item.IID);

            // Item IDs must be unique across the catalog.
            if (itemIDs.has(IID)) {
                throw invalidCatalog();
            }

            itemIDs.add(IID);
        }
    }

    return payload.categories as CatalogCategory[];
}

// Retrieves and validates the existing catalog.
export async function getCatalog():
    Promise<CatalogCategory[]> {

    const response = await catalogRequest<unknown>(
        "catalogItems"
    );

    return parseCatalogResponse(response);
}