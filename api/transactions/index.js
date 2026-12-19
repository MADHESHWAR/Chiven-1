import { initFirebaseAdmin } from '../_lib/firebaseAdmin.js';
import { sendOk, withAuth } from '../_lib/http.js';

export default withAuth(['GET'], async (req, res) => {
  const { db } = initFirebaseAdmin();
  const { itemId, type, startDate, endDate, search, limit = '200' } = req.query || {};
  const maxRows = Math.min(500, Math.max(1, parseInt(limit, 10) || 200));

  let query = db.collection('transactions');

  // Use composite indexes when filtering by itemId or type
  if (itemId) {
    query = query.where('itemId', '==', String(itemId)).orderBy('transactionDate', 'desc');
  } else if (type) {
    query = query.where('type', '==', String(type)).orderBy('transactionDate', 'desc');
  } else {
    query = query.orderBy('transactionDate', 'desc');
  }

  if (startDate && !search) {
    const startIso = new Date(new Date(startDate).setUTCHours(0, 0, 0, 0)).toISOString();
    query = query.where('transactionDate', '>=', startIso);
  }
  if (endDate && !search) {
    const endIso = new Date(new Date(endDate).setUTCHours(23, 59, 59, 999)).toISOString();
    query = query.where('transactionDate', '<=', endIso);
  }

  const snap = await query.limit(search ? 400 : maxRows).get();
  let rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));

  if (itemId && type) {
    rows = rows.filter((r) => (r.transactionType || r.type) === type);
  }
  if (startDate && search) {
    const startMs = new Date(startDate).setUTCHours(0, 0, 0, 0);
    rows = rows.filter((r) => new Date(r.transactionDate).getTime() >= startMs);
  }
  if (endDate && search) {
    const endMs = new Date(new Date(endDate).setUTCHours(23, 59, 59, 999));
    rows = rows.filter((r) => new Date(r.transactionDate).getTime() <= endMs);
  }
  if (search) {
    const q = String(search).trim().toLowerCase();
    rows = rows
      .filter(
        (r) =>
          (r.itemCode || '').toLowerCase().includes(q) ||
          (r.itemName || '').toLowerCase().includes(q) ||
          (r.partyName || '').toLowerCase().includes(q) ||
          (r.referenceNumber || '').toLowerCase().includes(q) ||
          (r.remarks || '').toLowerCase().includes(q) ||
          (r.id || '').toLowerCase().includes(q)
      )
      .slice(0, maxRows);
  }

  return sendOk(res, { transactions: rows });
});
