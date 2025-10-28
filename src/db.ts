import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
import fs from 'fs';

dotenv.config();

/**
 * Initialize DB: ensure database exists, create a pool and return it.
 * Supports optional SSL configuration via env vars:
 *  - DB_SSL=true
 *  - DB_SSL_REJECT=true|false (default true)
 *  - DB_CA (base64 encoded PEM string) to provide CA certificate when required (e.g., Aiven)
 */
export async function initDb() {
  const host = process.env.DB_HOST;
  const port = process.env.DB_PORT ? Number(process.env.DB_PORT) : 3306;
  const user = process.env.DB_USER;
  const password = process.env.DB_PASSWORD;
  const dbName = process.env.DB_NAME || 'defaultdb';

  // build conditional ssl option
  let sslOption: any = undefined;
  if (process.env.DB_SSL === 'true') {
    sslOption = {
      rejectUnauthorized: process.env.DB_SSL_REJECT !== 'false'
    };
    if (process.env.DB_CA) {
      // DB_CA expected to be base64 encoded PEM (to allow storing in env)
      try {
        sslOption.ca = Buffer.from(process.env.DB_CA, 'base64').toString();
      } catch (e) {
        // fallback: treat DB_CA as raw PEM
        sslOption.ca = process.env.DB_CA;
      }
    }
  }

  // connection options used for creation (without database) and testing
  const baseConnOpts: any = {
    host,
    port,
    user,
    password,
    connectTimeout: 10000,
    // only include ssl if configured
    ...(sslOption ? { ssl: sslOption } : {})
  };

  try {
    // create a short-lived connection to ensure database exists
    const tmpConn = await mysql.createConnection(baseConnOpts);
    await tmpConn.query(`CREATE DATABASE IF NOT EXISTS \`${dbName}\``);
    await tmpConn.end();

    // create a pool for application use (with database selected)
    const pool = mysql.createPool({
      ...baseConnOpts,
      database: dbName,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0
    });

    // quick smoke-test
    const conn = await pool.getConnection();
    conn.release();

    // ensure countries table exists
    await pool.query(`
      CREATE TABLE IF NOT EXISTS countries (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        capital VARCHAR(255),
        region VARCHAR(255),
        population BIGINT NOT NULL,
        currency_code VARCHAR(10),
        exchange_rate DECIMAL(18,6),
        estimated_gdp DECIMAL(30,6),
        flag_url TEXT,
        last_refreshed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uq_name (name)
      )
    `);

    console.log('✅ Database connected and table ready');
    return pool;
  } catch (err: any) {
    console.error('DB connection failed:', err && err.message ? err.message : err);
    throw new Error(`Cannot connect to DB host=${host} port=${port} — check host/port, firewall, credentials and SSL settings`);
  }
}

