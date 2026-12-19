import test from 'node:test';
import assert from 'node:assert/strict';
import itemsHandler from '../api/items/index.js';
import saleHandler from '../api/transactions/sale.js';
import qualityRejectionHandler from '../api/transactions/quality-rejection.js';
import returnInspectHandler from '../api/transactions/return-inspect.js';
import registerHandler from '../api/reports/register.js';
import { requireWriteRole } from '../api/_lib/http.js';

function createMockRes() {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
    end() {
      return this;
    },
  };
  return res;
}

test('API rejects unauthenticated requests with 401 UNAUTHORIZED', async () => {
  const req = { method: 'GET', headers: {} };
  const res = createMockRes();
  await itemsHandler(req, res);
  assert.equal(res.statusCode, 401);
  assert.equal(res.body.success, false);
  assert.equal(res.body.error.code, 'UNAUTHORIZED');
});

test('API rejects disallowed HTTP methods with 405 METHOD_NOT_ALLOWED', async () => {
  const req = { method: 'GET', headers: {} };
  const res = createMockRes();
  await saleHandler(req, res);
  assert.equal(res.statusCode, 405);
  assert.equal(res.body.error.code, 'METHOD_NOT_ALLOWED');
});

test('New register, quality-rejection, and return-inspect endpoints enforce auth & methods', async () => {
  const r1 = createMockRes();
  await qualityRejectionHandler({ method: 'POST', headers: {} }, r1);
  assert.equal(r1.statusCode, 401);

  const r2 = createMockRes();
  await returnInspectHandler({ method: 'GET', headers: {} }, r2);
  assert.equal(r2.statusCode, 405);

  const r3 = createMockRes();
  await registerHandler({ method: 'GET', headers: {} }, r3);
  assert.equal(r3.statusCode, 401);
});

test('Role-based permission check blocks read-only VIEWER role from stock mutations', () => {
  assert.doesNotThrow(() => requireWriteRole({ role: 'ADMIN' }));
  assert.doesNotThrow(() => requireWriteRole({ role: 'STAFF' }));
  assert.throws(() => requireWriteRole({ role: 'VIEWER' }), /permission/);
});
