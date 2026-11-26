import React from "react";
import styles from "../page.module.css"
import { jsonFormat, addDelFormat, changesFormat } from "./page";

export default function CategoriesTable(props: {catalogData: jsonFormat[], setCatalogData: React.Dispatch<React.SetStateAction<jsonFormat[]>>, additions: addDelFormat[], deletions: addDelFormat[], changes: changesFormat[]}) {
  let json: jsonFormat[] = props.catalogData
  let additions: addDelFormat[] = props.additions
  let deletions: addDelFormat[] = props.deletions
  let changes: changesFormat[] = props.changes

  function addCategory() {
    let newCID: number = Math.max(...json.map((category) => category.CID), 0) + 1
    props.setCatalogData(prev => [
      ...prev,
      {
          name: "",
          CID: newCID,
          items: []
      }
    ])

    additions.push({
      level: "category",
      ID: newCID
    })
  }

  function removeCategory(CID: number) { //! Needs to remove any changes from the 'changes' list
    for (let item of json.filter((category) => category.CID === CID)[0].items) {
      if (additions.filter((addition) => addition.level === "item" && addition.ID === item.IID).length == 0) {
        deletions.push({level: "item", ID: item.IID})
      } else {
        additions.filter((addition) => !(addition.level === "item" && addition.ID === item.IID))
      }
    }
    props.setCatalogData(prev => 
      prev.filter((category) => category.CID !== CID)
    )
    if (additions.filter((addition) => addition.level === "category" && addition.ID === CID).length == 0) {
      deletions.push({level: "category", ID: CID})
    } else {
      additions.filter((addition) => !(addition.level === "category" && addition.ID === CID))
    }
  }

  function addItem(CID: number) {
    let newIID = Math.max(...props.catalogData.map((category) => Math.max(...category.items.map((item) => item.IID))), 0) + 1
    props.setCatalogData(prev => 
      prev.map((category) => category.CID === CID ? 
        {...category, items: [...category.items,
          {
            IID: newIID,
            name: "",
            low: 0,
            high: 0
          }]
        }
        : category
      )
    )

    additions.push({
      level: "item",
      ID: newIID
    })
  }

  function removeItem(CID: number, IID: number) { //! Needs to remove any changes from the 'changes' list
    props.setCatalogData(prev => 
      prev.map((category) => category.CID === CID ? 
        {
          ...category,
          items: category.items.filter((item) => item.IID !== IID)
        }
        : category
      )
    )
    if (additions.filter((log) => log.level === "item" && log.ID === IID).length == 0) {
      deletions.push({level: "item", ID: IID})
    } else {
      additions.filter((log) => !(log.level === "item" && log.ID === IID))
    }
  }

  // const input = document.getElementById("low,1");

  // if (input !== null) {
  //   input.addEventListener("change", InputChange)
  // }

  // function InputChange(event: Event) {
  // const input = event.target as HTMLInputElement;

  // function InputChange(event) {
  //   input.textContent = e.target.value;
  // }

  function InputChange(event: React.ChangeEvent<HTMLInputElement>) {
    let eventID: string = event.target.id
    let column: string = eventID.substring(0, eventID.indexOf(","))
    let ID: number = parseFloat(eventID.substring(eventID.indexOf(",") + 1, eventID.length))
    let value: string = event.target.value
    console.log(`${eventID} | ${column} | ${ID} | ${value}`)
    
    let alreadyLogged = false
    for (let i = 0; i < changes.length; i++) {
      if (changes[i].column === column && changes[i].ID === ID) {
        changes.map((change) => 
          change.column === column && change.ID ===ID ?
          {
            column: column,
            ID: ID,
            value: value
          }
          : change
        )
        alreadyLogged = true
        break
      }
    }
    if (!alreadyLogged) {
      changes.push({
          column: column,
          ID: ID,
          value: value
        }
      )
    }

    if (column === "category") {
      props.setCatalogData((prev) => prev.map((category) =>
        category.CID === ID ?
        {
          name: value,
          CID: ID,
          items: category.items
        }
        : category
      ))
    } else {
      let numberValue: number
      if (column !== "name") {
        numberValue = parseFloat(value)
        if (isNaN(numberValue)) {
          numberValue = 0
        }
      }
      props.setCatalogData((prev) => prev.map((category) =>
        ({
          name: category.name,
          CID: category.CID,
          items: category.items.map((item) =>
            item.IID === ID ?
            {
              IID: ID,
              name: column === "name" ? value : item.name,
              low: column === "low" ? numberValue : item.low,
              high: column === "high" ? numberValue : item.high
            }
            : item
          )
        })
      ))
    }
  }

  return (
    <div>
      {json.map((category: jsonFormat) => (<SingleCategoryTable key={category.CID} category={category} InputChange={InputChange} removeCategory={removeCategory} addItem={addItem} removeItem={removeItem}></SingleCategoryTable>))}
      <button className={`${styles.button} ${styles.small_button}`} style={{fontWeight: "bold", fontSize: "13px", position: "relative", bottom: "25px"}} onClick={addCategory}>Add Category</button>
    </div>
  )
}

function SingleCategoryTable(props: {category: jsonFormat, InputChange: (event: React.ChangeEvent<HTMLInputElement, Element>) => void, removeCategory: (CID: number) => void, addItem: (IID: number) => void, removeItem: (CID: number, IID: number) => void}) {
  let CID = props.category.CID
  let items = props.category.items
  return (
    <div style={{marginBottom: "0px", paddingBottom: "0px"}}>
      <div style={{display: "flex", flexDirection: "row"}}>
        <input style={{marginRight: "20px"}} value={props.category.name} id={"category," + CID} onChange={props.InputChange}></input>
        <button className={`${styles.button} ${styles.small_button}`} onClick={() => props.removeCategory(CID)} style={{marginRight: "10px", fontWeight: "bold", height: "22px", width: "22px", borderRadius: "100%"}}>X</button>{CID}
      </div>
      <table>
        <thead>
          <tr>
            <th key={1}>Item Name</th>
            <th key={2}>Low Value</th>
            <th key={3}>High Value</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item: jsonFormat["items"][0]) => <tr key={item.IID}>
            <td key={"name: " + item.IID}><input style={{margin: "0px", width: "150px"}} id={"name," + item.IID} value={item.name} onChange={props.InputChange}></input></td>
            <td key={"low: " + item.IID + 0.1}>$ <input style={{margin: "0px", width: "70px"}} id={"low," + item.IID} value={item.low} onChange={props.InputChange}></input></td>
            <td key={"high: " + item.IID + 0.2} style={{paddingRight: "0px"}}>$ <input style={{margin: "0px", width: "70px"}} id={"high," + item.IID} value={item.high} onChange={props.InputChange}></input></td>
            <td key={"button: " + item.IID} style={{paddingLeft: "0px"}}><button className={`${styles.button} ${styles.small_button}`} onClick={() => props.removeItem(CID, item.IID)} style={{marginRight: "10px", fontWeight: "bold", height: "22px", width: "22px", borderRadius: "100%"}}>X</button>{item.IID}</td>
          </tr>)}
          <tr><td style={{paddingLeft: "0px"}}><button className={`${styles.button} ${styles.small_button}`} onClick={() => props.addItem(CID)} style={{marginLeft: "5px", fontWeight: "bold"}}>Add Item</button></td></tr>
        </tbody>
      </table>
      <br/>
      <br/>
    </div>
  )
}  