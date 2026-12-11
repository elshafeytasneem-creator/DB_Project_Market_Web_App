import test from 'node:test';
import assert from 'node:assert/strict';
import { getDatabaseConfig } from '../src/config/database.js';

function withEnvironment(values, callback) {
  const previous = new Map(Object.keys(values).map((key) => [key, process.env[key]]));
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }

  try {
    return callback();
  } finally {
    for (const [key, value] of previous) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

test('Windows authentication supports LocalDB without SQL credentials or a TCP port', () => {
  const config = withEnvironment({
    SQL_AUTH: 'windows',
    SQL_SERVER: '(localdb)\\MSSQLLocalDB',
    SQL_DATABASE: 'LocalDeliveryMarketplace_Team_00',
    SQL_PORT: undefined,
    SQL_USER: undefined,
    SQL_PASSWORD: undefined,
    SQL_ENCRYPT: 'false',
    SQL_TRUST_SERVER_CERTIFICATE: 'true',
  }, getDatabaseConfig);

  assert.equal(config.driver, 'msnodesqlv8');
  assert.match(config.connectionString, /Server=\(localdb\)\\MSSQLLocalDB/);
  assert.match(config.connectionString, /Database=LocalDeliveryMarketplace_Team_00/);
  assert.match(config.connectionString, /Trusted_Connection=Yes/);
  assert.equal('user' in config, false);
  assert.equal('password' in config, false);
});

test('SQL authentication remains the default and requires SQL credentials', () => {
  withEnvironment({
    SQL_AUTH: undefined,
    SQL_SERVER: 'localhost',
    SQL_DATABASE: 'marketplace',
    SQL_PORT: undefined,
    SQL_USER: undefined,
    SQL_PASSWORD: undefined,
  }, () => {
    assert.throws(() => getDatabaseConfig(), /Missing required environment variable: SQL_USER/);
  });
});
