import React from 'react'
import styles from "../page.module.css"

interface jsonFormat {
  name : string,
  inventoryCount : number
  inventoryValue : number
}

function range(stop: number) {
  const result: number[] = [];
  for (let i = 0; i < stop; i++) {
    result.push(i)
  }
  return result
}

export default function DonationCenterPagination(props: {donationCenters: jsonFormat[]}) {
  const donationCenters = props.donationCenters
  const [pageLen, setPageLen] = React.useState(Math.min(10, donationCenters.length))
  const [pageNum, setPageNum] = React.useState(1)

  function changePageLen(newPageLen: number): void {
    if (isNaN(newPageLen)) {
      newPageLen = 1
    }
    newPageLen = Math.max(1, newPageLen)
    newPageLen = Math.min(donationCenters.length, newPageLen)
    setPageLen(newPageLen)
    if (pageNum > donationCenters.length / newPageLen) {
      setPageNum(Math.ceil(donationCenters.length / newPageLen))
    }
  }

  function decrementPage(): void {
    if (pageNum > 1) {
      setPageNum(pageNum - 1)
    }
  }

  function incrementPage(): void {
    if (pageNum < donationCenters.length / pageLen) {
      setPageNum(pageNum + 1)
    }
  }

  return (
    <div>
      <div style={{whiteSpace: "pre", textAlign: "center"}}>
        Per page: <input type="number" value={pageLen} onChange={(e) => changePageLen(Number.parseFloat(e.target.value))} style={{marginBottom: "15px", width: "50px"}}/>
      </div>
      <table style={{fontSize: "20px"}}>
        <thead>
          <tr>
            <th style={{backgroundColor: "#333333"}}>Donation Center Name</th>
            <th style={{backgroundColor: "#333333"}}>Total Items</th>
            <th style={{backgroundColor: "#333333"}}>Total Value</th>
          </tr>
        </thead>
        <tbody style={{whiteSpace: "pre"}}>
          {donationCenters.filter((dc: jsonFormat, index: number) => pageLen * (pageNum - 1) <= index && index < pageLen * pageNum).map((dc: jsonFormat, index: number) => <tr key={index}>
              <td key={"name," + index}>{dc.name}</td>
              <td key={"inventory count," + index}>{dc.inventoryCount}</td>
              <td key={"inventory value," + index}>${dc.inventoryValue.toFixed(2)}</td>
            </tr>
          )}
          
          {pageNum != Math.ceil(donationCenters.length / pageLen) ? 
            "" : 
            range((pageLen - donationCenters.length % pageLen) % pageLen).map((val: number) => <tr key={`empty-${val}`}>
            <td key={val + 0.1}> </td>{/* This piece is fills the last page so that it has the same number of rows as all previous ones */}
          </tr>
          )}
        </tbody>
      </table>
      <br/>
      <div className={styles.flex} style={{whiteSpace: "pre", textAlign: "center"}}>
        <button className={`${styles.button} ${styles.small_button}`} style={{marginRight: "10px"}} disabled={pageNum == 1} onClick={() => setPageNum(1)}>◀◀ </button>
        <button className={`${styles.button} ${styles.small_button}`} style={{marginRight: "10px"}} disabled={pageNum == 1} onClick={decrementPage}>◀ </button>
        Page {pageNum} of {Math.ceil(donationCenters.length / pageLen)}
        <button className={`${styles.button} ${styles.small_button}`} style={{marginLeft: "10px"}} disabled={pageNum == Math.ceil(donationCenters.length / pageLen)} onClick={incrementPage}> ▶</button>
        <button className={`${styles.button} ${styles.small_button}`} style={{marginLeft: "10px"}} disabled={pageNum == Math.ceil(donationCenters.length / pageLen)} onClick={() => setPageNum(Math.ceil(donationCenters.length / pageLen))}> ▶▶</button>
      </div>
    </div>
  )
}