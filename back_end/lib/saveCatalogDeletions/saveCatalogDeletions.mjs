import mysql from 'mysql2'

var pool = mysql.createPool({
    host: 	process.env.RDS_HOST,
    user: 	process.env.RDS_USER,
    password: process.env.RDS_PASSWORD,
    database: process.env.RDS_DATABASE
})

const deleteElements = (deletion) => {
  return new Promise((resolve, reject) => {

    if (deletion.level == "item") {
      moveDonatedItemsToMiscellaneous(deletion.ID)
    }

    const query = deletion.level == "category" ? "DELETE FROM categories WHERE CID = ?" : "DELETE FROM category_items WHERE IID = ?"
    pool.query(query, [deletion.ID], (error, rows) => {
      if (error) {
        reject(new Error("Database error: " + error.sqlMessage))
      } else {
        resolve(rows || [])
      }
    })
  })
}

const moveDonatedItemsToMiscellaneous = (IID) => {
  return new Promise((resolve, reject) => {
    const query = "UPDATE donatedItems SET IID = 0 WHERE IID = ?"
    pool.query(query, [IID], (error, rows) => {
      if (error) {
        reject(new Error("Database error: " + error.sqlMessage))
      } else {
        resolve(rows || [])
      }
    })
  })
}

export const handler = async (event) => {
  let result
  let code
  
  try {
    for (let element of event.deletions) {
      await deleteElements(element)
    }
    result = "Successfully deleted the designated categories and items and reassigned the relevant donated items."
    code = 200
  } catch (error) {
    result = error
    code = 400
  }

  const response = {
    statusCode: code,
    body: JSON.stringify(result)
  }

  pool.end()
  return response
} 