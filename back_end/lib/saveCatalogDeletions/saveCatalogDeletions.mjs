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

// Checks whether an item is referenced by existing records.
async function checkItemReferences(connection, IID) {

    const [donations] = await connection.execute(
        "SELECT COUNT(*) AS total FROM donated_items WHERE IID = ?",
        [IID]
    );

    const [wishlist] = await connection.execute(
        "SELECT COUNT(*) AS total FROM wishlist WHERE IID = ?",
        [IID]
    );

    if (Number(donations[0].total) > 0 ||
        Number(wishlist[0].total) > 0) {

        throw requestError(
            409,
            `Item ${IID} is referenced by donations or wishlists.`
        );
    }
}

// Removes categories and items from the catalog.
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

        const { deletions } = body || {};

        if (!Array.isArray(deletions)) {
            return respond(400, {
                message: "Invalid deletions list."
            });
        }

        const categoryIDs = new Set();
        const itemIDs = new Set();

        // Separates category and item deletions.
        for (const deletion of deletions) {

            if (!deletion ||
                !Number.isSafeInteger(deletion.ID) ||
                deletion.ID <= 0 ||
                deletion.ID > 9999999999) {

                throw requestError(400, "Invalid deletion ID.");
            }

            if (deletion.level === "category") {
                categoryIDs.add(deletion.ID);
            } else if (deletion.level === "item") {
                itemIDs.add(deletion.ID);
            } else {
                throw requestError(400, "Invalid deletion level.");
            }
        }

        // Handles requests without deletions.
        if (deletions.length === 0) {
            return respond(200, {
                message: "No deletions to save.",
                categoriesDeleted: 0,
                itemsDeleted: 0
            });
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

        let categoriesDeleted = 0;
        let itemsDeleted = 0;

        // Retrieves all items belonging to deleted categories.
        for (const CID of categoryIDs) {

            const [categories] = await connection.execute(
                "SELECT CID FROM categories WHERE CID = ?",
                [CID]
            );

            if (categories.length !== 1) {
                throw requestError(
                    409,
                    `Category ${CID} is missing or duplicated.`
                );
            }

            const [items] = await connection.execute(
                "SELECT IID FROM category_items WHERE CID = ?",
                [CID]
            );

            for (const item of items) {

                const IID = Number(item.IID);

                if (!Number.isSafeInteger(IID) || IID <= 0) {
                    throw requestError(
                        409,
                        "Category contains a protected or invalid item."
                    );
                }

                itemIDs.add(IID);
            }
        }

        // Validates every item before deleting anything.
        for (const IID of itemIDs) {

            const [items] = await connection.execute(
                "SELECT IID FROM category_items WHERE IID = ?",
                [IID]
            );

            if (items.length !== 1) {
                throw requestError(
                    409,
                    `Item ${IID} is missing or duplicated.`
                );
            }

            await checkItemReferences(connection, IID);
        }

        // Deletes items before deleting their categories.
        for (const IID of itemIDs) {

            const [result] = await connection.execute(
                "DELETE FROM category_items WHERE IID = ?",
                [IID]
            );

            if (result.affectedRows !== 1) {
                throw requestError(409, "Item deletion failed.");
            }

            itemsDeleted++;
        }

        // Deletes the selected categories.
        for (const CID of categoryIDs) {

            const [result] = await connection.execute(
                "DELETE FROM categories WHERE CID = ?",
                [CID]
            );

            if (result.affectedRows !== 1) {
                throw requestError(409, "Category deletion failed.");
            }

            categoriesDeleted++;
        }

        // Saves all deletions together.
        await connection.commit();
        transactionStarted = false;

        return respond(200, {
            message: "Catalog deletions saved successfully.",
            categoriesDeleted,
            itemsDeleted
        });

    } catch (error) {

        // Reverses deletions if an operation fails.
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

        console.error("Catalog deletions failed.", error.code);

        return respond(500, {
            message: "Unable to save catalog deletions."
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