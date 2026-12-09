import { pool } from "./connection.mjs";

// Retrieves all categories and their associated items.
export const handler = async () => {
    try {
        // Retrieves categories, including empty categories.
        const [categoryRows] = await pool.execute(
            `SELECT CID, category_name
             FROM categories
             ORDER BY CID`
        );

        // Retrieves all catalog items.
        const [itemRows] = await pool.execute(
            `SELECT IID, CID, item_name, low_value, high_value
             FROM category_items
             ORDER BY IID`
        );

        // Formats categories for the organization frontend.
        const categories = categoryRows.map((category) => ({
            CID: Number(category.CID),
            name: category.category_name,
            items: []
        }));

        const categoryMap = new Map(
            categories.map((category) => [
                category.CID,
                category
            ])
        );

        const items = [];

        // Places each item into its associated category.
        for (const item of itemRows) {
            const category = categoryMap.get(Number(item.CID));

            if (!category) {
                continue;
            }

            category.items.push({
                IID: Number(item.IID),
                name: item.item_name,
                low: Number(item.low_value),
                high: Number(item.high_value)
            });

            // Preserves compatibility with other actors.
            items.push({
                iid: Number(item.IID),
                itemName: item.item_name,
                categoryName: category.name
            });
        }

        return {
            statusCode: 200,
            headers: {
                "Access-Control-Allow-Origin": "*",
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                categories,
                items
            })
        };

    } catch (error) {
        console.error("Catalog retrieval failed.", error.code);

        return {
            statusCode: 500,
            headers: {
                "Access-Control-Allow-Origin": "*",
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                message: "Unable to retrieve catalog."
            })
        };
    }
};