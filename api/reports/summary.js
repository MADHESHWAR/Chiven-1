import Decimal from 'decimal.js';
import { initFirebaseAdmin } from '../_lib/firebaseAdmin.js';
import { sendOk, withAuth } from '../_lib/http.js';
import { buildStockMaintenanceRegister } from '../_lib/registerEngine.js';

function addUnitTotal(map, unit, amount) {
  const key = unit || 'Unit';
  const prev = map.get(key) || new Decimal(0);
  map.set(key, prev.plus(new Decimal(amount || 0)));
}

function mapToList(map) {
  return Array.from(map.entries())
    .map(([unit, total]) => ({ unit, total: Number(total.toFixed(4)) }))
    .sort((a, b) => a.unit.localeCompare(b.unit));
}

export default withAuth(['GET'], async (req, res) => {
  const { db } = initFirebaseAdmin();
  const {
    reportType = 'dashboard',
    startDate,
    endDate,
    year,
    month,
    itemId,
    storeRackNo = '',
    category = '',
    unit = '',
  } = req.query || {};

  // Fast path 1: Item-only reports (no transaction reads needed)
  if (reportType === 'current-stock' || reportType === 'inventory' || reportType === 'low-stock') {
    const itemsSnap = await db.collection('items').where('isActive', '==', true).orderBy('itemCode', 'asc').get();
    const items = itemsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    if (reportType === 'low-stock') {
      const rows = items.filter((i) => {
        const lim = new Decimal(i.lowStockLimit || 0);
        return lim.gt(0) && new Decimal(i.currentStock || 0).lte(lim);
      });
      return sendOk(res, { rows });
    }
    return sendOk(res, { rows: items });
  }

  // Fast path 2: Register reports (needs items + transactions)
  if (reportType === 'monthly-register' || reportType === 'yearly-register') {
    const [itemsSnap, txnsSnap] = await Promise.all([
      db.collection('items').orderBy('itemCode', 'asc').get(),
      db.collection('transactions').orderBy('transactionDate', 'asc').get(),
    ]);
    const allItems = itemsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    const allTxns = txnsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    const reg = buildStockMaintenanceRegister({
      items: allItems,
      transactions: allTxns,
      year,
      month: reportType === 'monthly-register' ? month : null,
      storeRackNo,
      category,
      includeZeroMovementItems: true,
    });
    return sendOk(res, { rows: reg.rows, period: reg.period });
  }

  // Fast path 3: Dashboard (bounded to active items + last 6 months transactions)
  if (reportType === 'dashboard') {
    const now = new Date();
    const sixMonthsAgo = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1)).toISOString();

    const [itemsSnap, recentTxnsSnap, customerReturnsSnap] = await Promise.all([
      db.collection('items').where('isActive', '==', true).orderBy('itemCode', 'asc').get(),
      db
        .collection('transactions')
        .where('transactionDate', '>=', sixMonthsAgo)
        .orderBy('transactionDate', 'desc')
        .get(),
      db
        .collection('transactions')
        .where('type', '==', 'CUSTOMER_RETURN')
        .orderBy('transactionDate', 'desc')
        .limit(100)
        .get(),
    ]);

    const items = itemsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    const allTxns = recentTxnsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));

    const availableByUnit = new Map();
    const todayReceivedByUnit = new Map();
    const todayIssuedByUnit = new Map();
    const rejectedByUnit = new Map();
    const pendingReturnByUnit = new Map();
    const lowStockItems = [];

    const todayStr = new Date().toISOString().slice(0, 10);
    let rejectionTxnCount = 0;

    for (const item of items) {
      addUnitTotal(availableByUnit, item.unit, item.currentStock);
      if (Number(item.rejectedStock || 0) > 0) {
        addUnitTotal(rejectedByUnit, item.unit, item.rejectedStock);
      }
      if (Number(item.pendingReturnStock || 0) > 0) {
        addUnitTotal(pendingReturnByUnit, item.unit, item.pendingReturnStock);
      }
      const curr = new Decimal(item.currentStock || 0);
      const lim = new Decimal(item.lowStockLimit || 0);
      if (lim.gt(0) && curr.lte(lim)) {
        lowStockItems.push(item);
      }
    }

    const pendingInspectionsCount = customerReturnsSnap.docs.filter(
      (d) => d.data().inspectionStatus === 'PENDING'
    ).length;

    const months = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
      const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleString('en-US', { month: 'short', year: '2-digit', timeZone: 'UTC' });
      months.push({
        key,
        label,
        purchases: new Decimal(0),
        sales: new Decimal(0),
        issues: new Decimal(0),
        inflow: new Decimal(0),
        outflow: new Decimal(0),
      });
    }
    const monthMap = new Map(months.map((m) => [m.key, m]));

    for (const t of allTxns) {
      const tType = t.transactionType || t.type;
      const tDateStr = String(t.date || t.transactionDate || '').slice(0, 10);

      if (tType === 'QUALITY_REJECTION' || tType === 'RETURN_REJECTED') {
        rejectionTxnCount += 1;
      }

      if (tDateStr === todayStr) {
        if (tType === 'PURCHASE') {
          addUnitTotal(todayReceivedByUnit, t.unit, t.quantity);
        } else if (tType === 'ISSUE' || tType === 'SALE') {
          addUnitTotal(todayIssuedByUnit, t.unit, t.quantity);
        }
      }

      if (unit && (t.unit || '').toLowerCase() !== String(unit).toLowerCase()) continue;
      const dt = new Date(t.date || t.transactionDate);
      const mKey = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
      const b = monthMap.get(mKey);
      if (!b) continue;
      const q = new Decimal(t.quantity || 0);

      if (tType === 'PURCHASE') {
        b.purchases = b.purchases.plus(q);
        b.inflow = b.inflow.plus(q);
      } else if (tType === 'SALE') {
        b.sales = b.sales.plus(q);
        b.outflow = b.outflow.plus(q);
      } else if (tType === 'ISSUE') {
        b.issues = b.issues.plus(q);
        b.outflow = b.outflow.plus(q);
      } else if (
        tType === 'RETURN_ACCEPTED' ||
        tType === 'ADJUSTMENT_IN' ||
        (tType === 'CUSTOMER_RETURN' && t.inspectionStatus === 'ACCEPTED')
      ) {
        b.inflow = b.inflow.plus(q);
      } else if (
        tType === 'PURCHASE_RETURN' ||
        tType === 'ADJUSTMENT_OUT' ||
        (tType === 'QUALITY_REJECTION' && t.deductFromAvailable !== false)
      ) {
        b.outflow = b.outflow.plus(q);
      }
    }

    return sendOk(res, {
      kpis: {
        totalItems: items.length,
        lowStockCount: lowStockItems.length,
        pendingInspectionsCount,
        rejectionTxnCount,
        availableByUnit: mapToList(availableByUnit),
        todayReceivedByUnit: mapToList(todayReceivedByUnit),
        todayIssuedByUnit: mapToList(todayIssuedByUnit),
        pendingReturnByUnit: mapToList(pendingReturnByUnit),
        rejectedByUnit: mapToList(rejectedByUnit),
      },
      lowStockItems: lowStockItems.slice(0, 15),
      recentTransactions: allTxns.slice(0, 10),
      charts: months.map((m) => ({
        label: m.label,
        purchases: Number(m.purchases.toFixed(3)),
        sales: Number(m.sales.toFixed(3)),
        issues: Number(m.issues.toFixed(3)),
        inflow: Number(m.inflow.toFixed(3)),
        outflow: Number(m.outflow.toFixed(3)),
      })),
    });
  }

  // Fast path 4: Transaction-based reports (no items read needed!)
  let txnQuery = db.collection('transactions');
  const singleTypeMap = {
    received: 'PURCHASE',
    purchases: 'PURCHASE',
    'supplier-return': 'PURCHASE_RETURN',
  };

  if (itemId) {
    txnQuery = txnQuery.where('itemId', '==', String(itemId)).orderBy('transactionDate', 'desc');
  } else if (singleTypeMap[reportType]) {
    txnQuery = txnQuery.where('type', '==', singleTypeMap[reportType]).orderBy('transactionDate', 'desc');
  } else {
    txnQuery = txnQuery.orderBy('transactionDate', 'desc');
  }

  if (startDate) {
    const startIso = new Date(new Date(startDate).setUTCHours(0, 0, 0, 0)).toISOString();
    txnQuery = txnQuery.where('transactionDate', '>=', startIso);
  }
  if (endDate) {
    const endIso = new Date(new Date(endDate).setUTCHours(23, 59, 59, 999)).toISOString();
    txnQuery = txnQuery.where('transactionDate', '<=', endIso);
  }

  const txnsSnap = await txnQuery.limit(500).get();
  let filteredTxns = txnsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));

  if (unit) {
    filteredTxns = filteredTxns.filter((t) => (t.unit || '').toLowerCase() === String(unit).toLowerCase());
  }

  if (reportType === 'issued') {
    return sendOk(res, {
      rows: filteredTxns.filter((t) => ['ISSUE', 'SALE'].includes(t.transactionType || t.type)),
    });
  }
  if (reportType === 'quality-rejection') {
    return sendOk(res, {
      rows: filteredTxns.filter(
        (t) =>
          ['QUALITY_REJECTION', 'RETURN_REJECTED'].includes(t.transactionType || t.type) ||
          (t.transactionType === 'CUSTOMER_RETURN' && t.inspectionStatus === 'REJECTED')
      ),
    });
  }
  if (reportType === 'returned-material') {
    return sendOk(res, {
      rows: filteredTxns.filter((t) =>
        ['CUSTOMER_RETURN', 'RETURN_ACCEPTED', 'RETURN_REJECTED'].includes(t.transactionType || t.type)
      ),
    });
  }

  return sendOk(res, { rows: filteredTxns });
});
