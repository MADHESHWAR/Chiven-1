import test from 'node:test';
import assert from 'node:assert/strict';
import { computeStockMovement } from '../api/_lib/stockEngine.js';
import { sanitizeExcelCell } from '../src/utils/exporters.js';

test('Section 11 Main Calculation Test: 500 + 200 - 150 + 100 + 20 - 10 = 660 kg', () => {
  const open = computeStockMovement(0, { type: 'OPENING', quantity: 500 });
  assert.equal(open.newStock, 500);

  const p1 = computeStockMovement(open.newStock, { type: 'PURCHASE', quantity: 200, unitPrice: 120.5 });
  assert.equal(p1.newStock, 700);
  assert.equal(p1.totalAmount, 24100);

  const iss = computeStockMovement(p1.newStock, { type: 'ISSUE', quantity: 150 });
  assert.equal(iss.newStock, 550);

  const p2 = computeStockMovement(iss.newStock, { type: 'PURCHASE', quantity: 100 });
  assert.equal(p2.newStock, 650);

  const ret = computeStockMovement(p2.newStock, {
    type: 'CUSTOMER_RETURN',
    quantity: 20,
    inspectionStatus: 'ACCEPTED',
    remarks: 'Inspected and usable',
  });
  assert.equal(ret.newStock, 670);

  const adj = computeStockMovement(ret.newStock, {
    type: 'ADJUSTMENT_OUT',
    quantity: 10,
    remarks: 'Moisture damage adjustment',
  });
  assert.equal(adj.previousStock, 670);
  assert.equal(adj.newStock, 660);
});

test('Section 3 Register Formula Test: 500 + 200 - 150 - 10 (QC Rej) + 20 (Acc Return) = 560 kg', () => {
  const open = computeStockMovement(0, { type: 'OPENING', quantity: 500 });
  const rcv = computeStockMovement(open.newStock, { type: 'PURCHASE', quantity: 200 });
  const iss = computeStockMovement(rcv.newStock, { type: 'ISSUE', quantity: 150 });
  const qRej = computeStockMovement(iss.newStock, {
    type: 'QUALITY_REJECTION',
    quantity: 10,
    deductFromAvailable: true,
    remarks: 'Defective cones',
  });
  assert.equal(qRej.newStock, 540);
  assert.equal(qRej.newRejectedStock, 10);

  const accRet = computeStockMovement(qRej.newStock, {
    type: 'CUSTOMER_RETURN',
    quantity: 20,
    inspectionStatus: 'ACCEPTED',
    remarks: 'Usable cones returned',
  });
  assert.equal(accRet.newStock, 560);
});

test('Pending and Rejected returned material do NOT increase Available Stock until accepted', () => {
  const start = { currentStock: 100, pendingReturnStock: 0, rejectedStock: 0 };

  // Uninspected pending return
  const pending = computeStockMovement(start, {
    type: 'CUSTOMER_RETURN',
    quantity: 25,
    inspectionStatus: 'PENDING',
    remarks: 'Returned from Spinning Hall',
  });
  assert.equal(pending.newStock, 100);
  assert.equal(pending.newPendingStock, 25);

  // Accept 15 of the 25 pending
  const accepted = computeStockMovement(
    {
      currentStock: pending.newStock,
      pendingReturnStock: pending.newPendingStock,
      rejectedStock: pending.newRejectedStock,
    },
    { type: 'RETURN_ACCEPTED', quantity: 15, remarks: 'Good cones' }
  );
  assert.equal(accepted.newStock, 115);
  assert.equal(accepted.newPendingStock, 10);

  // Reject remaining 10
  const rejected = computeStockMovement(
    {
      currentStock: accepted.newStock,
      pendingReturnStock: accepted.newPendingStock,
      rejectedStock: accepted.newRejectedStock,
    },
    { type: 'RETURN_REJECTED', quantity: 10, remarks: 'Damaged' }
  );
  assert.equal(rejected.newStock, 115);
  assert.equal(rejected.newPendingStock, 0);
  assert.equal(rejected.newRejectedStock, 10);

  // Direct REJECTED return does not touch available stock
  const directRej = computeStockMovement(start, {
    type: 'CUSTOMER_RETURN',
    quantity: 12,
    inspectionStatus: 'REJECTED',
    remarks: 'Torn cones',
  });
  assert.equal(directRej.newStock, 100);
  assert.equal(directRej.newRejectedStock, 12);
});

test('Supplier return and Quality rejection rules + negative stock prevention', () => {
  const sRet = computeStockMovement(100, { type: 'PURCHASE_RETURN', quantity: 30 });
  assert.equal(sRet.newStock, 70);

  assert.throws(() => computeStockMovement(70, { type: 'PURCHASE_RETURN', quantity: 71 }), /Insufficient stock/);
  assert.throws(() => computeStockMovement(50, { type: 'SALE', quantity: 50.001 }), /Insufficient stock/);
  assert.throws(() => computeStockMovement(50, { type: 'ISSUE', quantity: 51 }), /Insufficient stock/);
  assert.throws(
    () => computeStockMovement(5, { type: 'ADJUSTMENT_OUT', quantity: 6, remarks: 'Variance' }),
    /negative stock/
  );
});

test('Concurrency test: Starting 100 kg, two simultaneous 70 kg issues -> exactly 1 succeeds, 1 fails, final 30 kg', async () => {
  // Simulate Firestore transaction serialization / optimistic concurrency control
  const state = { currentStock: 100, pendingReturnStock: 0, rejectedStock: 0 };
  let lock = Promise.resolve();

  const runAtomicIssue = (qty) => {
    const attempt = lock.then(() => {
      const movement = computeStockMovement(state, { type: 'ISSUE', quantity: qty });
      state.currentStock = movement.newStock;
      return movement;
    });
    lock = attempt.catch(() => {});
    return attempt;
  };

  const results = await Promise.allSettled([runAtomicIssue(70), runAtomicIssue(70)]);
  const fulfilled = results.filter((r) => r.status === 'fulfilled');
  const rejected = results.filter((r) => r.status === 'rejected');

  assert.equal(fulfilled.length, 1);
  assert.equal(rejected.length, 1);
  assert.match(rejected[0].reason.message, /Insufficient stock/);
  assert.equal(state.currentStock, 30);
});

test('Decimal safety & Excel formula injection sanitization', () => {
  const res = computeStockMovement(0.1, { type: 'PURCHASE', quantity: 0.2 });
  assert.equal(res.newStock, 0.3);
  assert.equal(sanitizeExcelCell('=SUM(A1)'), "'=SUM(A1)");
  assert.equal(sanitizeExcelCell('+cmd'), "'+cmd");
  assert.equal(sanitizeExcelCell('Normal Yarn'), 'Normal Yarn');
});
