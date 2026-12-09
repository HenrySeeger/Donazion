'use client'

import React from 'react'
import styles from "../page.module.css";
import Nav from "../page_navigation";
import CategoriesTable from "./boundary";
import Link from 'next/link';
import { useRouter } from 'next/navigation';

import {
    getCatalog,
    type CatalogCategory
} from "../catalogData";

// Preserves compatibility with the existing table component.
export type jsonFormat = CatalogCategory;

export default function Home() {

    const router = useRouter();

    const [catalogData, setCatalogData] =
        React.useState<jsonFormat[]>([]);

    const [loading, setLoading] = React.useState(true);
    const [error, setError] = React.useState("");

    React.useEffect(() => {

        let active = true;

        async function loadData() {

            // Prevents unauthenticated page access.
            if (!sessionStorage.getItem("organizationToken")) {
                router.replace("/");
                return;
            }

            try {

                const categories = await getCatalog();

                if (!active) return;

                setCatalogData(categories);
                setError("");

            } catch (error) {

                if (!active) return;

                // Redirects expired sessions to login.
                if (!sessionStorage.getItem("organizationToken")) {
                    router.replace("/");
                    return;
                }

                setError(
                    error instanceof Error
                        ? error.message
                        : "Unable to load catalog."
                );

            } finally {

                if (active) {
                    setLoading(false);
                }
            }
        }

        loadData();

        return () => {
            active = false;
        };

    }, [router]);

    return (
        <div className={styles.page}>

            <Nav current_page="item categories"/>

            <Link
                href="/edit_item_categories"
                className={styles.button}
                style={{
                    position: "absolute",
                    top: "60px",
                    right: "10px",
                    zIndex: 0
                }}
            >
                Edit Categories and Items
            </Link>

            <Link
                href="/upload_item_categories"
                className={styles.button}
                style={{
                    position: "absolute",
                    top: "100px",
                    right: "10px",
                    zIndex: 0
                }}
            >
                Upload Items
            </Link>

            <h1 style={{
                marginTop: 0,
                marginBottom: "0px"
            }}>
                Categories and Items
            </h1>
            <br/>
            {loading && (
                <p role="status">Loading catalog...</p>
            )}

            {error && (
                <p role="alert" style={{color: "red"}}>
                    {error}
                </p>
            )}

            {!loading && !error && (
                catalogData.length === 0 ? (
                    <p>No categories found.</p>
                ) : (
                    <CategoriesTable
                        categoriesJSON={catalogData}
                    />
                )
            )}

        </div>
    );
}