import { initFirebaseAdmin, FieldValue } from '../_lib/firebaseAdmin.js';
import { ApiError, requireWriteRole, sendOk, withAuth } from '../_lib/http.js';
import { ALLOWED_UNITS, parsePositiveDecimal } from '../_lib/stockEngine.js';

export default withAuth(['GET', 'POST'], async (req, res, user) => {
  const { db } = initFirebaseAdmin();

  if (req.method === 'GET') {
    const includeInactive = req.query.includeInactive === 'true';
    const q = includeInactive
      ? db.collection('items').orderBy('itemCode', 'asc')
      : db.collection('items').where('isActive', '==', true).orderBy('itemCode', 'asc');
    const snap = await q.get();
    const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    return sendOk(res, { items });
  }

  requireWriteRole(user);

  const body = req.body || {};
  const itemCode = String(body.itemCode || '').trim();
  const name = String(body.name || '').trim();
  const description = String(body.description || '').trim();
  const category = String(body.category || '').trim() || 'General';
  const storeRackNo = String(body.storeRackNo || '').trim();
  const unit = String(body.unit || '').trim();
  const remarks = String(body.remarks || '').trim();

  if (!itemCode) throw new ApiError('Item Code is required.', 400, 'VALIDATION_ERROR');
  if (!name) throw new ApiError('Item Name is required.', 400, 'VALIDATION_ERROR');
  if (!ALLOWED_UNITS.includes(unit)) {
    throw new ApiError(`Invalid unit "${unit}". Allowed: ${ALLOWED_UNITS.join(', ')}.`, 400, 'VALIDATION_ERROR');
  }

  const openingDec = parsePositiveDecimal(body.openingStock ?? 0, 'openingStock', true);
  const lowLimitDec = parsePositiveDecimal(body.lowStockLimit ?? 0, 'lowStockLimit', true);
  const openingStock = Number(openingDec.toFixed(4));
  const lowStockLimit = Number(lowLimitDec.toFixed(4));
  const itemCodeLower = itemCode.toLowerCase();

  const openingDate = body.openingDate ? new Date(body.openingDate) : new Date();
  if (Number.isNaN(openingDate.getTime())) {
    throw new ApiError('Invalid opening stock date.', 400, 'INVALID_DATE');
  }

  const dupSnap = await db.collection('items').where('itemCodeLower', '==', itemCodeLower).limit(1).get();
  if (!dupSnap.empty) {
    throw new ApiError(`Item Code "${itemCode}" already exists.`, 409, 'DUPLICATE_ITEM_CODE');
  }

  const itemRef = db.collection('items').doc();
  const txnRef = db.collection('transactions').doc();
  const isoDate = openingDate.toISOString();

  await db.runTransaction(async (tx) => {
    const recheck = await tx.get(db.collection('items').where('itemCodeLower', '==', itemCodeLower).limit(1));
    if (!recheck.empty) {
      throw new ApiError(`Item Code "${itemCode}" already exists.`, 409, 'DUPLICATE_ITEM_CODE');
    }

    const itemPayload = {
      id: itemRef.id,
      itemCode,
      itemCodeLower,
      name,
      description,
      category,
      storeRackNo,
      unit,
      openingStock,
      currentStock: openingStock,
      pendingReturnStock: 0,
      rejectedStock: 0,
      lowStockLimit,
      remarks,
      isActive: true,
      createdBy: user.uid,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    };

    const openingTxn = {
      id: txnRef.id,
      itemId: itemRef.id,
      itemCode,
      itemName: name,
      storeRackNo,
      type: 'OPENING',
      transactionType: 'OPENING',
      date: isoDate,
      transactionDate: isoDate,
      quantity: openingStock,
      stockDelta: openingStock,
      pendingDelta: 0,
      rejectedDelta: 0,
      previousStock: 0,
      newStock: openingStock,
      unit,
      unitPrice: null,
      totalAmount: null,
      partyName: '',
      referenceNumber: `OPN-${itemCode}`,
      remarks: remarks ? `Opening Stock: ${remarks}` : 'Initial Opening Stock',
      inspectionStatus: null,
      createdBy: user.uid,
      createdByName: user.name,
      createdAt: FieldValue.serverTimestamp(),
    };

    tx.set(itemRef, itemPayload);
    tx.set(txnRef, openingTxn);
  });

  const createdSnap = await itemRef.get();
  return sendOk(res, { item: { id: createdSnap.id, ...createdSnap.data() } }, 201);
});
