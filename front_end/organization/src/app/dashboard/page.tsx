'use client'

import React from 'react';
import { useRouter } from 'next/navigation';
import styles from "../page.module.css";
import Nav from "../page_navigation";
import {
    getDashboard,
    type DashboardData
} from './dashboardApi';

export default function Home() {
    const router = useRouter();

    const [dashData, setDashData] =
        React.useState<DashboardData | null>(null);

    const [loading, setLoading] = React.useState(true);
    const [error, setError] = React.useState("");

    React.useEffect(() => {
        let active = true;

        async function loadData() {
            // Prevent unauthenticated dashboard access.
            if (!sessionStorage.getItem("organizationToken")) {
                router.replace("/");
                return;
            }

            try {
                const data = await getDashboard();

                if (!active) return;

                setDashData(data);
                setError("");

            } catch (error) {
                if (!active) return;

                // Redirect if the API helper cleared an expired token.
                if (!sessionStorage.getItem("organizationToken")) {
                    router.replace("/");
                    return;
                }

                setError(
                    error instanceof Error
                        ? error.message
                        : "Unable to retrieve dashboard statistics."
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

    // Safely formats numeric statistics.
    function formatNumber(
        value: unknown,
        decimals = 0
    ): string {
        if (
            typeof value !== "number" ||
            !Number.isFinite(value)
        ) {
            return "N/A";
        }

        return value.toFixed(decimals);
    }

    // Safely formats monetary statistics.
    function formatCurrency(value: unknown): string {
        const formatted = formatNumber(value, 2);

        return formatted === "N/A"
            ? formatted
            : "$" + formatted;
    }

    return (
        <div className={styles.page}>
            <Nav current_page="dashboard"/>

            <h1>Dashboard</h1>
            <br/>

            {loading && (
                <p role="status">
                    Loading dashboard statistics...
                </p>
            )}

            {error && (
                <p role="alert" style={{color: "red"}}>
                    {error}
                </p>
            )}

            {!loading && !error && dashData && (
                <>
                    <div
                        className={styles.box}
                        style={{
                            textAlign: "left",
                            width: "40%"
                        }}
                    >
                        <h2>Donation Centers Overview</h2>

                        <hr className={styles.box_hr}/>

                        <p>
                            Total Donation Centers: {
                                formatNumber(dashData.numDonationCenters)
                            }
                        </p>

                        <p>
                            Total Items: {
                                formatNumber(dashData.numItems)
                            }
                        </p>

                        <p>
                            Average Items per Donation Center: {
                                formatNumber(
                                    dashData.avgItemsPerDonationCenter,
                                    1
                                )
                            }
                        </p>

                        <p>
                            Total Inventory Value: {
                                formatCurrency(dashData.totalInventoryValue)
                            }
                        </p>

                        <p>
                            Average Inventory Value per Donation Center: {
                                formatCurrency(
                                    dashData.avgInventoryValuePerDonationCenter
                                )
                            }
                        </p>
                    </div>

                    <br/>

                    <div
                        className={styles.box}
                        style={{
                            textAlign: "left",
                            width: "40%"
                        }}
                    >
                        <h2>Inventory Overview</h2>

                        <hr className={styles.box_hr}/>

                        <p>
                            Total Categories: {
                                formatNumber(dashData.numCategories)
                            }
                        </p>

                        <p>
                            Total Items: {
                                formatNumber(dashData.numCategoryItems)
                            }
                        </p>

                        <p>
                            Lowest Low Value: {
                                formatCurrency(dashData.lowestLow)
                            }
                        </p>

                        <p>
                            Highest High Value: {
                                formatCurrency(dashData.highestHigh)
                            }
                        </p>
                    </div>
                </>
            )}
        </div>
    );
}