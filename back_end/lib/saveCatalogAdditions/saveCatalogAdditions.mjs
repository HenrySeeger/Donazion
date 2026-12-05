import { pool } from "./connection.mjs";
import {
    authenticateOrganization,
    parseBody,
    respond
} from "./auth.mjs";

// Creates an error with an appropriate response code.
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

// Adds new categories and items to the catalog.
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

        const { catalogData, additions } = body || {};

        // Validates the request structure.
        if (!Array.isArray(catalogData) ||
            !Array.isArray(additions)) {
            return respond(400, {
                message: "Invalid catalog data or additions."
            });
        }

        const categoryAdditions = new Set();
        const itemAdditions = new Set();

        // Separates category and item additions.
        for (const addition of additions) {
            if (!addition ||
                !Number.isSafeInteger(addition.ID)) {
                throw requestError(400, "Invalid addition ID.");
            }

            if (addition.level === "category") {
                categoryAdditions.add(addition.ID);
            } else if (addition.level === "item") {
                itemAdditions.add(addition.ID);
            } else {
                throw requestError(400, "Invalid addition level.");
            }
        }

        // Handles requests with no additions.
        if (additions.length === 0) {
            return respond(200, {
                message: "No additions to save.",
                categoriesAdded: 0,
                itemsAdded: 0
            });
        }

        // Validates the catalog structure.
        const seenCategories = new Set();
        const seenItems = new Set();

        for (const category of catalogData) {
            if (!category ||
                !Number.isSafeInteger(category.CID) ||
                !Array.isArray(category.items) ||
                seenCategories.has(category.CID)) {
                throw requestError(400, "Invalid catalog category.");
            }

            seenCategories.add(category.CID);

            for (const item of category.items) {
                if (!item ||
                    !Number.isSafeInteger(item.IID) ||
                    seenItems.has(item.IID)) {
                    throw requestError(400, "Invalid catalog item.");
                }

                seenItems.add(item.IID);
            }
        }

        // Makes sure all requested additions exist in the catalog data.
        for (const ID of categoryAdditions) {
            if (!seenCategories.has(ID)) {
                throw requestError(400, "Missing category addition.");
            }
        }

        for (const ID of itemAdditions) {
            if (!seenItems.has(ID)) {
                throw requestError(400, "Missing item addition.");
            }
        }

        connection = await pool.getConnection();

        // Prevents simultaneous catalog ID allocation.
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

        // Retrieves the next available category ID.
        const [categoryRows] = await connection.execute(
            "SELECT COALESCE(MAX(CID), 0) + 1 AS nextID FROM categories"
        );

        let nextCID = Number(categoryRows[0].nextID);

        // Retrieves the next available item ID.
        const [itemRows] = await connection.execute(
            "SELECT COALESCE(MAX(IID), 0) + 1 AS nextID FROM category_items"
        );

        let nextIID = Number(itemRows[0].nextID);

        const categoryIDMap = new Map();
        const itemIDMap = new Map();

        let categoriesAdded = 0;
        let itemsAdded = 0;

        // Adds new categories first.
        for (const category of catalogData) {
            if (!categoryAdditions.has(category.CID)) {
                continue;
            }

            const name = validateName(category.name);

            // Prevents duplicate category names.
            const [existing] = await connection.execute(
                "SELECT CID FROM categories WHERE LOWER(category_name) = LOWER(?)",
                [name]
            );

            if (existing.length > 0) {
                throw requestError(
                    409,
                    `Category "${name}" already exists.`
                );
            }

            if (nextCID > 9999999999) {
                throw requestError(409, "Category ID limit reached.");
            }

            const CID = nextCID++;

            await connection.execute(
                "INSERT INTO categories (CID, category_name) VALUES (?, ?)",
                [CID, name]
            );

            // Maps temporary frontend IDs to database IDs.
            categoryIDMap.set(category.CID, CID);

            categoriesAdded++;
        }

        // Adds new items to their associated categories.
        for (const category of catalogData) {
            const newItems = category.items.filter(
                item => itemAdditions.has(item.IID)
            );

            if (newItems.length === 0) {
                continue;
            }

            const CID = categoryIDMap.has(category.CID)
                ? categoryIDMap.get(category.CID)
                : category.CID;

            // Verifies that the parent category exists.
            const [existingCategory] = await connection.execute(
                "SELECT CID FROM categories WHERE CID = ?",
                [CID]
            );

            if (existingCategory.length !== 1) {
                throw requestError(400, "Invalid parent category.");
            }

            for (const item of newItems) {
                const name = validateName(item.name);

                validateValues(item.low, item.high);

                // Prevents duplicate items within a category.
                const [existingItem] = await connection.execute(
                    `SELECT IID FROM category_items
                     WHERE CID = ? AND LOWER(item_name) = LOWER(?)`,
                    [CID, name]
                );

                if (existingItem.length > 0) {
                    throw requestError(
                        409,
                        `Item "${name}" already exists in this category.`
                    );
                }

                if (nextIID > 9999999999) {
                    throw requestError(409, "Item ID limit reached.");
                }

                const IID = nextIID++;

                await connection.execute(
                    `INSERT INTO category_items
                     (IID, CID, item_name, low_value, high_value)
                     VALUES (?, ?, ?, ?, ?)`,
                    [IID, CID, name, item.low, item.high]
                );

                itemIDMap.set(item.IID, IID);

                itemsAdded++;
            }
        }

        // Saves all additions together.
        await connection.commit();
        transactionStarted = false;

        return respond(200, {
            message: "Catalog additions saved successfully.",
            categoriesAdded,
            itemsAdded,
            categoryIDMap: Object.fromEntries(categoryIDMap),
            itemIDMap: Object.fromEntries(itemIDMap)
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

        console.error("Catalog additions failed.", error.code);

        return respond(500, {
            message: "Unable to save catalog additions."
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