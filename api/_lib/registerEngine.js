import Decimal from 'decimal.js';

Decimal.set({ precision: 20, rounding: Decimal.ROUND_HALF_UP });

/**
 * Resolves exact UTC period bounds for a month+year or full year.
 */
export function resolveRegisterPeriod(yearInput, monthInput) {
  const now = new Date();
  const year = Number(yearInput) || now.getUTCFullYear();
  const month = monthInput ? Number(monthInput) : null;

  let periodStart;
  let periodEnd;
  if (month && month >= 1 && month <= 12) {
    periodStart = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0, 0));
    periodEnd = new Date(Date.UTC(year, month, 0, 23, 59, 59, 999));
  } else {
    periodStart = new Date(Date.UTC(year, 0, 1, 0, 0, 0, 0));
    periodEnd = new Date(Date.UTC(year, 11, 31, 23, 59, 59, 999));
  }

  return { year, month, periodStart, periodEnd };
}

/**
 * Computes the signed Available Stock delta of a historical transaction,
 * supporting both newer `stockDelta` field and legacy transaction records.
 */
export function getAvailableDelta(txn) {
  if (typeof txn.stockDelta === 'number') {
    return new Decimal(txn.stockDelta);
  }
  const qty = new Decimal(txn.quantity || 0);
  const type = txn.transactionType || txn.type;
  switch (type) {
    case 'OPENING':
    case 'PURCHASE':
    case 'RETURN_ACCEPTED':
    case 'ADJUSTMENT_IN':
      return qty;
    case 'CUSTOMER_RETURN':
      return txn.inspectionStatus === 'PENDING' || txn.inspectionStatus === 'REJECTED'
        ? new Decimal(0)
        : qty;
    case 'RETURN_REJECTED':
      return new Decimal(0);
    case 'QUALITY_REJECTION':
      return txn.deductFromAvailable === false ? new Decimal(0) : qty.neg();
    case 'SALE':
    case 'ISSUE':
    case 'PURCHASE_RETURN':
    case 'ADJUSTMENT_OUT':
      return qty.neg();
    default:
      return new Decimal(0);
  }
}

/**
 * Maps a single transaction onto the exact 12-column CHIVEN SPINNING
 * STOCK MAINTENANCE REGISTER row, keeping:
 * Closing Stock = Opening Stock + Received - Issued - Quality Rejection + Accepted Returned Material
 */
export function mapTransactionToRegisterColumns(txn, item, runningBalance, sNo) {
  const opening = new Decimal(runningBalance);
  const delta = getAvailableDelta(txn);
  const closing = opening.plus(delta);
  const qty = new Decimal(txn.quantity || 0);
  const type = txn.transactionType || txn.type;

  let receivedQty = 0;
  let issuedQty = 0;
  let qualityRejectionQty = 0;
  let returnedMaterialQty = 0;
  const remarkTags = [];

  switch (type) {
    case 'OPENING':
      remarkTags.push('[Opening Stock]');
      break;
    case 'PURCHASE':
      receivedQty = Number(qty.toFixed(4));
      break;
    case 'ADJUSTMENT_IN':
      receivedQty = Number(qty.toFixed(4));
      remarkTags.push('[Adjustment In]');
      break;
    case 'ISSUE':
    case 'SALE':
      issuedQty = Number(qty.toFixed(4));
      if (type === 'SALE') remarkTags.push('[Sale]');
      break;
    case 'PURCHASE_RETURN':
      // Supplier return reduces available stock cleanly via Issued column and is labeled in Remarks
      issuedQty = Number(qty.toFixed(4));
      remarkTags.push('[Supplier Return]');
      break;
    case 'ADJUSTMENT_OUT':
      issuedQty = Number(qty.toFixed(4));
      remarkTags.push('[Adjustment Out]');
      break;
    case 'QUALITY_REJECTION':
      qualityRejectionQty = Number(qty.toFixed(4));
      if (delta.isZero()) {
        remarkTags.push('[Pre-Stock Rejection - Not Deducted from Available]');
      } else {
        remarkTags.push('[Quality Rejection]');
      }
      break;
    case 'CUSTOMER_RETURN':
      if (txn.inspectionStatus === 'PENDING') {
        returnedMaterialQty = 0;
        remarkTags.push(`[Return Pending Inspection: ${qty.toNumber()} ${item.unit}]`);
      } else if (txn.inspectionStatus === 'REJECTED') {
        returnedMaterialQty = 0;
        remarkTags.push(`[Return Rejected (Not Added to Stock): ${qty.toNumber()} ${item.unit}]`);
      } else {
        returnedMaterialQty = Number(qty.toFixed(4));
        remarkTags.push('[Accepted Return]');
      }
      break;
    case 'RETURN_ACCEPTED':
      returnedMaterialQty = Number(qty.toFixed(4));
      remarkTags.push('[Accepted Return]');
      break;
    case 'RETURN_REJECTED':
      remarkTags.push(`[Return Rejected: ${qty.toNumber()} ${item.unit}]`);
      break;
    default:
      break;
  }

  if (txn.partyName) remarkTags.push(txn.partyName);
  if (txn.referenceNumber) remarkTags.push(`Ref: ${txn.referenceNumber}`);
  if (txn.remarks) remarkTags.push(txn.remarks);

  const itemDesc = item.description ? `${item.name} (${item.description})` : item.name;

  return {
    sNo,
    id: txn.id,
    date: txn.date || txn.transactionDate,
    itemId: item.id,
    itemCode: item.itemCode,
    itemDescription: itemDesc,
    storeRackNo: item.storeRackNo || '',
    category: item.category || '',
    unit: item.unit,
    transactionType: type,
    openingStock: Number(opening.toFixed(4)),
    receivedQty,
    issuedQty,
    qualityRejectionQty,
    returnedMaterialQty,
    closingStock: Number(closing.toFixed(4)),
    remarks: remarkTags.join(' — '),
    _nextBalance: closing,
  };
}

