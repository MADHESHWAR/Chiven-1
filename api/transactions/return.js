import { ApiError, requireWriteRole, sendOk, withAuth } from '../_lib/http.js';
import { executeStockTransaction } from '../_lib/stockEngine.js';

export default withAuth(['POST'], async (req, res, user) => {
  requireWriteRole(user);
  const body = req.body || {};
  const type = body.type;
  if (!['CUSTOMER_RETURN', 'PURCHASE_RETURN'].includes(type)) {
    throw new ApiError('Return type must be CUSTOMER_RETURN or PURCHASE_RETURN.', 400, 'VALIDATION_ERROR');
  }

  const reasonText = [body.reason, body.remarks].filter((s) => s && String(s).trim()).join(' — ');

  const result = await executeStockTransaction({
    itemId: body.itemId,
    type,
    quantity: body.quantity,
    partyName: body.returnedBy || body.partyName || '',
    referenceNumber: body.referenceNumber || '',
    remarks: reasonText,
    transactionDate: body.transactionDate || body.date,
    idempotencyKey: body.idempotencyKey,
    inspectionStatus: type === 'CUSTOMER_RETURN' ? body.inspectionStatus || 'PENDING' : null,
    usableConfirmed: Boolean(body.usableConfirmed),
    user,
  });

  return sendOk(res, result, result.duplicate ? 200 : 201);
});
