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

export interface addDelFormat {
  level: "category" | "item",
  ID: number
}

export interface changesFormat {
  column: string, // "category", "name", "low", "high"
  ID: number,
  value: string | number
}

let test_input: jsonFormat[] = [
  {
    name : "Household Goods",
    CID : 1,
    items : 
      [
        {
          IID : 1,
          name : "Towel",
          low : 4.35,
          high : 15.0
        },
        {
          IID : 2,
          name : "Blanket",
          low : 3.0,
          high : 16.0
        }
      ]
  },
  {
    name : "Appliances",
    CID : 2,
    items : 
      [
        {
          IID : 3,
          name : "Air Conditioner",
          low : 21,
          high : 93
        },
        {
          IID : 4,
          name : "Gas Stove",
          low : 52,
          high : 130
        }
      ]
  },
  {
    name: "Furniture",
    CID : 3,
    items : 
      [
        {
          IID : 5,
          name : "Chest",
          low : 26.0,
          high : 99.0
        },
        {
          IID : 6,
          name : "Coffee Table",
          low : 16.0,
          high : 67.0
        }
      ]
  }
]


export default function Home() {
  const [catalogData, setCatalogData] = React.useState<jsonFormat[]>([])
  const [deletions, setDeletions] = React.useState<addDelFormat[]>([])
  const [additions, setAdditions] = React.useState<addDelFormat[]>([])
  const [changes, setChanges] = React.useState<changesFormat[]>([])
  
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
    let changedElements: {[key: string] : number | string}[] = changes
    .filter((change) => (additions.filter((addition) => addition.ID == change.ID)).length == 0)
    .map((change) => ({ID : change.ID, level : change.column == "category" ? "category" : "item"}))

    // Lambda function calls
    awsInstance.post("saveCatalogDeletions", {"deletions" : deletions})
    awsInstance.post("saveCatalogAdditions", {"additions" : additions, "catalogData" : catalogData})
    awsInstance.post("saveCatalogChanges", {"changes" : changedElements, "catalogData" : catalogData})
    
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

  return (
    <div className={styles.page}>
    <div className={styles.nav_container} style={{zIndex: 1}}>
      <div className={styles.disabled_nav_container_a} style={{backgroundColor: "var(--nav-deselected"}}>Dashboard</div>
      <div className={styles.disabled_nav_container_a} style={{backgroundColor: "rgb(from var(--nav-selected) r g b / 0.4)"}}>Categories & Items</div>
      <div className={styles.disabled_nav_container_a} style={{backgroundColor: "var(--nav-deselected"}}>Donation Centers</div>
      <div className={styles.disabled_nav_container_a} style={{backgroundColor: "var(--nav-deselected"}}>Edit Password</div>
    </div>
      <Link href="/item_categories" className={styles.button} style={{position: "fixed", top: "60px", right: "10px", zIndex: 0}}>Save Changes</Link>
      <Link href="/item_categories" className={styles.button} style={{position: "fixed", top: "100px", right: "10px", zIndex: 0}}>Cancel</Link>
      <h1 style={{marginTop: "20px"}}>Categories and Items</h1>
      <button onClick={() => console.log(additions, deletions, changes, catalogData)}>Click Here</button>
      <p style={{marginBottom: "30px"}}>(Not Currently Connected to the Back End)</p>
      <CategoriesTable catalogData={catalogData} setCatalogData={setCatalogData} additions={additions} setAdditions={setAdditions} deletions={deletions} setDeletions={setDeletions} changes={changes} setChanges={setChanges}></CategoriesTable>
    </div>
)}