/**
 * Reconstructs the 12-column Stock Maintenance Register from immutable transactions
 * for the requested Month/Year/StoreRack/Item/Category without ever using today's currentStock.
 */
export function buildStockMaintenanceRegister({
  items = [],
  transactions = [],
  year,
  month = null,
  storeRackNo = '',
  itemCode = '',
  category = '',
  includeZeroMovementItems = true,
}) {
  const { year: resolvedYear, month: resolvedMonth, periodStart, periodEnd } = resolveRegisterPeriod(
    year,
    month
  );

  const startMs = periodStart.getTime();
  const endMs = periodEnd.getTime();

  const matchingItems = items
    .filter((item) => {
      if (storeRackNo && (item.storeRackNo || '').toLowerCase() !== storeRackNo.trim().toLowerCase()) {
        return false;
      }
      if (itemCode && !(item.itemCode || '').toLowerCase().includes(itemCode.trim().toLowerCase())) {
        return false;
      }
      if (category && (item.category || '').toLowerCase() !== category.trim().toLowerCase()) {
        return false;
      }
      return true;
    })
    .sort((a, b) => (a.itemCode || '').localeCompare(b.itemCode || ''));

  const txnsByItem = new Map();
  for (const txn of transactions) {
    if (!txnsByItem.has(txn.itemId)) txnsByItem.set(txn.itemId, []);
    txnsByItem.get(txn.itemId).push(txn);
  }

  const rows = [];
  let sNo = 1;

  for (const item of matchingItems) {
    const itemTxns = (txnsByItem.get(item.id) || []).slice().sort((a, b) => {
      const da = new Date(a.date || a.transactionDate).getTime();
      const db = new Date(b.date || b.transactionDate).getTime();
      return da - db;
    });

    // Period opening stock = exact sum of all ledger deltas strictly before periodStart
    let runningBalance = new Decimal(0);
    const periodTxns = [];

    for (const t of itemTxns) {
      const tMs = new Date(t.date || t.transactionDate).getTime();
      if (tMs < startMs) {
        runningBalance = runningBalance.plus(getAvailableDelta(t));
      } else if (tMs <= endMs) {
        periodTxns.push(t);
      }
    }

    if (periodTxns.length > 0) {
      for (const t of periodTxns) {
        const mapped = mapTransactionToRegisterColumns(t, item, runningBalance, sNo++);
        runningBalance = mapped._nextBalance;
        const { _nextBalance, ...cleanRow } = mapped;
        rows.push(cleanRow);
      }
    } else if (includeZeroMovementItems && itemTxns.length > 0) {
      // Item existed prior to periodEnd and had no movements during the selected period
      const firstTxnMs = new Date(itemTxns[0].date || itemTxns[0].transactionDate).getTime();
      if (firstTxnMs <= endMs) {
        const bal = Number(runningBalance.toFixed(4));
        const itemDesc = item.description ? `${item.name} (${item.description})` : item.name;
        rows.push({
          sNo: sNo++,
          id: `OPEN-${item.id}`,
          date: periodStart.toISOString(),
          itemId: item.id,
          itemCode: item.itemCode,
          itemDescription: itemDesc,
          storeRackNo: item.storeRackNo || '',
          category: item.category || '',
          unit: item.unit,
          transactionType: 'BALANCE_CARRIED_FORWARD',
          openingStock: bal,
          receivedQty: 0,
          issuedQty: 0,
          qualityRejectionQty: 0,
          returnedMaterialQty: 0,
          closingStock: bal,
          remarks: 'No transactions during selected period',
        });
      }
    }
  }

  return {
    period: {
      year: resolvedYear,
      month: resolvedMonth,
      periodStart: periodStart.toISOString(),
      periodEnd: periodEnd.toISOString(),
      storeRackNo: storeRackNo || 'All',
    },
    rows,
  };
}
