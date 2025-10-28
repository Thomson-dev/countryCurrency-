import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config();

export async function initDb() {
  try {
    const db = await mysql.createConnection({
      host: process.env.DB_HOST,
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      
      port: process.env.DB_PORT ? Number(process.env.DB_PORT) : 3306,
      connectTimeout: 10000, // 10s
      // enable SSL with strict certificate validation
      ssl: {
        rejectUnauthorized: true
      }
    });

    // Use backticks around database name to avoid SQL syntax issues
    await db.query(`CREATE DATABASE IF NOT EXISTS \`${process.env.DB_NAME}\``);
    await db.query(`USE \`${process.env.DB_NAME}\``);

    await db.query(`
CREATE TABLE IF NOT EXISTS countries (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  capital VARCHAR(255),
  region VARCHAR(255),
  population BIGINT NOT NULL,
  currency_code VARCHAR(10),
  exchange_rate DECIMAL(12,4),
  estimated_gdp DECIMAL(20,2),
  flag_url TEXT,
  last_refreshed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);
`);

    console.log('✅ Database connected and table ready');
    return db;
  } catch (err: any) {
    console.error('DB connection failed:', err.message);
    throw new Error(`Cannot connect to DB host=${process.env.DB_HOST} port=${process.env.DB_PORT || 3306} — check host/port, firewall, and credentials`);
  }
}

