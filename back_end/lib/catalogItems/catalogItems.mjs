import mysql from 'mysql2'

var pool = mysql.createPool({
    host: 	process.env.RDS_HOST,
    user: 	process.env.RDS_USER,
    password: process.env.RDS_PASSWORD,
    database: process.env.RDS_DATABASE
})

const getCategories = () => {
  return new Promise((resolve, reject) => {
    const query = `SELECT * FROM categories`
    pool.query(query, (error, rows) => {
      if (error) {
        reject(new Error(error))
      } else {
        resolve(rows || [])
      }
    })
  })
}

const getCategoryItems = () => {
  return new Promise((resolve, reject) => {
    const query = `SELECT * FROM category_items`
    pool.query(query, (error, rows) => {
      if (error) {
        reject(new Error(error))
      } else {
        resolve(rows || [])
      }
    })
  })
}

export const handler = async () => {
  let result
  let code
  
  try {
    const categories = await getCategories()
    const items = await getCategoryItems()

    result = categories.map((category) => ({
      CID: category.CID,
      name: category.name,
      items: items
        .filter((item) => item.CID === category.CID)
        .map((item) => ({
          IID: item.IID,
          name: item.name,
          low: item.low,
          high: item.high
        }))
    }))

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