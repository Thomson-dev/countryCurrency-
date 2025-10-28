import mysql from 'mysql2/promise';
import dotenv from 'dotenv';

dotenv.config();

/**
 * Initialize DB: ensure database exists, create a pool and return it.
 */
export async function initDb() {
  const host = process.env.DB_HOST;
  const port = process.env.DB_PORT ? Number(process.env.DB_PORT) : 3306;
  const user = process.env.DB_USER;
  const password = process.env.DB_PASSWORD;
  const dbName = process.env.DB_NAME || 'defaultdb';

  // Build conditional SSL option
  let sslOption: any = undefined;

  // If DB_SSL is explicitly set to 'true' we enable SSL.
  // Otherwise, if host looks like a managed provider (e.g. aiven) and DB_SSL !== 'false', enable SSL as well.
  const hostLooksLikeManaged = typeof host === 'string' && host.includes('aiven');
  const sslExplicitTrue = process.env.DB_SSL === 'true';
  const sslExplicitFalse = process.env.DB_SSL === 'false';
  if (sslExplicitTrue || (hostLooksLikeManaged && !sslExplicitFalse)) {
    // Default: do NOT reject unauthorized certs unless DB_SSL_REJECT explicit 'true'.
    const rejectUnauthorized = process.env.DB_SSL_REJECT === 'true';

    sslOption = {
      rejectUnauthorized
    };

    // If a CA is provided (base64-encoded PEM), pass it as a Buffer.
    if (process.env.DB_CA) {
      try {
        sslOption.ca = Buffer.from(process.env.DB_CA, 'base64');
      } catch (e) {
        // If it's not base64, fall back to raw value (string or PEM text)
        sslOption.ca = process.env.DB_CA as any;
      }
      // If a CA was provided, prefer strict validation unless explicitly disabled.
      if (process.env.DB_SSL_REJECT !== undefined) {
        sslOption.rejectUnauthorized = process.env.DB_SSL_REJECT === 'true';
      } else {
        sslOption.rejectUnauthorized = true;
      }
    }
  }

  // connection options
  const baseConnOpts: any = {
    host,
    port,
    user,
    password,
    connectTimeout: 10000,
    ...(sslOption ? { ssl: sslOption } : {})
  };

  try {
    const tmpConn = await mysql.createConnection(baseConnOpts);
    await tmpConn.query(`CREATE DATABASE IF NOT EXISTS \`${dbName}\``);
    await tmpConn.end();

    const pool = mysql.createPool({
      ...baseConnOpts,
      database: dbName,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0
    });

    const conn = await pool.getConnection();
    conn.release();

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
    if (sslOption) {
      console.log('DB SSL enabled. rejectUnauthorized=', sslOption.rejectUnauthorized);
      if (sslOption.ca) console.log('DB CA provided');
    }
    return pool;
  } catch (err: any) {
    console.error('DB connection failed:', err?.message || err, '\n', err?.stack || '');
    throw new Error(
      `Cannot connect to DB host=${host} port=${port} — check host/port, firewall, and SSL settings`
    );
  }
}
