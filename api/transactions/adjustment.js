import { ApiError, requireWriteRole, sendOk, withAuth } from '../_lib/http.js';
import { executeStockTransaction } from '../_lib/stockEngine.js';

export default withAuth(['POST'], async (req, res, user) => {
  requireWriteRole(user);
  const body = req.body || {};
  const type = body.type;
  if (!['ADJUSTMENT_IN', 'ADJUSTMENT_OUT'].includes(type)) {
    throw new ApiError('Adjustment type must be ADJUSTMENT_IN or ADJUSTMENT_OUT.', 400, 'VALIDATION_ERROR');
  }

  const result = await executeStockTransaction({
    itemId: body.itemId,
    type,
    quantity: body.quantity,
    partyName: 'Internal Stock Adjustment',
    referenceNumber: body.referenceNumber || '',
    remarks: body.remarks || '',
    transactionDate: body.transactionDate || body.date,
    idempotencyKey: body.idempotencyKey,
    user,
  });

  return sendOk(res, result, result.duplicate ? 200 : 201);
});
