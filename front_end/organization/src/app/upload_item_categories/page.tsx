'use client'
import React from 'react'
import styles from "../page.module.css"
import Link from 'next/link'
import { catalogRequest } from '../catalogApi'
import { useRouter } from 'next/navigation'
import Papa from "papaparse"

export interface catalogFormat {
  name: string;
  CID: number;
  items: {
    IID: number;
    name: string;
    low: number;
    high: number;
  }[];
}  
interface jsonFormat {
  category: string;
  name: string;
  low_value: number;
  high_value: number;
}

interface trackingFormat {
  level: "category" | "item",
  ID: number
}

export default function Home() {
  const router = useRouter();

  const [loading, setLoading] = React.useState(true);
  const [uploading, setUploading] = React.useState(false);
  const [reloadRequired, setReloadRequired] = React.useState(false);

  const uploadInProgress = React.useRef(false);

  const [catalogData, setCatalogData] = React.useState<catalogFormat[]>([])
  const [file, setFile] = React.useState<File | null>(null);
  const [disableUpload, setDisableUpload] = React.useState<boolean>(true)
  const [fileStatus, setFileStatus] = React.useState<string>("")
  
  // Retrieves the current catalog using the authenticated API.
async function openPage(): Promise<catalogFormat[]> {
    const response = await catalogRequest<{
        categories: catalogFormat[]
    }>("catalogItems");

    if (!Array.isArray(response.categories)) {
        throw new Error("Invalid catalog response.");
    }

    return response.categories;
}

// Loads the catalog when the upload page opens.
React.useEffect(() => {
    async function loadData() {

        if (!sessionStorage.getItem("organizationToken")) {
            router.replace("/");
            return;
        }

        try {
            setCatalogData(await openPage());

        } catch (error) {

            setFileStatus(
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
  
  // Tracks file selections to prevent outdated validation results.
const fileSelectionVersion = React.useRef(0);

// Reads and validates the selected upload file.
async function handleFileChange(
    e: React.ChangeEvent<HTMLInputElement>
): Promise<void> {

    if (loading || uploading || reloadRequired) {
        return;
    }

    const selectionVersion = ++fileSelectionVersion.current;

    const localFile = e.target.files?.[0] ?? null;

    // Resets the previous file selection and validation.
    setFile(localFile);
    setDisableUpload(true);
    setFileStatus("");

    if (!localFile) {
        return;
    }

    try {

        let data: jsonFormat[];

        // Reads the selected file according to its extension.
        if (localFile.name.toLowerCase().endsWith(".csv")) {

            data = await readCsvFile(localFile);

        } else if (
            localFile.name.toLowerCase().endsWith(".json")
        ) {

            data = await readJsonFile(localFile);

        } else {

            throw new Error(
                "Only CSV and JSON files are supported."
            );
        }

        // Ignores results from an outdated file selection.
        if (selectionVersion !== fileSelectionVersion.current) {
            return;
        }

        // Enables uploading only when validation succeeds.
        setDisableUpload(verifyFileFormat(data));

    } catch (error) {

        if (selectionVersion !== fileSelectionVersion.current) {
            return;
        }

        setDisableUpload(true);

        setFileStatus(
            error instanceof Error
                ? error.message
                : "Unable to read the selected file. Check its format."
        );
    }
}

// Uploads validated catalog additions and changes.
async function uploadFile() {

    // Prevents invalid or simultaneous uploads.
    if (
        !file ||
        disableUpload ||
        loading ||
        uploading ||
        reloadRequired ||
        uploadInProgress.current
    ) {
        return;
    }

    uploadInProgress.current = true;
    setUploading(true);
    setDisableUpload(true);
    setFileStatus("");

    const completed: string[] = [];
    let saveAttempted = false;

    try {

        // Reads the selected file again before saving.
        let data: jsonFormat[];

        if (file.name.toLowerCase().endsWith(".csv")) {
            data = await readCsvFile(file);
        } else if (file.name.toLowerCase().endsWith(".json")) {
            data = await readJsonFile(file);
        } else {
            throw new Error("Unsupported file type.");
        }

        // Verifies the file before modifying the catalog.
        if (verifyFileFormat(data)) {
            return;
        }

        // Retrieves the latest catalog before preparing changes.
        const currentCatalog = await openPage();

        // Creates an independent copy of the catalog.
        const localCatalogData: catalogFormat[] =
            currentCatalog.map(category => ({
                ...category,
                items: category.items.map(item => ({
                    ...item
                }))
            }));

        const additions: trackingFormat[] = [];
        const changes: trackingFormat[] = [];

        // Uses negative temporary IDs for new entries.
        // The backend assigns permanent database IDs.
        let nextCID = Math.min(
            0,
            ...localCatalogData.map(category => category.CID)
        ) - 1;

        let nextIID = Math.min(
            0,
            ...localCatalogData.flatMap(category =>
                category.items.map(item => item.IID)
            )
        ) - 1;

        // Processes each row in the uploaded file.
        for (const entry of data) {

            const categoryName = entry.category.trim();
            const itemName = entry.name.trim();

            // Searches for an existing category.
            let category = localCatalogData.find(
                existing =>
                    existing.name.trim().toLowerCase() ===
                    categoryName.toLowerCase()
            );

            // Creates the category if it does not exist.
            if (!category) {

                category = {
                    CID: nextCID--,
                    name: categoryName,
                    items: []
                };

                localCatalogData.push(category);

                additions.push({
                    level: "category",
                    ID: category.CID
                });
            }

            // Searches for an item within its category.
            const existingItem = category.items.find(
                item =>
                    item.name.trim().toLowerCase() ===
                    itemName.toLowerCase()
            );

            if (existingItem) {

                // Updates existing items only when values change.
                if (
                    existingItem.low !== entry.low_value ||
                    existingItem.high !== entry.high_value
                ) {

                    existingItem.low = entry.low_value;
                    existingItem.high = entry.high_value;

                    changes.push({
                        level: "item",
                        ID: existingItem.IID
                    });
                }

            } else {

                // Creates a new catalog item.
                const newItem = {
                    IID: nextIID--,
                    name: itemName,
                    low: entry.low_value,
                    high: entry.high_value
                };

                category.items.push(newItem);

                additions.push({
                    level: "item",
                    ID: newItem.IID
                });
            }
        }

        // Saves changes to existing items first.
        if (changes.length > 0) {

            saveAttempted = true;

            await catalogRequest(
                "saveCatalogChanges",
                {
                    changes,
                    catalogData: localCatalogData
                }
            );

            completed.push("changes");
        }

        // Saves new categories and items.
        if (additions.length > 0) {

            saveAttempted = true;

            await catalogRequest(
                "saveCatalogAdditions",
                {
                    additions,
                    catalogData: localCatalogData
                }
            );

            completed.push("additions");
        }

        // Reloads the catalog with permanent database IDs.
        setCatalogData(await openPage());

        // Reports success only after the backend confirms it.
        if (completed.length === 0) {
            setFileStatus("No catalog changes were necessary.");
        } else {
            setFileStatus(
                `Successfully uploaded '${file.name}'.`
            );
        }

        setFile(null);
        setDisableUpload(true);

    } catch (error) {

        const message = error instanceof Error
            ? error.message
            : "Unable to upload the file.";

        const saved = completed.length > 0
            ? ` Confirmed saved: ${completed.join(", ")}.`
            : "";

        // Prevents retrying against potentially outdated data.
        if (saveAttempted) {

            setFileStatus(
                `${message}${saved} ` +
                "Some operations may have been saved. " +
                "Reload the catalog before trying again."
            );

            setReloadRequired(true);

        } else {

            setFileStatus(message);
        }

        setDisableUpload(true);

    } finally {

        uploadInProgress.current = false;
        setUploading(false);
    }
}

  function readJsonFile(file: Blob): Promise<jsonFormat[]> {
    return new Promise<jsonFormat[]>((resolve, reject) => {
      const fileReader = new FileReader()
      fileReader.onload = event => {
        if (event.target) {
          try {
            resolve(JSON.parse(event.target.result as string))
          } catch (error) {
            reject(error)
          }
        }
      }

      fileReader.onerror = error => reject(error)
      fileReader.readAsText(file)
    })
  }

  function readCsvFile(file: File): Promise<jsonFormat[]> {
    return new Promise<jsonFormat[]>((resolve, reject) => {
      Papa.parse(file, {
        header: true,
        skipEmptyLines: true,
        dynamicTyping: true,

        complete: (results: any) => {
          if (results.errors.length > 0) {
            reject(results.errors)
            return;
          }
          resolve(results.data)
        },
        error: (error: any) => reject(error)
      })
    })
  }

// Validates uploaded data against backend catalog requirements and returns true when the upload must be disabled.
function verifyFileFormat(file: jsonFormat[]): boolean {

    // Rejects empty files and invalid JSON structures.
    if (!Array.isArray(file) || file.length === 0) {
        setFileStatus("The file must contain at least one item.");
        return true;
    }

    const seenItems = new Set<string>();

    for (const item of file) {

        // Validates the required fields.
        if (
            !item ||
            typeof item.category !== "string" ||
            typeof item.name !== "string" ||
            typeof item.low_value !== "number" ||
            typeof item.high_value !== "number"
        ) {
            setFileStatus(
                "The given file must follow the required format."
            );
            return true;
        }

        // Validates category and item names.
        const categoryName = item.category.trim();
        const itemName = item.name.trim();

        if (
            !categoryName ||
            !itemName ||
            categoryName.length > 100 ||
            itemName.length > 100
        ) {
            setFileStatus(
                "Category and item names must contain 1–100 characters."
            );
            return true;
        }

        // Validates whole-number fair market values.
        if (
            !Number.isSafeInteger(item.low_value) ||
            !Number.isSafeInteger(item.high_value) ||
            item.low_value < 0 ||
            item.high_value < item.low_value ||
            item.high_value > 9999999999
        ) {
            setFileStatus(
                `Invalid value range for '${itemName}'. ` +
                "Values must be whole numbers between 0 and " +
                "9,999,999,999, with low value not exceeding high value."
            );
            return true;
        }

        // Detects duplicate items within the same category.
        const itemKey = JSON.stringify([
            categoryName.toLowerCase(),
            itemName.toLowerCase()
        ]);

        if (seenItems.has(itemKey)) {
            setFileStatus(
                `Duplicate item '${itemName}' in '${categoryName}'.`
            );
            return true;
        }

        seenItems.add(itemKey);
    }

    // All validation checks passed.
    setFileStatus("");
    return false;
}

  const instructionsText = `Submitting a row with a new category name or item name will result in the creation of a new category or item with that name.
                            Submitting a row with an existing category and item will change the low and high values of the existing category item.
                            Category and item names must contain 1–100 characters. Values must be whole numbers between 0 and 9,999,999,999. The low value must not exceed the high value. Duplicate items within the same category are not allowed. Invalid files will be rejected before uploading.`

  return (
    <div className={`${styles.page} ${styles.upload_page}`}>
      <div className={styles.nav_container} style={{zIndex: 1}}>
        <div className={styles.disabled_nav_container_a} style={{backgroundColor: "var(--nav-deselected"}}>Dashboard</div>
        <div className={styles.disabled_nav_container_a} style={{backgroundColor: "rgb(from var(--nav-selected) r g b / 0.4)"}}>Categories & Items</div>
        <div className={styles.disabled_nav_container_a} style={{backgroundColor: "var(--nav-deselected"}}>Donation Centers</div>
        <div className={styles.disabled_nav_container_a} style={{backgroundColor: "var(--nav-deselected"}}>Edit Password</div>
      </div>
      {!uploading && (
          <Link
              href="/item_categories"
              className={styles.button}
              style={{
                  position: "fixed",
                  top: "60px",
                  right: "10px",
                  zIndex: 0
              }}
          >
              Back
          </Link>
      )}
      <h1 style={{marginTop: "20px"}}>Upload Categories and Items</h1>
      
      {loading && <p>Loading catalog...</p>}

{reloadRequired && (
    <button
        className={styles.button}
        onClick={() => window.location.reload()}
    >
        Reload Catalog
    </button>
)}
      <p style={{marginTop: "30px", fontSize: "12px"}}>CSV or JSON</p>
      
      <label className={styles.select_file} style={{marginTop: "4px", fontSize: "17px"}}>
        <input
            type="file"
            accept=".csv,.json"
            disabled={loading || uploading || reloadRequired}
            onChange={(e) => {
                void handleFileChange(e);
                e.target.value = "";
            }}
            hidden
        />
        Choose File
      </label>
      
      <div style={{marginBottom: "20px"}}>
        {file && (
          <div  className={styles.page} style={{marginTop: "12px"}}>
            <p>Selected File: {file.name} ({(file.size / 1024).toFixed(2)} KB)</p>
            <button
                className={styles.button}
                onClick={uploadFile}
                disabled={
                    disableUpload ||
                    loading ||
                    uploading ||
                    reloadRequired
                }
                style={{
                    marginTop: "5px",
                    fontSize: "17px"
                }}
            >
                {uploading ? "Uploading..." : "Upload File"}
            </button>
          </div>
        )}
        {fileStatus}
      </div>

      <h3 style={{marginBottom: "5px", fontSize: "22px"}}>Example CSV Structure</h3>
      <table className={styles.sheet}>
          <thead>
              <tr>
                  <th>category</th>
                  <th>name</th>
                  <th>low_value</th>
                  <th>high_value</th>
              </tr>
          </thead>
          <tbody>
              <tr><td>Clothing</td><td>Jacket</td><td>8</td><td>26</td></tr>
              <tr><td>Clothing</td><td>Shirt</td><td>3</td><td>12</td></tr>
              <tr><td>Furniture</td><td>Chest</td><td>30</td><td>82</td></tr>
              <tr><td>Furniture</td><td>Chair</td><td>26</td><td>94</td></tr>
          </tbody>
      </table>
      <br/>
      <h3 style={{fontSize: "22px"}}>JSON Files Are Formatted Similarly:</h3> 
     <p>
        {'[{"category": "Clothing", "name": "Jacket", "low_value": 8, "high_value": 26}]'}
    </p>
      <br/>
      <p style={{
        width: "100%",
        maxWidth: "750px",
        fontSize: "14px",
        lineHeight: "1.6",
        textAlign: "left"
    }}>
        {instructionsText}
    </p>
    </div>
  );
}