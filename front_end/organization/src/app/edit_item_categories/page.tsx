'use client'

import React from 'react';
import styles from "../page.module.css";
import CategoriesTable from "./boundary";
import { useRouter } from 'next/navigation';
import { catalogRequest } from '../catalogApi';

export interface jsonFormat {
    name: string;
    CID: number;
    items: {
        IID: number;
        name: string;
        low: number;
        high: number;
    }[];
}

export interface trackingFormat {
    level: "category" | "item";
    ID: number;
}

export default function Home() {

    const router = useRouter();

    const [catalogData, setCatalogData] =
        React.useState<jsonFormat[]>([]);

    const [deletions, setDeletions] =
        React.useState<trackingFormat[]>([]);

    const [additions, setAdditions] =
        React.useState<trackingFormat[]>([]);

    const [changes, setChanges] =
        React.useState<trackingFormat[]>([]);

    const [loading, setLoading] = React.useState(true);
    const [saving, setSaving] = React.useState(false);
    const [error, setError] = React.useState("");
    const [reloadRequired, setReloadRequired] =
        React.useState(false);

    const saveInProgress = React.useRef(false);

    // Loads the current catalog.
    React.useEffect(() => {

        async function loadData() {

            if (!sessionStorage.getItem("organizationToken")) {
                router.replace("/");
                return;
            }

            try {

                const response = await catalogRequest<{
                    categories: jsonFormat[]
                }>("catalogItems");

                if (!Array.isArray(response.categories)) {
                    throw new Error("Invalid catalog response.");
                }

                setCatalogData(response.categories);

            } catch (error) {

                setError(
                    error instanceof Error
                        ? error.message
                        : "Unable to load catalog."
                );

                setReloadRequired(true);

            } finally {
                setLoading(false);
            }
        }

        loadData();

    }, [router]);

    // Checks whether two tracked entries match.
    function sameEntry(
        first: trackingFormat,
        second: trackingFormat
    ): boolean {

        return first.level === second.level &&
            first.ID === second.ID;
    }

    // Validates the catalog before saving.
    function disableSaveButton(): boolean {

        if (loading || saving || reloadRequired) {
            return true;
        }

        if (additions.length === 0 &&
            deletions.length === 0 &&
            changes.length === 0) {

            return true;
        }

        const categoryNames = new Set<string>();

        for (const category of catalogData) {

            const name = category.name.trim().toLowerCase();

            if (!name ||
                name.length > 100 ||
                categoryNames.has(name)) {

                return true;
            }

            categoryNames.add(name);

            const itemNames = new Set<string>();

            for (const item of category.items) {

                const itemName =
                    item.name.trim().toLowerCase();

                if (!itemName ||
                    itemName.length > 100 ||
                    itemNames.has(itemName)) {

                    return true;
                }

                itemNames.add(itemName);

                if (!Number.isSafeInteger(item.low) ||
                    !Number.isSafeInteger(item.high) ||
                    item.low < 0 ||
                    item.high < item.low ||
                    item.high > 9999999999) {

                    return true;
                }
            }
        }

        return false;
    }

    // Saves the catalog modifications.
    async function saveClick() {

        if (saveInProgress.current ||
            disableSaveButton()) {
            return;
        }

        saveInProgress.current = true;
        setSaving(true);
        setError("");

        const completed: string[] = [];

        try {

            // Only updates entries that already exist.
            const existingChanges = changes.filter(
                change =>
                    change.ID > 0 &&
                    !additions.some(
                        addition => sameEntry(addition, change)
                    ) &&
                    !deletions.some(
                        deletion => sameEntry(deletion, change)
                    )
            );

            // Removes existing entries.
            if (deletions.length > 0) {

                await catalogRequest(
                    "saveCatalogDeletions",
                    { deletions }
                );

                completed.push("deletions");
                setDeletions([]);
            }

            // Updates existing entries.
            if (existingChanges.length > 0) {

                await catalogRequest(
                    "saveCatalogChanges",
                    {
                        changes: existingChanges,
                        catalogData
                    }
                );

                completed.push("changes");

                setChanges(previous =>
                    previous.filter(change =>
                        !existingChanges.some(
                            saved => sameEntry(saved, change)
                        )
                    )
                );
            }

            // Adds new entries.
            if (additions.length > 0) {

                await catalogRequest(
                    "saveCatalogAdditions",
                    {
                        additions,
                        catalogData
                    }
                );

                completed.push("additions");
                setAdditions([]);
            }

            setChanges([]);

            // Reloads the catalog with permanent IDs.
            router.replace("/item_categories");

        } catch (error) {

            const message = error instanceof Error
                ? error.message
                : "Unable to save catalog.";

            const saved = completed.length > 0
                ? `Confirmed saved: ${completed.join(", ")}. `
                : "";

            setError(
                `${message} ${saved}` +
                "Some operations may have been saved. " +
                "Reload the catalog before trying again."
            );

            setReloadRequired(true);

        } finally {

            saveInProgress.current = false;
            setSaving(false);
        }
    }

    return (
        <div className={styles.page}>

            <div
                className={styles.nav_container}
                style={{zIndex: 1}}
            >

                <div
                    className={styles.disabled_nav_container_a}
                    style={{
                        backgroundColor: "var(--nav-deselected)"
                    }}
                >
                    Dashboard
                </div>

                <div
                    className={styles.disabled_nav_container_a}
                    style={{
                        backgroundColor:
                            "rgb(from var(--nav-selected) r g b / 0.4)"
                    }}
                >
                    Categories & Items
                </div>

                <div
                    className={styles.disabled_nav_container_a}
                    style={{
                        backgroundColor: "var(--nav-deselected)"
                    }}
                >
                    Donation Centers
                </div>

                <div
                    className={styles.disabled_nav_container_a}
                    style={{
                        backgroundColor: "var(--nav-deselected)"
                    }}
                >
                    Edit Password
                </div>

            </div>

            <button
                className={styles.button}
                onClick={saveClick}
                disabled={disableSaveButton()}
                style={{
                    position: "fixed",
                    top: "60px",
                    right: "10px",
                    zIndex: 0
                }}
            >
                {saving ? "Saving..." : "Save Changes"}
            </button>

            <button
                className={styles.button}
                disabled={saving}
                onClick={() => {

                    if (reloadRequired ||
                        additions.length ||
                        deletions.length ||
                        changes.length) {

                        if (!window.confirm(
                            "Leave this page and discard unsaved edits?"
                        )) {
                            return;
                        }
                    }

                    router.replace("/item_categories");
                }}
                style={{
                    position: "fixed",
                    top: "100px",
                    right: "10px",
                    zIndex: 0
                }}
            >
                {reloadRequired ? "Reload Catalog" : "Cancel"}
            </button>

            <h1 style={{
                marginTop: "20px",
                marginBottom: "30px"
            }}>
                Categories and Items
            </h1>

            {loading && <p>Loading catalog...</p>}

            {error && (
                <p role="alert" style={{color: "red"}}>
                    {error}
                </p>
            )}

            {!loading && (
                <fieldset
                    disabled={saving || reloadRequired}
                    style={{border: "none", padding: 0}}
                >
                    <CategoriesTable
                        catalogData={catalogData}
                        setCatalogData={setCatalogData}
                        additions={additions}
                        setAdditions={setAdditions}
                        deletions={deletions}
                        setDeletions={setDeletions}
                        changes={changes}
                        setChanges={setChanges}
                    />
                </fieldset>
            )}

        </div>
    );
}
