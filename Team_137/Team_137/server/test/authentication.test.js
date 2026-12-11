import test from 'node:test';
import assert from 'node:assert/strict';
import { allowRoles, requireAuth, requireSuperAdmin } from '../src/middleware/authorization.js';
import { registrationProcedure, validRole } from '../src/services/authentication.js';

function responseRecorder() {
  return {
    code: 200,
    body: null,
    status(code) { this.code = code; return this; },
    json(body) { this.body = body; return this; },
  };
}

test('unauthenticated requests are rejected', () => {
  const response = responseRecorder();
  let passed = false;
  requireAuth({ session: {} }, response, () => { passed = true; });
  assert.equal(response.code, 401);
  assert.equal(passed, false);
});

test('authenticated identity is taken from the server session', () => {
  const sessionUser = { userId: 42, role: 'customer', adminRole: null };
  const request = { session: { user: sessionUser }, body: { userId: 7, role: 'admin' } };
  const response = responseRecorder();
  let passed = false;
  requireAuth(request, response, () => { passed = true; });
  assert.equal(passed, true);
  assert.equal(request.auth, sessionUser);
  assert.notEqual(request.auth.userId, request.body.userId);
});

test('role middleware rejects a different account type', () => {
  const response = responseRecorder();
  let passed = false;
  allowRoles('rider')({ auth: { role: 'customer' } }, response, () => { passed = true; });
  assert.equal(response.code, 403);
  assert.equal(passed, false);
});

test('Super Admin middleware distinguishes admin roles', () => {
  const response = responseRecorder();
  let passed = false;
  requireSuperAdmin({ auth: { role: 'admin', adminRole: 'Zone Admin' } }, response, () => { passed = true; });
  assert.equal(response.code, 403);
  assert.equal(passed, false);

  const allowedResponse = responseRecorder();
  requireSuperAdmin({ auth: { role: 'admin', adminRole: 'Super Admin' } }, allowedResponse, () => { passed = true; });
  assert.equal(passed, true);
});

test('registration uses only the supplied customer, partner, and rider procedures', () => {
  assert.equal(registrationProcedure('customer'), 'dbo.Customer_Register');
  assert.equal(registrationProcedure('partner'), 'dbo.Partner_Register');
  assert.equal(registrationProcedure('rider'), 'dbo.Rider_Register');
  assert.equal(registrationProcedure('admin'), undefined);
});

test('login role whitelist includes admin but no arbitrary role', () => {
  for (const role of ['customer', 'partner', 'rider', 'admin']) assert.equal(validRole(role), true);
  assert.equal(validRole('superadmin'), false);
  assert.equal(validRole('__proto__'), false);
});
