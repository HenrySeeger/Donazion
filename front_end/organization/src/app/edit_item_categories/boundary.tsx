import React from "react";
import styles from "../page.module.css"
import { jsonFormat, trackingFormat } from "./page";

export default function CategoriesTable(props: {catalogData: jsonFormat[], setCatalogData: React.Dispatch<React.SetStateAction<jsonFormat[]>>, additions: trackingFormat[], setAdditions: React.Dispatch<React.SetStateAction<trackingFormat[]>>, deletions: trackingFormat[], setDeletions: React.Dispatch<React.SetStateAction<trackingFormat[]>>, changes: trackingFormat[], setChanges: React.Dispatch<React.SetStateAction<trackingFormat[]>>}) {
  let json: jsonFormat[] = props.catalogData
  let additions: trackingFormat[] = props.additions
  let deletions: trackingFormat[] = props.deletions
  const nextCategoryID = React.useRef(-1);
  const nextItemID = React.useRef(-1);

  function addCategory() {
    const newCID = nextCategoryID.current--;
    props.setCatalogData(prev => [
      ...prev,
      {
          name: "",
          CID: newCID,
          items: []
      }
    ])

    props.setAdditions(prev => [
      ...prev,
      {
        level: "category",
        ID: newCID
      }
    ])
  }

  function removeCategory(CID: number) {
    for (let item of json.filter((category) => category.CID === CID)[0].items) {
      if (additions.filter((addition) => addition.level === "item" && addition.ID === item.IID).length == 0) {
        props.setDeletions((deletions) => [
          ...deletions,
          {
            level: "item",
            ID: item.IID
          }
        ])
      } else {
        props.setAdditions((additions) => additions.filter((addition) => !(addition.level === "item" && addition.ID === item.IID)))
      }
      props.setChanges((changes) => changes.filter((change) => !(change.level != "category" && change.ID == item.IID)))
    }

    props.setChanges((changes) => changes.filter((change) => !(change.level == "category" && change.ID == CID)))

    props.setCatalogData(prev => 
      prev.filter((category) => category.CID !== CID)
    )

    if (additions.filter((addition) => addition.level === "category" && addition.ID === CID).length == 0) {
      props.setDeletions((deletions) => [
        ...deletions,
        {
          level: "category",
          ID: CID
        }
      ])
    } else {
      props.setAdditions((additions) => additions.filter((addition) => !(addition.level === "category" && addition.ID === CID)))
    }
  }

  function addItem(CID: number) {
    const newIID = nextItemID.current--;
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

    props.setAdditions((additions) => [
      ...additions,
      {
        level: "item",
        ID: newIID
      }
    ])
  }

  function removeItem(CID: number, IID: number) {
    props.setCatalogData(prev => 
      prev.map((category) => category.CID === CID ? 
        {
          ...category,
          items: category.items.filter((item) => item.IID !== IID)
        }
        : category
      )
    )

    if (additions.filter((additions) => additions.level === "item" && additions.ID === IID).length == 0) {
      props.setDeletions((deletions) => [
        ...deletions,
        {
          level: "item",
          ID: IID
        }
      ])
    } else {
      props.setAdditions((additions) => additions.filter((addition) => !(addition.level === "item" && addition.ID === IID)))
    }

    props.setChanges((changes) => changes.filter((change) => !(change.level != "category" && change.ID == IID)))
  }

  function InputChange(event: React.ChangeEvent<HTMLInputElement>) {
    let eventID: string = event.target.id
    let ID: number = parseFloat(eventID.substring(eventID.indexOf(",") + 1, eventID.length))
    let level: string = eventID.substring(0, eventID.indexOf(","))
    let value: string = event.target.value

    if ((level == "low" || level == "high") && (parseFloat(value) < 0 || isNaN(parseFloat(value)))) {
      value = "0"
    }

    const trackingLevel: trackingFormat["level"] =
    level === "category" ? "category" : "item";

    props.setChanges(previous => {
        const alreadyLogged = previous.some(
            change =>
                change.level === trackingLevel &&
                change.ID === ID
        );

        if (alreadyLogged) {
            return previous;
        }

        return [
            ...previous,
            {
                level: trackingLevel,
                ID: ID
            }
        ];
    });

    if (level === "category") {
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
      let numericValue = parseFloat(parseFloat(value).toFixed(2))
      props.setCatalogData((prev) => prev.map((category) =>
        ({
          name: category.name,
          CID: category.CID,
          items: category.items.map((item) =>
            item.IID === ID ?
            {
              IID: ID,
              name: level === "name" ? value : item.name,
              low: level === "low" ? numericValue : item.low,
              high: level === "high" ? numericValue : item.high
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
        <button className={`${styles.button} ${styles.small_button}`} onClick={() => props.removeCategory(CID)} style={{marginRight: "10px", fontWeight: "bold", height: "22px", width: "22px", borderRadius: "100%"}}>X</button>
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
            <td key={"low: " + item.IID + 0.1}>$ <input type="number" style={{margin: "0px", width: "70px"}} id={"low," + item.IID} value={item.low} onChange={props.InputChange}></input></td>
            <td key={"high: " + item.IID + 0.2} style={{paddingRight: "0px"}}>$ <input type="number" style={{margin: "0px", width: "70px"}} id={"high," + item.IID} value={item.high} onChange={props.InputChange}></input></td>
            <td key={"button: " + item.IID} style={{paddingLeft: "0px"}}><button className={`${styles.button} ${styles.small_button}`} onClick={() => props.removeItem(CID, item.IID)} style={{marginRight: "10px", fontWeight: "bold", height: "22px", width: "22px", borderRadius: "100%"}}>X</button></td>
          </tr>)}
          <tr><td style={{paddingLeft: "0px"}}><button className={`${styles.button} ${styles.small_button}`} onClick={() => props.addItem(CID)} style={{marginLeft: "5px", fontWeight: "bold"}}>Add Item</button></td></tr>
        </tbody>
      </table>
      <br/>
      <br/>
    </div>
  )
}  