import type { CatalogCategory } from "../catalogData";

// Displays an individual category and its items.
function SingleCategoryTable(props: {
    categoryJSON: CatalogCategory
}) {

    const category = props.categoryJSON;

    return (
        <div>

            <h2>{category.name}</h2>

            <table>
                <thead>
                    <tr>
                        <th>Item Name</th>
                        <th>Low Value</th>
                        <th>High Value</th>
                    </tr>
                </thead>

                <tbody>

                    {category.items.map(item => (
                        <tr key={item.IID}>
                            <td>{item.name}</td>
                            <td>{item.low}</td>
                            <td>{item.high}</td>
                        </tr>
                    ))}

                    {category.items.length === 0 && (
                        <tr>
                            <td colSpan={3}>
                                No items in this category.
                            </td>
                        </tr>
                    )}

                </tbody>
            </table>

            <br/>
            <br/>

        </div>
    );
}

// Displays all existing catalog categories.
export default function CategoriesTable(props: {
    categoriesJSON: CatalogCategory[]
}) {

    return (
        <div>
            {props.categoriesJSON.map(category => (
                <SingleCategoryTable
                    key={category.CID}
                    categoryJSON={category}
                />
            ))}
        </div>
    );
}