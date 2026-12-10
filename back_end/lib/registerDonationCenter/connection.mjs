
import mysql from "mysql2/promise";
import fs from "node:fs";
import { getSecret } from "./secrets.mjs";

// Stores the database pool after it is created.
let poolPromise;

// Retrieves the password and creates the MySQL connection pool.
async function createPool() {
    const password = await getSecret("/donazion/prod/DB_PASSWORD");

    return mysql.createPool({
        host: process.env.DB_HOST,
        port: Number(process.env.DB_PORT || 3306),
        user: process.env.DB_USER,
        password,
        database: process.env.DB_NAME,

        // Verify the AWS RDS SSL certificate.
        ssl: {
            ca: fs.readFileSync(
                process.env.DB_CA_PATH || "certs/global-bundle.pem",
                "utf8"
            ),
            rejectUnauthorized: true,
        },

        // Reuse connections between database requests.
        waitForConnections: true,
        connectionLimit: 5,
        queueLimit: 0,
    });
}

// Creates the pool only once and reuses it.
async function getPool() {
    if (!poolPromise) {
        poolPromise = createPool().catch((error) => {
            poolPromise = undefined;
            throw error;
        });
    }

    return poolPromise;
}

// Provides access to the shared database connection pool.
export const pool = {
    execute: async (sql, values) => {
        const connectionPool = await getPool();
        return connectionPool.execute(sql, values);
    },

    // Allows registration to acquire and release a database
    // advisory lock using the same connection.
    getConnection: async () => {
        const connectionPool = await getPool();
        return connectionPool.getConnection();
    },
};
