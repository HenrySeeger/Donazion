'use client'
import React from 'react'
import styles from "../page.module.css";
import CategoriesTable from "./boundary";
import Link from 'next/link';
import { awsInstance } from '../AWS';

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
  level: "category" | "item",
  ID: number
}

export default function Home() {
  const [catalogData, setCatalogData] = React.useState<jsonFormat[]>([])
  const [deletions, setDeletions] = React.useState<trackingFormat[]>([])
  const [additions, setAdditions] = React.useState<trackingFormat[]>([])
  const [changes, setChanges] = React.useState<trackingFormat[]>([])
  
  async function openPage(): Promise<jsonFormat[]> {
    const response = await awsInstance.get("catalogItems");
    return response.data;
  }
  
  React.useEffect(() => {
    async function loadData() {
      setCatalogData(await openPage())
    }
    loadData()
  }, [])

  function saveClick() {
    // Creates a list of the ID numbers of categories and items that already existed
    setChanges((changes) => changes.filter((change) => additions.filter((addition) => addition.ID == change.ID).length == 0))

    // Lambda function calls
    awsInstance.post("saveCatalogDeletions", {"deletions" : deletions})
    awsInstance.post("saveCatalogAdditions", {"additions" : additions, "catalogData" : catalogData})
    awsInstance.post("saveCatalogChanges", {"changes" : changes, "catalogData" : catalogData})
    
    // Reset tracking variables
    async function loadData() {
      setCatalogData(await openPage())
    }
    loadData()
    setAdditions([])
    setDeletions([])
    setChanges([])
  }

  function clickCancel() {
    async function loadData() {
      setCatalogData(await openPage())
    }
    loadData()
    setAdditions([])
    setDeletions([])
    setChanges([])
  }
  
  function disableSaveButton() : boolean {
    for (let i = 0; i < catalogData.length - 1; i++) {
      for (let j = i + 1; j < catalogData.length; j++) {
        // Disable if two categories share the same name or if a category name is an empty string
        if (catalogData[i].name == catalogData[j].name || catalogData[i].name == "") {
          console.log(`Save Button Disabled: true`)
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
        console.log(`Save Button Disabled: true | IID: ${currentItem.IID}`)
        console.log(`currentItem.low == 0 (${currentItem.low == 0}) || currentItem.high == 0 (${currentItem.high == 0}) || currentItem.low > itemsList[0].high (${currentItem.low > currentItem.high})`)
        return true
      }
      for (let j = i + 1; j < itemsList.length; j++) {
        // Disable if two items share the same name or if an item name is an empty string
        if (currentItem.name == itemsList[j].name || currentItem.name == "") {
          console.log(`Save Button Disabled: true | IID: ${currentItem.IID}`)
          return true
        }
      }
    }


    console.log(`Save Button Disabled: false`)
    return false
  }

  return (
    <div className={styles.page}>
      <div className={styles.nav_container} style={{zIndex: 1}}>
        <div className={styles.disabled_nav_container_a} style={{backgroundColor: "var(--nav-deselected"}}>Dashboard</div>
        <div className={styles.disabled_nav_container_a} style={{backgroundColor: "rgb(from var(--nav-selected) r g b / 0.4)"}}>Categories & Items</div>
        <div className={styles.disabled_nav_container_a} style={{backgroundColor: "var(--nav-deselected"}}>Donation Centers</div>
        <div className={styles.disabled_nav_container_a} style={{backgroundColor: "var(--nav-deselected"}}>Edit Password</div>
      </div>
      {disableSaveButton() ? <button className={styles.button} onClick={clickCancel} disabled={disableSaveButton()} style={{position: "fixed", top: "60px", right: "10px", zIndex: 0}}>Save Changes</button> :
               <Link href="/item_categories" className={styles.button} style={{position: "fixed", top: "60px", right: "10px", zIndex: 0}}>Save Changes</Link>}
      <Link href="/item_categories" className={styles.button} style={{position: "fixed", top: "100px", right: "10px", zIndex: 0}}>Cancel</Link>
      <h1 style={{marginTop: "20px"}}>Edit Categories and Items</h1>
      <p style={{marginBottom: "30px"}}>(Not Currently Connected to the Back End)</p>
      <CategoriesTable catalogData={catalogData} setCatalogData={setCatalogData} additions={additions} setAdditions={setAdditions} deletions={deletions} setDeletions={setDeletions} changes={changes} setChanges={setChanges}></CategoriesTable>
    </div>
)}