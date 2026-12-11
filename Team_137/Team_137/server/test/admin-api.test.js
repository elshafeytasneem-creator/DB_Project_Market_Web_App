import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { once } from 'node:events';
import adminRoutes from '../src/routes/admin.js';

async function withAdminApi(context, user) {
  const app = express();
  app.use(express.json());
  app.use((request, _response, next) => {
    request.session = user ? { user } : {};
    next();
  });
  app.use('/api/admin', adminRoutes);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  context.after(() => {
    server.close();
    server.closeAllConnections();
  });
  return `http://127.0.0.1:${server.address().port}/api/admin`;
}

test('admin APIs reject unauthenticated and non-admin users before database access', async (context) => {
  const anonymousRoot = await withAdminApi(context, null);
  const anonymous = await fetch(`${anonymousRoot}/profile`);
  assert.equal(anonymous.status, 401);

  const customerRoot = await withAdminApi(context, { userId: 20, role: 'customer' });
  const customer = await fetch(`${customerRoot}/profile`);
  assert.equal(customer.status, 403);
});

test('Zone Admin cannot execute Super Admin endpoints or list admin assignments', async (context) => {
  const root = await withAdminApi(context, { userId: 21, role: 'admin', adminRole: 'Zone Admin' });
  const responses = await Promise.all([
    fetch(`${root}/admins`),
    fetch(`${root}/zones`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ zoneName: 'New zone', deliveryFee: 1 }) }),
    fetch(`${root}/zones/1/fee`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ deliveryFee: 1 }) }),
    fetch(`${root}/admins`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ role: 'Super Admin' }) }),
    fetch(`${root}/admins/1/zone`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ zoneId: 1 }) }),
    fetch(`${root}/businesses/1/reinstate`, { method: 'POST' }),
  ]);
  assert.deepEqual(responses.map((response) => response.status), [403, 403, 403, 403, 403, 403]);
});
