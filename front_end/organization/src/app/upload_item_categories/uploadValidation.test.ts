import { describe, it, expect } from "vitest";

import {
    validateUploadRows,
    parseCsvUpload,
    parseJsonUpload
} from "./uploadValidation";

const validRow = {
    category: "Clothing",
    name: "Jacket",
    low_value: 8,
    high_value: 26
};

const CSV_HEADER =
    "category,name,low_value,high_value";

describe("Organization upload validation", () => {

    // VALID UPLOAD DATA

    it("accepts a valid upload row", () => {
        expect(() =>
            validateUploadRows([validRow])
        ).not.toThrow();
    });

    it("accepts multiple valid rows", () => {
        expect(() =>
            validateUploadRows([
                validRow,
                {
                    ...validRow,
                    name: "Shirt"
                }
            ])
        ).not.toThrow();
    });

    it("accepts identical item names in different categories", () => {
        expect(() =>
            validateUploadRows([
                validRow,
                {
                    ...validRow,
                    category: "Other Clothing"
                }
            ])
        ).not.toThrow();
    });

    it("accepts zero monetary values", () => {
        expect(() =>
            validateUploadRows([{
                ...validRow,
                low_value: 0,
                high_value: 0
            }])
        ).not.toThrow();
    });

    it("accepts equal low and high values", () => {
        expect(() =>
            validateUploadRows([{
                ...validRow,
                low_value: 25,
                high_value: 25
            }])
        ).not.toThrow();
    });

    it("accepts the maximum monetary value", () => {
        expect(() =>
            validateUploadRows([{
                ...validRow,
                high_value: 9999999999
            }])
        ).not.toThrow();
    });

    // INVALID FILE STRUCTURES

    it.each(
        [null, undefined, [], {}, "invalid", 123]
            .map(value => [value])
    )("rejects invalid upload data: %s", data => {
        expect(() =>
            validateUploadRows(data)
        ).toThrow(
            "The file must contain at least one item."
        );
    });

    it.each(
        [null, undefined, [], {}, "invalid", 123]
            .map(value => [value])
    )("rejects invalid upload row: %s", row => {
        expect(() =>
            validateUploadRows([row])
        ).toThrow("required format");
    });

    it.each(Object.keys(validRow))(
        "rejects missing field: %s",
        field => {
            const row: Record<string, unknown> = {
                ...validRow
            };

            delete row[field];

            expect(() =>
                validateUploadRows([row])
            ).toThrow("required format");
        }
    );

    // CATEGORY AND ITEM NAMES

    it.each([
        "",
        "   ",
        "A".repeat(101)
    ])("rejects invalid category name: %s", category => {
        expect(() =>
            validateUploadRows([{
                ...validRow,
                category
            }])
        ).toThrow("1-100 characters");
    });

    it.each([
        "",
        "   ",
        "A".repeat(101)
    ])("rejects invalid item name: %s", name => {
        expect(() =>
            validateUploadRows([{
                ...validRow,
                name
            }])
        ).toThrow("1-100 characters");
    });

    it("accepts names containing 100 characters", () => {
        expect(() =>
            validateUploadRows([{
                ...validRow,
                category: "A".repeat(100),
                name: "B".repeat(100)
            }])
        ).not.toThrow();
    });

    it("accepts numeric-looking names as strings", () => {
        expect(() =>
            validateUploadRows([{
                ...validRow,
                category: "123",
                name: "2000"
            }])
        ).not.toThrow();
    });

    // DUPLICATE ITEMS

    it("rejects identical duplicate rows", () => {
        expect(() =>
            validateUploadRows([
                validRow,
                validRow
            ])
        ).toThrow("Duplicate item");
    });

    it("rejects case-insensitive duplicate items", () => {
        expect(() =>
            validateUploadRows([
                validRow,
                {
                    ...validRow,
                    category: "CLOTHING",
                    name: "JACKET"
                }
            ])
        ).toThrow("Duplicate item");
    });

    it("rejects duplicates with surrounding whitespace", () => {
        expect(() =>
            validateUploadRows([
                validRow,
                {
                    ...validRow,
                    category: " Clothing ",
                    name: " Jacket "
                }
            ])
        ).toThrow("Duplicate item");
    });

    it("rejects duplicate items with different values", () => {
        expect(() =>
            validateUploadRows([
                validRow,
                {
                    ...validRow,
                    high_value: 50
                }
            ])
        ).toThrow("Duplicate item");
    });

    // MONETARY VALUE VALIDATION

    it.each([
        -1,
        1.5,
        NaN,
        Infinity,
        10000000000
    ])("rejects invalid low value: %s", low_value => {
        expect(() =>
            validateUploadRows([{
                ...validRow,
                low_value
            }])
        ).toThrow("Invalid value range");
    });

    it.each([
        -1,
        26.5,
        NaN,
        Infinity,
        10000000000
    ])("rejects invalid high value: %s", high_value => {
        expect(() =>
            validateUploadRows([{
                ...validRow,
                high_value
            }])
        ).toThrow("Invalid value range");
    });

    it("rejects reversed monetary ranges", () => {
        expect(() =>
            validateUploadRows([{
                ...validRow,
                low_value: 100,
                high_value: 50
            }])
        ).toThrow("Invalid value range");
    });

    it("rejects numeric strings in JSON-style data", () => {
        expect(() =>
            validateUploadRows([{
                ...validRow,
                low_value: "8"
            }])
        ).toThrow("required format");
    });

    // CSV PARSING

    it("parses a valid CSV file", () => {
        const csv =
            CSV_HEADER + "\nClothing,Jacket,8,26";

        expect(parseCsvUpload(csv))
            .toEqual([validRow]);
    });

    it("parses multiple CSV rows", () => {
        const csv = CSV_HEADER +
            "\nClothing,Jacket,8,26" +
            "\nClothing,Shirt,3,12";

        expect(parseCsvUpload(csv))
            .toHaveLength(2);
    });

    it("preserves numeric category and item names", () => {
        const csv =
            CSV_HEADER + "\n123,2000,8,26";

        expect(parseCsvUpload(csv)).toEqual([{
            category: "123",
            name: "2000",
            low_value: 8,
            high_value: 26
        }]);
    });

    it("preserves leading zeros in item names", () => {
        const csv =
            CSV_HEADER + "\nClothing,00123,8,26";

        expect(parseCsvUpload(csv)[0].name)
            .toBe("00123");
    });

    it("preserves boolean-looking item names", () => {
        const csv =
            CSV_HEADER + "\nClothing,true,8,26";

        expect(parseCsvUpload(csv)[0].name)
            .toBe("true");
    });

    it("supports quoted names containing commas", () => {
        const csv =
            CSV_HEADER + '\nClothing,"Jacket, Large",8,26';

        expect(parseCsvUpload(csv)[0].name)
            .toBe("Jacket, Large");
    });

    it("ignores empty CSV lines", () => {
        const csv =
            CSV_HEADER + "\n\nClothing,Jacket,8,26\n\n";

        expect(parseCsvUpload(csv))
            .toEqual([validRow]);
    });

    it("rejects an empty CSV file", () => {
        expect(() =>
            parseCsvUpload("")
        ).toThrow();
    });

    it("rejects a header-only CSV file", () => {
        expect(() =>
            parseCsvUpload(CSV_HEADER)
        ).toThrow();
    });

    it("rejects missing CSV columns", () => {
        expect(() =>
            parseCsvUpload(
                "category,name,low_value\nClothing,Jacket,8"
            )
        ).toThrow();
    });

    it("rejects additional unexpected row values", () => {
        expect(() =>
            parseCsvUpload(
                CSV_HEADER +
                "\nClothing,Jacket,8,26,unexpected"
            )
        ).toThrow("Invalid CSV format");
    });

    it("rejects missing monetary values", () => {
        expect(() =>
            parseCsvUpload(
                CSV_HEADER + "\nClothing,Jacket,,26"
            )
        ).toThrow();
    });

    it("rejects nonnumeric monetary values", () => {
        expect(() =>
            parseCsvUpload(
                CSV_HEADER + "\nClothing,Jacket,abc,26"
            )
        ).toThrow();
    });

    it("rejects malformed CSV quotation marks", () => {
        expect(() =>
            parseCsvUpload(
                CSV_HEADER + '\nClothing,"Jacket,8,26'
            )
        ).toThrow();
    });

    it("rejects duplicate CSV items", () => {
        expect(() =>
            parseCsvUpload(
                CSV_HEADER +
                "\nClothing,Jacket,8,26" +
                "\nClothing,Jacket,10,30"
            )
        ).toThrow("Duplicate item");
    });

    // JSON PARSING

    it("parses a valid JSON upload", () => {
        expect(
            parseJsonUpload(JSON.stringify([validRow]))
        ).toEqual([validRow]);
    });

    it("parses multiple JSON rows", () => {
        const rows = [
            validRow,
            {
                ...validRow,
                name: "Shirt"
            }
        ];

        expect(
            parseJsonUpload(JSON.stringify(rows))
        ).toEqual(rows);
    });

    it("rejects malformed JSON syntax", () => {
        expect(() =>
            parseJsonUpload("{invalid JSON")
        ).toThrow("Invalid JSON format.");
    });

    it("rejects an empty JSON array", () => {
        expect(() =>
            parseJsonUpload("[]")
        ).toThrow("at least one item");
    });

    it("rejects a JSON object instead of an array", () => {
        expect(() =>
            parseJsonUpload(JSON.stringify(validRow))
        ).toThrow("at least one item");
    });

    it("rejects null JSON data", () => {
        expect(() =>
            parseJsonUpload("null")
        ).toThrow("at least one item");
    });

    it("rejects duplicate JSON rows", () => {
        expect(() =>
            parseJsonUpload(
                JSON.stringify([validRow, validRow])
            )
        ).toThrow("Duplicate item");
    });

    it("rejects JSON rows with invalid value ranges", () => {
        expect(() =>
            parseJsonUpload(JSON.stringify([{
                ...validRow,
                low_value: 100,
                high_value: 50
            }]))
        ).toThrow("Invalid value range");
    });
});