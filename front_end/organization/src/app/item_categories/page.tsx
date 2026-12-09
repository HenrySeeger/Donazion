'use client'
import React from 'react'
import styles from "../page.module.css";
import Nav from "../page_navigation";
import CategoriesTable from "./boundary";
import Link from 'next/link';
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
          IID : 6,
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
          IID : 4,
          name : "Chest",
          low : 26.0,
          high : 99.0
        },
        {
          IID : 5,
          name : "Coffee Table",
          low : 16.0,
          high : 67.0
        }
      ]
  }
]

export default function Home() {
  const [catalogData, setCatalogData] = React.useState<jsonFormat[]>([])
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState("");
  
  async function openPage(): Promise<jsonFormat[]> {
    const response = await catalogRequest<{
        categories: jsonFormat[]
    }>("catalogItems");

    return response.categories;
}
  
  React.useEffect(() => {
    async function loadData() {
        try {
            setCatalogData(await openPage());
        } catch (error) {
            setError(
                error instanceof Error
                    ? error.message
                    : "Unable to load catalog."
            );
        } finally {
            setLoading(false);
        }
    }

    loadData();
}, []);

  return (
    <div className={styles.page}>
      <Nav current_page="item categories"/>
      <Link href="/edit_item_categories" className={styles.button} style={{position: "absolute", top: "60px", right: "10px", zIndex: 0}}>Edit Categories and Items</Link>
      <Link href="/upload_item_categories" className={styles.button} style={{position: "absolute", top: "100px", right: "10px", zIndex: 0}}>Upload Items</Link>
      <h1 style={{marginTop: 0, marginBottom: "0px"}}>Categories and Items</h1>
      {loading && <p>Loading catalog...</p>}

  {error && (
      <p role="alert" style={{color: "red"}}>
          {error}
      </p>
  )}

  {!loading && !error && (
      <CategoriesTable categoriesJSON={catalogData}/>
  )}
    </div>
)}