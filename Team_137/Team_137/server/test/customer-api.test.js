import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { once } from 'node:events';
import customerRoutes from '../src/routes/customer.js';
import partnerRoutes from '../src/routes/partner.js';
import riderRoutes from '../src/routes/rider.js';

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

test('partner and rider APIs reject unauthenticated requests before database access', async (context) => {
  const app = express();
  app.use('/api/partner', partnerRoutes);
  app.use('/api/rider', riderRoutes);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  context.after(() => {
    server.close();
    server.closeAllConnections();
  });

  const root = `http://127.0.0.1:${server.address().port}/api`;
  const responses = await Promise.all([
    fetch(`${root}/partner/business`),
    fetch(`${root}/partner/products`),
    fetch(`${root}/partner/reports/feedback`),
    fetch(`${root}/rider/profile`),
    fetch(`${root}/rider/deliveries`),
    fetch(`${root}/rider/performance`),
  ]);
  assert.deepEqual(responses.map((response) => response.status), [401, 401, 401, 401, 401, 401]);
});
