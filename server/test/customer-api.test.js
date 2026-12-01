import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { once } from 'node:events';
import customerRoutes from '../src/routes/customer.js';

test('customer API rejects unauthenticated requests before accessing customer data', async (context) => {
  const app = express();
  app.use(express.json());
  app.use('/api/customer', customerRoutes);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  context.after(() => {
    server.close();
    server.closeAllConnections();
  });

  const address = server.address();
  const root = `http://127.0.0.1:${address.port}/api/customer`;
  const profile = await fetch(`${root}/profile`);
  assert.equal(profile.status, 401);

  const forgedIdentity = await fetch(`${root}/addresses`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ customerId: 123, role: 'customer', description: 'Injected address', zoneId: 1 }),
  });
  assert.equal(forgedIdentity.status, 401);
});
