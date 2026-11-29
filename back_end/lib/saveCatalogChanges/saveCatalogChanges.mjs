import mysql from 'mysql2'

var pool = mysql.createPool({
    host: 	process.env.RDS_HOST,
    user: 	process.env.RDS_USER,
    password: process.env.RDS_PASSWORD,
    database: process.env.RDS_DATABASE
})

const changeCategories = (category) => {
  return new Promise((resolve, reject) => {
    let query = "UPDATE categories SET name = ? WHERE CID = ?"
    pool.query(query, [category.name, category.CID], (error, rows) => {
      if (error) {
        reject(new Error("Database error: " + error.sqlMessage))
      } else {
        resolve(rows || [])
      }
    })
  })
}

const changeItems = (item) => {
  return new Promise((resolve, reject) => {
    let query = "UPDATE category_items SET name = ? low = ? high = ? WHERE IID = ?"
    pool.query(query, [item.name, item.low, item.high, item.IID], (error, rows) => {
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
    for (let category of event.catalogData) {
      if (event.changes.filter((change) => change.level == "category" && change.ID == category.CID).length > 0) {
        changeCategories(category)
      }
      for (let item of category.items) {
        if (event.changes.filter((change) => change.level == "item" && change.ID == item.IID).length > 0) {
          changeItems(item)
        }
      }
    }
    
    result = "Successfully changed the designated categories and items."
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