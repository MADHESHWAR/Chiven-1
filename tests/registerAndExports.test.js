import test from 'node:test';
import assert from 'node:assert/strict';
import { buildStockMaintenanceRegister } from '../api/_lib/registerEngine.js';
import { buildRegisterExcelBuffer, buildRegisterPdfDoc, REGISTER_COLUMNS } from '../src/utils/exporters.js';

test('Historical monthly register reconstructs period opening and closing balances accurately (independent of today stock)', () => {
  const items = [
    {
      id: 'i1',
      itemCode: 'YRN-40S',
      name: '40s Combed Cotton Yarn',
      description: 'Cone',
      category: 'Yarn',
      storeRackNo: 'Rack A-01',
      unit: 'Kg',
      currentStock: 9999, // Deliberately different to prove register does NOT use today's currentStock
    },
    {
      id: 'i2',
      itemCode: 'SP-01',
      name: 'Spindle Bearing',
      category: 'Spare Parts',
      storeRackNo: 'Rack B-02',
      unit: 'Nos',
      currentStock: 10,
    },
  ];

  const transactions = [
    // November opening: 500
    { id: 't1', itemId: 'i1', transactionType: 'OPENING', date: '2026-11-01T00:00:00.000Z', quantity: 500, stockDelta: 500 },
    // November purchase: +100 -> end of Nov = 600
    { id: 't2', itemId: 'i1', transactionType: 'PURCHASE', date: '2026-11-15T00:00:00.000Z', quantity: 100, stockDelta: 100 },
    // December movements
    { id: 't3', itemId: 'i1', transactionType: 'PURCHASE', date: '2026-12-02T00:00:00.000Z', quantity: 200, stockDelta: 200, partyName: 'Mill A' },
    { id: 't4', itemId: 'i1', transactionType: 'ISSUE', date: '2026-12-03T00:00:00.000Z', quantity: 150, stockDelta: -150, partyName: 'Spinning Hall' },
    { id: 't5', itemId: 'i1', transactionType: 'QUALITY_REJECTION', date: '2026-12-04T00:00:00.000Z', quantity: 10, stockDelta: -10, remarks: 'Damaged' },
    { id: 't6', itemId: 'i1', transactionType: 'CUSTOMER_RETURN', date: '2026-12-05T00:00:00.000Z', quantity: 20, stockDelta: 20, inspectionStatus: 'ACCEPTED', remarks: 'Usable' },
    // Pending return should NOT change closing stock
    { id: 't7', itemId: 'i1', transactionType: 'CUSTOMER_RETURN', date: '2026-12-06T00:00:00.000Z', quantity: 15, stockDelta: 0, inspectionStatus: 'PENDING', remarks: 'Awaiting QC' },
    // Supplier return deducts via Issued column with [Supplier Return] remark
    { id: 't8', itemId: 'i1', transactionType: 'PURCHASE_RETURN', date: '2026-12-07T00:00:00.000Z', quantity: 30, stockDelta: -30, partyName: 'Mill A' },
    // Item 2 had opening in Nov and zero movement in Dec
    { id: 't9', itemId: 'i2', transactionType: 'OPENING', date: '2026-11-10T00:00:00.000Z', quantity: 10, stockDelta: 10 },
  ];

  const decRegister = buildStockMaintenanceRegister({
    items,
    transactions,
    year: 2026,
    month: 12,
  });

  // 1 zero-movement carryover row for SP-01 + 6 Dec rows for YRN-40S (sorted by itemCode)
  assert.equal(decRegister.rows.length, 7);

  // Carryover item SP-01 in Nos unit
  assert.equal(decRegister.rows[0].itemCode, 'SP-01');
  assert.equal(decRegister.rows[0].unit, 'Nos');
  assert.equal(decRegister.rows[0].openingStock, 10);
  assert.equal(decRegister.rows[0].closingStock, 10);

  const yrnRows = decRegister.rows.filter((r) => r.itemCode === 'YRN-40S');
  assert.equal(yrnRows.length, 6);
  assert.equal(yrnRows[0].openingStock, 600);
  assert.equal(yrnRows[0].receivedQty, 200);
  assert.equal(yrnRows[0].closingStock, 800);
  assert.equal(yrnRows[1].issuedQty, 150);
  assert.equal(yrnRows[1].closingStock, 650);
  assert.equal(yrnRows[2].qualityRejectionQty, 10);
  assert.equal(yrnRows[2].closingStock, 640);
  assert.equal(yrnRows[3].returnedMaterialQty, 20);
  assert.equal(yrnRows[3].closingStock, 660);
  assert.equal(yrnRows[4].returnedMaterialQty, 0);
  assert.equal(yrnRows[4].closingStock, 660);
  assert.match(yrnRows[4].remarks, /Return Pending Inspection/);
  assert.equal(yrnRows[5].issuedQty, 30);
  assert.equal(yrnRows[5].closingStock, 630);
  assert.match(yrnRows[5].remarks, /Supplier Return/);

  // Store/Rack filter works
  const rackA = buildStockMaintenanceRegister({
    items,
    transactions,
    year: 2026,
    month: 12,
    storeRackNo: 'Rack A-01',
  });
  assert.equal(rackA.rows.length, 6);
});

test('Register preserves exact 12 columns and exports multi-page (>20 rows) PDF and Excel', async () => {
  assert.equal(REGISTER_COLUMNS.length, 12);
  assert.deepEqual(
    REGISTER_COLUMNS.map((c) => c.label),
    [
      'S.No.',
      'Date',
      'Item Code',
      'Item / Description',
      'Unit',
      'Opening Stock',
      'Received (Qty)',
      'Issued (Qty)',
      'Quality Rejection (Qty)',
      'Returned Material (Qty)',
      'Closing Stock',
      'Remarks',
    ]
  );

  // Build 35 rows (> 20 rows across multiple PDF pages)
  const manyRows = Array.from({ length: 35 }, (_, i) => ({
    sNo: i + 1,
    date: '2026-12-09T00:00:00.000Z',
    itemCode: `ITEM-${i + 1}`,
    itemDescription: `Cotton Cone Batch #${i + 1}`,
    unit: 'Kg',
    openingStock: 100 + i,
    receivedQty: 20,
    issuedQty: 10,
    qualityRejectionQty: 0,
    returnedMaterialQty: 0,
    closingStock: 110 + i,
    remarks: 'Verified store movement',
  }));

  const xlsxBuf = await buildRegisterExcelBuffer({
    rows: manyRows,
    year: 2026,
    month: 12,
    storeRackNo: 'Rack A-01',
  });
  assert.ok(Buffer.isBuffer(xlsxBuf) && xlsxBuf.length > 2000);

  const pdfDoc = await buildRegisterPdfDoc({
    rows: manyRows,
    year: 2026,
    month: 12,
    storeRackNo: 'Rack A-01',
  });
  const totalPages = pdfDoc.internal.getNumberOfPages();
  assert.ok(totalPages >= 2, `Expected multi-page PDF for 25 rows, got ${totalPages} page(s)`);
  const pdfArrayBuf = pdfDoc.output('arraybuffer');
  const header = Buffer.from(pdfArrayBuf).subarray(0, 4).toString('utf8');
  assert.equal(header, '%PDF');
});
