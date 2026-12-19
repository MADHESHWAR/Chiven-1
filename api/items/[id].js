import { initFirebaseAdmin, FieldValue } from '../_lib/firebaseAdmin.js';
import { ApiError, requireWriteRole, sendOk, withAuth } from '../_lib/http.js';
import { ALLOWED_UNITS, parsePositiveDecimal } from '../_lib/stockEngine.js';

export default withAuth(['GET', 'PATCH', 'DELETE'], async (req, res, user) => {
  const { id } = req.query;
  if (!id) throw new ApiError('Item ID is required.', 400, 'VALIDATION_ERROR');

  const { db } = initFirebaseAdmin();
  const itemRef = db.collection('items').doc(String(id));
  const itemSnap = await itemRef.get();

  if (!itemSnap.exists) {
    throw new ApiError('Inventory item not found.', 404, 'ITEM_NOT_FOUND');
  }

  if (req.method === 'GET') {
    const txnSnap = await db
      .collection('transactions')
      .where('itemId', '==', itemSnap.id)
      .orderBy('transactionDate', 'desc')
      .limit(200)
      .get();
    return sendOk(res, {
      item: { id: itemSnap.id, ...itemSnap.data() },
      transactions: txnSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
    });
  }

  requireWriteRole(user);

  if (req.method === 'PATCH') {
    const body = req.body || {};
    if (
      'openingStock' in body ||
      'currentStock' in body ||
      'pendingReturnStock' in body ||
      'rejectedStock' in body
    ) {
      throw new ApiError(
        'Direct editing of stock balance fields is forbidden. Use stock transactions instead.',
        400,
        'DIRECT_BALANCE_EDIT_FORBIDDEN'
      );
    }

    const existing = itemSnap.data();
    const nextCode = body.itemCode !== undefined ? String(body.itemCode).trim() : existing.itemCode;
    const nextName = body.name !== undefined ? String(body.name).trim() : existing.name;
    const nextUnit = body.unit !== undefined ? String(body.unit).trim() : existing.unit;

    if (!nextCode) throw new ApiError('Item Code cannot be empty.', 400, 'VALIDATION_ERROR');
    if (!nextName) throw new ApiError('Item Name cannot be empty.', 400, 'VALIDATION_ERROR');
    if (!ALLOWED_UNITS.includes(nextUnit)) {
      throw new ApiError(`Invalid unit "${nextUnit}".`, 400, 'VALIDATION_ERROR');
    }

    const nextCodeLower = nextCode.toLowerCase();
    if (nextCodeLower !== existing.itemCodeLower) {
      const dup = await db.collection('items').where('itemCodeLower', '==', nextCodeLower).limit(1).get();
      if (!dup.empty && dup.docs[0].id !== itemSnap.id) {
        throw new ApiError(`Item Code "${nextCode}" already exists.`, 409, 'DUPLICATE_ITEM_CODE');
      }
    }

    const lowLimit =
      body.lowStockLimit !== undefined
        ? Number(parsePositiveDecimal(body.lowStockLimit, 'lowStockLimit', true).toFixed(4))
        : existing.lowStockLimit;

    const updates = {
      itemCode: nextCode,
      itemCodeLower: nextCodeLower,
      name: nextName,
      description: body.description !== undefined ? String(body.description).trim() : existing.description,
      category: body.category !== undefined ? String(body.category).trim() || 'General' : existing.category,
      storeRackNo:
        body.storeRackNo !== undefined ? String(body.storeRackNo).trim() : existing.storeRackNo || '',
      unit: nextUnit,
      lowStockLimit: lowLimit,
      remarks: body.remarks !== undefined ? String(body.remarks).trim() : existing.remarks,
      updatedAt: FieldValue.serverTimestamp(),
    };

    await itemRef.update(updates);
    const updatedSnap = await itemRef.get();
    return sendOk(res, { item: { id: updatedSnap.id, ...updatedSnap.data() } });
  }

  // DELETE: Safe deactivation (never destructively deletes historical records)
  const existing = itemSnap.data();
  if (Number(existing.currentStock || 0) > 0 || Number(existing.pendingReturnStock || 0) > 0) {
    throw new ApiError(
      `Cannot deactivate "${existing.itemCode}" while stock balances remain (Current: ${existing.currentStock}, Pending Return: ${
        existing.pendingReturnStock || 0
      }).`,
      400,
      'NON_ZERO_STOCK'
    );
  }

  await itemRef.update({
    isActive: false,
    updatedAt: FieldValue.serverTimestamp(),
  });

  return sendOk(res, { deactivated: true, id: itemSnap.id });
});
