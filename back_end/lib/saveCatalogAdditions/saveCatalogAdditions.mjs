import mysql from 'mysql2'

var pool = mysql.createPool({
    host: 	process.env.RDS_HOST,
    user: 	process.env.RDS_USER,
    password: process.env.RDS_PASSWORD,
    database: process.env.RDS_DATABASE
})

// let query = "INSERT INTO categoryItems (list column headers) VALUES (CID, IID, name, low, high), (next entry values), etc"  the values should be entered in the orderof the columns

const addCategories = (categoriesQuery) => {
  return new Promise((resolve, reject) => {
    pool.query(`INSERT INTO categories VALUES ${categoriesQuery}`, (error, rows) => {
      if (error) {
        reject(new Error("database error: " + error.sqlMessage))
      } else {
        resolve(rows || [])
      }
    })
  })
}

const addItems = (itemsQuery) => {
  return new Promise((resolve, reject) => {
    pool.query(`INSERT INTO category_items VALUES ${itemsQuery}`, (error, rows) => {
      if (error) {
        reject(new Error("database error: " + error.sqlMessage))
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
    let categoriesQuery = ""
    let itemsQuery = ""
  
    for (let category of event.catalogData) {
      if (event.additions.filter((addition) => addition.level == "category" && addition.ID == category.CID).length > 0) {
        categoriesQuery.push(`(${category.CID}, ${category.name}), `)
      }
      for (let item of category.items) {      
        if (event.additions.filter((addition) => addition.level == "item" && addition.ID == item.IID).length > 0) {
          categoriesQuery.push(`(${item.IID}, ${category.CID}, ${item.name}, ${item.low}, ${item.high}), `)
        }
      }
    }
  
    await addCategories(categoriesQuery.substring(0, categoriesQuery.length - 2))
    await addItems(itemsQuery.substring(0, itemsQuery.length - 2))
    
    result = "Successfully added the designated categories and items."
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