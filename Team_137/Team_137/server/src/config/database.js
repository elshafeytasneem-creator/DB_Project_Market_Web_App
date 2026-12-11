import 'dotenv/config';

function required(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

export function getDatabaseConfig() {
  const auth = (process.env.SQL_AUTH || 'sql').toLowerCase();
  const server = required('SQL_SERVER');
  const database = required('SQL_DATABASE');
  const pool = { max: 10, min: 0, idleTimeoutMillis: 30000 };

  if (auth === 'windows') {
    const encrypt = process.env.SQL_ENCRYPT === 'true';
    const trustServerCertificate = process.env.SQL_TRUST_SERVER_CERTIFICATE !== 'false';
    return {
      server,
      database,
      driver: 'msnodesqlv8',
      connectionString: [
        'Driver={ODBC Driver 17 for SQL Server}',
        `Server=${server}`,
        `Database=${database}`,
        'Trusted_Connection=Yes',
        `Encrypt=${encrypt ? 'Yes' : 'No'}`,
        `TrustServerCertificate=${trustServerCertificate ? 'Yes' : 'No'}`,
      ].join(';') + ';',
      options: { trustedConnection: true, encrypt, trustServerCertificate },
      pool,
    };
  }

  if (auth !== 'sql') {
    throw new Error('SQL_AUTH must be either "sql" or "windows".');
  }

  const portValue = process.env.SQL_PORT || '1433';
  const port = Number(portValue);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('SQL_PORT must be a valid TCP port number.');
  }

  return {
    server,
    port,
    database,
    user: required('SQL_USER'),
    password: required('SQL_PASSWORD'),
    options: {
      encrypt: process.env.SQL_ENCRYPT === 'true',
      trustServerCertificate: process.env.SQL_TRUST_SERVER_CERTIFICATE !== 'false',
    },
    pool,
  };
}
