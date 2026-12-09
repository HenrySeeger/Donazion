import Papa from "papaparse";

// Represents a row in an uploaded CSV or JSON file.
export interface UploadRow {
    category: string;
    name: string;
    low_value: number;
    high_value: number;
}

// Validates uploaded catalog data against backend requirements.
export function validateUploadRows(
    data: unknown
): asserts data is UploadRow[] {

    if (!Array.isArray(data) || data.length === 0) {
        throw new Error(
            "The file must contain at least one item."
        );
    }

    const seenItems = new Set<string>();

    for (const item of data) {

        // Validates the required fields.
        if (
            !item ||
            typeof item.category !== "string" ||
            typeof item.name !== "string" ||
            typeof item.low_value !== "number" ||
            typeof item.high_value !== "number"
        ) {
            throw new Error(
                "The given file must follow the required format."
            );
        }

        const categoryName = item.category.trim();
        const itemName = item.name.trim();

        // Validates category and item names.
        if (
            !categoryName ||
            !itemName ||
            categoryName.length > 100 ||
            itemName.length > 100
        ) {
            throw new Error(
                "Category and item names must contain 1-100 characters."
            );
        }

        // Validates whole-number monetary values.
        if (
            !Number.isSafeInteger(item.low_value) ||
            !Number.isSafeInteger(item.high_value) ||
            item.low_value < 0 ||
            item.high_value < item.low_value ||
            item.high_value > 9999999999
        ) {
            throw new Error(
                `Invalid value range for '${itemName}'. ` +
                "Values must be whole numbers between 0 and " +
                "9,999,999,999, with low value not exceeding high value."
            );
        }

        // Rejects duplicate items within the same category.
        const itemKey = JSON.stringify([
            categoryName.toLowerCase(),
            itemName.toLowerCase()
        ]);

        if (seenItems.has(itemKey)) {
            throw new Error(
                `Duplicate item '${itemName}' in '${categoryName}'.`
            );
        }

        seenItems.add(itemKey);
    }
}

// Parses and validates CSV file contents.
export function parseCsvUpload(
    text: string
): UploadRow[] {

    const results = Papa.parse<UploadRow>(text, {
        header: true,
        skipEmptyLines: true,

        // Only monetary fields should become numbers.
        // Category and item names must remain strings.
        dynamicTyping: {
            low_value: true,
            high_value: true
        }
    });

    if (results.errors.length > 0) {
        throw new Error(
            `Invalid CSV format: ${results.errors[0].message}`
        );
    }

    validateUploadRows(results.data);

    return results.data;
}

// Parses and validates JSON file contents.
export function parseJsonUpload(
    text: string
): UploadRow[] {

    let data: unknown;

    try {
        data = JSON.parse(text);
    } catch {
        throw new Error("Invalid JSON format.");
    }

    validateUploadRows(data);

    return data;
}