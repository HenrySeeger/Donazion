import mysql from 'mysql2'

var pool = mysql.createPool({
    host: 	process.env.RDS_HOST,
    user: 	process.env.RDS_USER,
    password: process.env.RDS_PASSWORD,
    database: process.env.RDS_DATABASE
})

const getCatalogInfo = () => {
  return new Promise((resolve, reject) => {
    const query = `SELECT
                      ci.CID,
                      ci.IID,
                      ci.name,
                      ci.low,
                      ci.high
                    FROM categories c
                    LEFT JOIN category_items ci
                      ON c.CID = ci.CID
                    GROUP BY c.CID
                    ORDER BY c.CID`
    pool.query(query, (error, rows) => {
      if (error) {
        reject(new Error(error))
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
    result = await getCatalogInfo()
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