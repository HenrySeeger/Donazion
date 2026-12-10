import React from "react";
import styles from "../page.module.css";

interface jsonFormat {
    name: string;
    inventoryCount: number;
    inventoryValue: number;
}

export default function DonationCenterPagination(
    props: { donationCenters: jsonFormat[] }
) {
    const donationCenters = props.donationCenters;

    // Keep the page length valid even when the list is empty.
    const maxPageLen = Math.max(1, donationCenters.length);

    const [requestedPageLen, setPageLen] = React.useState(
        Math.min(10, maxPageLen)
    );

    const [requestedPageNum, setPageNum] = React.useState(1);

    // Calculate valid pagination values from the current list.
    const pageLen = Math.min(
        maxPageLen,
        Math.max(1, requestedPageLen)
    );

    const totalPages = Math.max(
        1,
        Math.ceil(donationCenters.length / pageLen)
    );

    const pageNum = Math.min(
        totalPages,
        Math.max(1, requestedPageNum)
    );

    // Accept only finite, positive, whole-number page lengths.
    function changePageLen(newPageLen: number): void {
        const validPageLen = Number.isFinite(newPageLen)
            ? Math.min(
                maxPageLen,
                Math.max(1, Math.trunc(newPageLen))
            )
            : 1;

        setPageLen(validPageLen);

        // Keep the current page within the new page count.
        const newTotalPages = Math.max(
            1,
            Math.ceil(donationCenters.length / validPageLen)
        );

        setPageNum(Math.min(pageNum, newTotalPages));
    }

    // Select only the records belonging to the current page.
    const startIndex = pageLen * (pageNum - 1);

    const visibleCenters = donationCenters.slice(
        startIndex,
        startIndex + pageLen
    );

    // Preserve consistent table height on the final page.
    const emptyRows =
        donationCenters.length === 0
            ? 0
            : pageLen - visibleCenters.length;

    if (donationCenters.length === 0) {
        return <p>No donation centers found.</p>;
    }

    return (
        <div>
            <div
                style={{
                    whiteSpace: "pre",
                    textAlign: "center"
                }}
            >
                <label>
                    Per page:{" "}
                    <input
                        type="number"
                        min={1}
                        max={maxPageLen}
                        step={1}
                        value={pageLen}
                        onChange={(event) =>
                            changePageLen(
                                event.target.valueAsNumber
                            )
                        }
                        style={{
                            marginBottom: "15px",
                            width: "50px"
                        }}
                    />
                </label>
            </div>

            <table style={{ fontSize: "20px" }}>
                <thead>
                    <tr>
                        <th style={{ backgroundColor: "#333333" }}>
                            Donation Center Name
                        </th>
                        <th style={{ backgroundColor: "#333333" }}>
                            Total Items
                        </th>
                        <th style={{ backgroundColor: "#333333" }}>
                            Total Value
                        </th>
                    </tr>
                </thead>

                <tbody style={{ whiteSpace: "pre" }}>
                    {visibleCenters.map((dc, index) => (
                        <tr key={startIndex + index}>
                            <td>{dc.name}</td>
                            <td>{dc.inventoryCount}</td>
                            <td>
                                ${dc.inventoryValue.toFixed(2)}
                            </td>
                        </tr>
                    ))}

                    {Array.from(
                        { length: emptyRows },
                        (_, index) => (
                            <tr key={`empty-${index}`}>
                                <td colSpan={3}>{" "}</td>
                            </tr>
                        )
                    )}
                </tbody>
            </table>

            <br />

            <div
                className={styles.flex}
                style={{
                    whiteSpace: "pre",
                    textAlign: "center"
                }}
            >
                <button
                    className={`${styles.button} ${styles.small_button}`}
                    style={{ marginRight: "10px" }}
                    disabled={pageNum === 1}
                    onClick={() => setPageNum(1)}
                    aria-label="First page"
                >
                    {"\u25C0\u25C0"}
                </button>

                <button
                    className={`${styles.button} ${styles.small_button}`}
                    style={{ marginRight: "10px" }}
                    disabled={pageNum === 1}
                    onClick={() => setPageNum(pageNum - 1)}
                    aria-label="Previous page"
                >
                    {"\u25C0"}
                </button>

                Page {pageNum} of {totalPages}

                <button
                    className={`${styles.button} ${styles.small_button}`}
                    style={{ marginLeft: "10px" }}
                    disabled={pageNum === totalPages}
                    onClick={() => setPageNum(pageNum + 1)}
                    aria-label="Next page"
                >
                    {"\u25B6"}
                </button>

                <button
                    className={`${styles.button} ${styles.small_button}`}
                    style={{ marginLeft: "10px" }}
                    disabled={pageNum === totalPages}
                    onClick={() => setPageNum(totalPages)}
                    aria-label="Last page"
                >
                    {"\u25B6\u25B6"}
                </button>
            </div>
        </div>
    );
}
