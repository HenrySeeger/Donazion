import { donationCenterRequest, isRecord } from "../donationCenterApi";

// dashboard shows the number of donated items and their combined value
export type DashboardTotals = {
    inventoryCount: number;
    inventoryValue: number;
};

// load totals for the donation idenified by login token
export async function loadDashboard(
    token: string,
    signal?: AbortSignal
    ): Promise<DashboardTotals> {

    // helper sends token in authorization header, passing signal lets page
    //cancel when it closes
    const result = await donationCenterRequest("dcShowDashboard", {
            method: "GET",
            token,
            signal,
        });

    // respo0nse is an object before reading fields
    // item count must be a nonnegative whole number
    // inventory value must be finite
    // both fields can be zero when center has empty inventory

    if (
        !isRecord(result) ||
        typeof result.inventoryCount !== "number" ||
        !Number.isSafeInteger(result.inventoryCount) ||
        result.inventoryCount < 0 ||
        typeof result.inventoryValue !== "number" ||
        !Number.isFinite(result.inventoryValue)
    ){
        throw new Error("Dashboard API returned an unexpected response");
    }

    // give signed in page the values to display
    return {
        inventoryCount: result.inventoryCount,
        inventoryValue: result.inventoryValue,
    };
}