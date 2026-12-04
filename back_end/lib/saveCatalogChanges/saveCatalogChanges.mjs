import { pool } from "./connection.mjs";
import {
    authenticateOrganization,
    parseBody,
    respond
} from "./auth.mjs";

// Creates an error with a response code.
function requestError(statusCode, message) {
    return Object.assign(new Error(message), { statusCode });
}

// Validates category and item names.
function validateName(value) {

    if (typeof value !== "string" ||
        !value.trim() ||
        value.trim().length > 100) {

        throw requestError(400, "Invalid category or item name.");
    }

    return value.trim();
}

// Validates item value ranges.
function validateValues(low, high) {

    if (!Number.isSafeInteger(low) ||
        !Number.isSafeInteger(high) ||
        low < 0 ||
        high < low ||
        high > 9999999999) {

        throw requestError(400, "Invalid item value range.");
    }
}

// Updates existing catalog categories and items.
export const handler = async (event) => {

    let connection;
    let lockAcquired = false;
    let transactionStarted = false;

    try {

        // Verifies organization authentication.
        const organization = await authenticateOrganization(event);

        if (!organization) {
            return respond(401, {
                message: "Authentication required."
            });
        }

        // Retrieves the request data.
        let body;

        try {
            body = parseBody(event);
        } catch {
            return respond(400, {
                message: "Invalid JSON request."
            });
        }

        const { catalogData, changes } = body || {};

        if (!Array.isArray(catalogData) ||
            !Array.isArray(changes)) {

            return respond(400, {
                message: "Invalid catalog data or changes."
            });
        }

        const categoryIDs = new Set();
        const itemIDs = new Set();

        // Separates category and item changes.
        for (const change of changes) {

            if (!change ||
                !Number.isSafeInteger(change.ID) ||
                change.ID <= 0 ||
                change.ID > 9999999999) {

                throw requestError(400, "Invalid change ID.");
            }

            if (change.level === "category") {
                categoryIDs.add(change.ID);
            } else if (change.level === "item") {
                itemIDs.add(change.ID);
            } else {
                throw requestError(400, "Invalid change level.");
            }
        }

        // Handles requests without changes.
        if (changes.length === 0) {
            return respond(200, {
                message: "No changes to save.",
                categoriesUpdated: 0,
                itemsUpdated: 0
            });
        }

        const categories = new Map();
        const items = new Map();

        // Organizes and validates the catalog data.
        for (const category of catalogData) {

            if (!category ||
                !Number.isSafeInteger(category.CID) ||
                !Array.isArray(category.items) ||
                categories.has(category.CID)) {

                throw requestError(400, "Invalid catalog category.");
            }

            categories.set(category.CID, category);

            for (const item of category.items) {

                if (!item ||
                    !Number.isSafeInteger(item.IID) ||
                    items.has(item.IID)) {

                    throw requestError(400, "Invalid catalog item.");
                }

                items.set(item.IID, {
                    ...item,
                    CID: category.CID
                });
            }
        }

        connection = await pool.getConnection();

        // Prevents simultaneous catalog modifications.
        const [locks] = await connection.execute(
            "SELECT GET_LOCK('donazion_catalog_write', 5) AS acquired"
        );

        lockAcquired = Number(locks[0].acquired) === 1;

        if (!lockAcquired) {
            return respond(503, {
                message: "Catalog is busy. Please try again."
            });
        }

        // Starts a database transaction.
        await connection.beginTransaction();
        transactionStarted = true;

        let categoriesUpdated = 0;
        let itemsUpdated = 0;

        // Updates existing category names.
        for (const CID of categoryIDs) {

            const category = categories.get(CID);

            if (!category) {
                throw requestError(400, "Missing category data.");
            }

            const name = validateName(category.name);

            const [existing] = await connection.execute(
                "SELECT CID FROM categories WHERE CID = ?",
                [CID]
            );

            if (existing.length !== 1) {
                throw requestError(409, "Invalid existing category.");
            }

            // Prevents duplicate category names.
            const [duplicates] = await connection.execute(
                `SELECT CID FROM categories
                 WHERE LOWER(category_name) = LOWER(?)
                 AND CID <> ?`,
                [name, CID]
            );

            if (duplicates.length > 0) {
                throw requestError(409, "Category name already exists.");
            }

            await connection.execute(
                "UPDATE categories SET category_name = ? WHERE CID = ?",
                [name, CID]
            );

            categoriesUpdated++;
        }

        // Updates existing item names and value ranges.
        for (const IID of itemIDs) {

            const item = items.get(IID);

            if (!item) {
                throw requestError(400, "Missing item data.");
            }

            const name = validateName(item.name);

            validateValues(item.low, item.high);

            const [existing] = await connection.execute(
                "SELECT CID FROM category_items WHERE IID = ?",
                [IID]
            );

            if (existing.length !== 1 ||
                Number(existing[0].CID) !== item.CID) {

                throw requestError(409, "Invalid existing item.");
            }

            // Prevents duplicate item names within a category.
            const [duplicates] = await connection.execute(
                `SELECT IID FROM category_items
                 WHERE CID = ?
                 AND LOWER(item_name) = LOWER(?)
                 AND IID <> ?`,
                [item.CID, name, IID]
            );

            if (duplicates.length > 0) {
                throw requestError(409, "Item name already exists.");
            }

            await connection.execute(
                `UPDATE category_items
                 SET item_name = ?, low_value = ?, high_value = ?
                 WHERE IID = ?`,
                [name, item.low, item.high, IID]
            );

            itemsUpdated++;
        }

        // Saves all changes together.
        await connection.commit();
        transactionStarted = false;

        return respond(200, {
            message: "Catalog changes saved successfully.",
            categoriesUpdated,
            itemsUpdated
        });

    } catch (error) {

        // Reverses changes if an operation fails.
        if (connection && transactionStarted) {
            try {
                await connection.rollback();
            } catch {
                connection.destroy();
                connection = undefined;
            }
        }

        if (error.statusCode) {
            return respond(error.statusCode, {
                message: error.message
            });
        }

        console.error("Catalog changes failed.", error.code);

        return respond(500, {
            message: "Unable to save catalog changes."
        });

    } finally {

        // Releases the database lock and connection.
        if (connection) {
            try {

                if (lockAcquired) {
                    await connection.execute(
                        "SELECT RELEASE_LOCK('donazion_catalog_write')"
                    );
                }

                connection.release();

            } catch {
                connection.destroy();
            }
        }
    }
};