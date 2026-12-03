'use client'
import React from 'react'
import styles from "../page.module.css"
import Link from 'next/link'
import { awsInstance } from '../AWS'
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
  category: string,
  name: string,
  low_value: number,
  high_value: number
}[]

interface trackingFormat {
  level: "category" | "item",
  ID: number
}

export default function Home() {
  const [catalogData, setCatalogData] = React.useState<catalogFormat[]>([])
  const [file, setFile] = React.useState<File | null>(null);
  const [disableUpload, setDisableUpload] = React.useState<boolean>(true)
  const [fileStatus, setFileStatus] = React.useState<string>("")
  
  async function openPage(): Promise<catalogFormat[]> {
    const response = await awsInstance.get("catalogItems");
    return response.data;
  }
  
  React.useEffect(() => {
    async function loadData() {
      setCatalogData(await openPage())
    }
    loadData()
  }, [])
  
  function disableSaveButton() : boolean {
    for (let i = 0; i < catalogData.length - 1; i++) {
      for (let j = i + 1; j < catalogData.length; j++) {
        // Disable if two categories share the same name or if a category name is an empty string
        if (catalogData[i].name == catalogData[j].name || catalogData[i].name == "") {
          return true
        }
      }
    }
    
    let itemsList = []
    for (let items of catalogData.map((category) => ([...category.items]))) {
      for (let item of items) {
        itemsList.push(item)
      }
    }
    
    for (let i = 0; i < itemsList.length - 1; i++) {
      // Disable if the low or high value is 0, or if the low value is greater than the high value
      let currentItem = itemsList[i]
      if (currentItem.low == 0 || currentItem.high == 0 || currentItem.low > currentItem.high) {
        return true
      }
      for (let j = i + 1; j < itemsList.length; j++) {
        // Disable if two items share the same name or if an item name is an empty string
        if (currentItem.name == itemsList[j].name || currentItem.name == "") {
          return true
        }
      }
    }
    return false
  }
  
  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>): Promise<void> {
    let localFile
    if (e.target.files && e.target.files.length > 0) {
      localFile = e.target.files?.[0] ?? null
      setFile(localFile)
    }
    
    if (!localFile) return

    try {
      let data
      
      if (localFile.name.toLowerCase().endsWith(".csv")) {
        data = await readCsvFile(localFile)
      } else if (localFile.name.toLowerCase().endsWith(".json")) {
        data = await readJsonFile(localFile)
      } else {
        throw new Error(`Unsupported file type: ${localFile.type}`)
      }

      console.log(fileStatus)
      setDisableUpload(verifyFileFormat(data))
      console.log(fileStatus)
      
    } catch (error) {
      console.error("Error processing file:", error)
    }
  }

  async function uploadFile() {
    if (!file) return

    try {
      let data

      if (file.name.toLowerCase().endsWith(".csv")) {
        data = await readCsvFile(file)
      } else if (file.name.toLowerCase().endsWith(".json")) {
        data = await readJsonFile(file)
      } else {
        throw new Error(`Unsupported file type: ${file.type}`)
      }

      let categoryNames: string[] = catalogData.map((category) => category.name)
      let nextCID: number = Math.max(...catalogData.map((category) => category.CID), 0) + 1
      let categoryCIDByName = Object.fromEntries(catalogData.map((category) => [category.name, category.CID]))

      let itemNames: string[] = catalogData.flatMap((category) => category.items.map((item) => item.name))
      let nextIID: number = Math.max(...catalogData.flatMap((category) => category.items.map((item) => item.IID)), 0) + 1
      let itemIIDByName = Object.fromEntries(catalogData.flatMap((category) => category.items.map((item) => [item.name, item.IID])));

      let additions: trackingFormat[] = []
      let changes: trackingFormat[] = []

      for (let entry of data) { //! Remember to update the catalogData as well
        if (!categoryNames.includes(entry.category)) {
          additions.unshift({level: "category", ID: nextCID})
          setCatalogData(prev => [
            ...prev,
            {
                name: entry.category,
                CID: nextCID,
                items: []
            }
          ])
          categoryCIDByName = {...categoryCIDByName, [entry.category] : nextCID}
          nextCID++
          
          additions.push({level: "item", ID: nextIID})
          setCatalogData(prev => 
            prev.map((category) => category.CID === categoryCIDByName[entry.category] ? 
              {...category, items: [...category.items,
                {
                  IID: nextIID,
                  name: entry.name,
                  low: entry.low_value,
                  high: entry.high_value
                }]
              }
              : category
            )
          )
          nextIID++
          break
        } else if (itemNames.filter((itemName) => entry.name == itemName).length == 0) {
          additions.push({level: "item", ID: nextIID})
          setCatalogData(prev => 
            prev.map((category) => category.CID === categoryCIDByName[entry.category] ? 
              {...category, items: [...category.items,
                {
                  IID: nextIID,
                  name: entry.name,
                  low: entry.low_value,
                  high: entry.high_value
                }]
              }
              : category
            )
          )
          nextIID++
        } else {
          additions.push({level: "item", ID: itemIIDByName[entry.name]})
          setCatalogData((prev) => prev.map((category) =>
            ({
              name: category.name,
              CID: category.CID,
              items: category.items.map((item) =>
                item.IID === itemIIDByName[entry.name] ?
                {
                  IID: itemIIDByName[entry.name],
                  name: entry.name,
                  low: entry.low_value,
                  high: entry.high_value
                }
                : item
              )
            })
          ))
        }
      }

      console.log(catalogData)
      console.log(additions)
      console.log(changes)
      
      // awsInstance.post("saveCatalogAdditions", {"additions" : additions, "catalogData" : catalogData})
      // awsInstance.post("saveCatalogChanges", {"changes" : changes, "catalogData" : catalogData})

      setFile(null)
      setDisableUpload(true)
    } catch (error) {
      console.error("Error processing file:", error)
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

  function verifyFileFormat(file: jsonFormat[]): boolean {
    console.log(file)

    let catalogItemNames = catalogData.flatMap((category) => category.items.map((item) => item.name))
    let catalogItemCategoryMap = Object.fromEntries(catalogData.flatMap((category) => category.items.map((item) => [item.name, category.name])))
    console.log(0)
    console.log(0.1)
    console.log(0.2)
    console.log(0.3)
    for (let item of file) {
      console.log(0.1)

      // Verify the format of the passed file
      if (typeof item.category != "string" || typeof item.name != "string" || typeof item.low_value != "number" || typeof item.high_value != "number") {
        setFileStatus("The given file must follow the format outlined below.")
        return true
      }

      // Verify that existing items being updated are correctly categorized
      if (catalogItemNames.includes(item.name) && item.category != catalogItemCategoryMap[item.name]) {
        setFileStatus(`The item '${item.name}' should be categorized under '${catalogItemCategoryMap[item.name]}', not '${item.category}'.`)
        return true
      }

      // Verify that all low values are > 0
      if (item.low_value <= 0) {
        setFileStatus(`${item.name}'s low_value must be greater than 0.`)
      }

      // Verify that all high values are > 0
      if (item.high_value <= 0) {
        setFileStatus(`${item.name}'s high_value must be greater than 0.`)
      }

      // Verify that all low values are less than or equal to their respective high values
      if (item.low_value <= item.high_value) {
        setFileStatus(`${item.name}'s low_value must be less than or equal to its high value.`)
      }
    }
console.log(1)
    // Verify that there are no duplicate item names
    let passedNames: string[] = file.map((item) => item.name)
    console.log(2)
    for (let i = 0; i < passedNames.length - 1; i++) {
      console.log(`passedNames: ${passedNames}`)
      console.log(3)
      break
      for (let j = i + 1; i < passedNames.length; j++) {
        console.log(3.1)
        if (passedNames[i] == passedNames[j]) {
          console.log(`3.5: ${passedNames[i]}, ${passedNames[j]}`)
          setFileStatus("The given file cannot have more than one instance of the same item.")
          return true
        }
        console.log(3.2)
      }
    }
console.log(4)
    setFileStatus("")
    return false
  }

  const instructionsText = `Submitting a row with a new category name or item name will result in the creation of a new category or item with that name.
                            Submitting a row with an existing category and item will change the low and high values of the existing category item.
                            If the given low or high value are less than or equal to zero, or the low value is less than the high value, the file as a whole will be rejected.`

  return (
    <div className={styles.page}>
      <div className={styles.nav_container} style={{zIndex: 1}}>
        <div className={styles.disabled_nav_container_a} style={{backgroundColor: "var(--nav-deselected"}}>Dashboard</div>
        <div className={styles.disabled_nav_container_a} style={{backgroundColor: "rgb(from var(--nav-selected) r g b / 0.4)"}}>Categories & Items</div>
        <div className={styles.disabled_nav_container_a} style={{backgroundColor: "var(--nav-deselected"}}>Donation Centers</div>
        <div className={styles.disabled_nav_container_a} style={{backgroundColor: "var(--nav-deselected"}}>Edit Password</div>
      </div>
      <Link href="/item_categories" className={styles.button} style={{position: "fixed", top: "60px", right: "10px", zIndex: 0}}>Back</Link>
      <h1 style={{marginTop: "20px"}}>Upload Categories and Items</h1>
      
      <p style={{marginBottom: "0px"}}>(Not Currently Connected to the Back End)</p>
      <p style={{marginTop: "30px", fontSize: "12px"}}>CSV or JSON</p>
      
      <label className={styles.select_file} style={{marginTop: "4px", fontSize: "17px"}}>
        <input type="file" accept={".csv, .json"} onChange={(e) => handleFileChange(e)} hidden/>
        Choose File
      </label>
      
      <div style={{marginBottom: "20px"}}>
        {file && (
          <div  className={styles.page} style={{marginTop: "12px"}}>
            <p>Selected File: {file.name} ({(file.size / 1024).toFixed(2)} KB)</p>
            {/* //! Change this to a Link */}
            <button className={styles.button} onClick={uploadFile} disabled={disableUpload} style={{marginTop: "5px", fontSize: "17px"}}>Upload File</button>
          </div>
        )}
      </div>

      <h3 style={{marginBottom: "5px", fontSize: "22px"}}>Example CSV Structure</h3>
      <table className={styles.sheet}>
        <thead>
          <tr><th>Category Name</th><th>Name</th><th>Low Value</th><th>High Value</th></tr>
        </thead>
        <tbody>
          <tr><td>Clothing</td><td>Jacket</td><td>8.50</td><td>26</td></tr>
          <tr><td>Clothing</td><td>Shirt</td><td>3</td><td>12</td></tr>
          <tr><td>Furniture</td><td>Chest</td><td>30</td><td>82.5</td></tr>
          <tr><td>Furniture</td><td>Chair</td><td>26.33</td><td>94</td></tr>
        </tbody>
      </table>
      <br/>
      <h3 style={{fontSize: "22px"}}>JSON Files Are Formatted Similarly:</h3> 
      <p>{'[{category: "Clothing", name: "Jacket", low_value: 8.50, high_value: 26}, ...]'}</p>
      <br/>
      <p style={{width: "550px"}}>{instructionsText}</p>
    </div>
)}