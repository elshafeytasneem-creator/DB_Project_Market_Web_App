import { createRequire } from 'node:module';
import { getDatabaseConfig } from '../config/database.js';

const require = createRequire(import.meta.url);
const sql = (process.env.SQL_AUTH || 'sql').toLowerCase() === 'windows'
  ? require('mssql/msnodesqlv8')
  : require('mssql');

let poolPromise;

export function getPool() {
  if (!poolPromise) {
    poolPromise = new sql.ConnectionPool(getDatabaseConfig()).connect().catch((error) => {
      poolPromise = undefined;
      throw error;
    });
  }
  return poolPromise;
}

export async function closePool() {
  if (!poolPromise) return;
  const pool = await poolPromise;
  poolPromise = undefined;
  await pool.close();
}

export { sql };
