import 'dotenv/config';

function required(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

export function getDatabaseConfig() {
  const portValue = process.env.SQL_PORT || '1433';
  const port = Number(portValue);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('SQL_PORT must be a valid TCP port number.');
  }

  return {
    server: required('SQL_SERVER'),
    port,
    database: required('SQL_DATABASE'),
    user: required('SQL_USER'),
    password: required('SQL_PASSWORD'),
    options: {
      encrypt: process.env.SQL_ENCRYPT === 'true',
      trustServerCertificate: process.env.SQL_TRUST_SERVER_CERTIFICATE !== 'false',
    },
    pool: { max: 10, min: 0, idleTimeoutMillis: 30000 },
  };
}
