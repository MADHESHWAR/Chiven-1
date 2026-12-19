import { ApiError, requireWriteRole, sendOk, withAuth } from '../_lib/http.js';
import { executeStockTransaction } from '../_lib/stockEngine.js';

export default withAuth(['POST'], async (req, res, user) => {
  requireWriteRole(user);
  const body = req.body || {};
  const decision = String(body.decision || '').toUpperCase();
  if (!['ACCEPT', 'REJECT'].includes(decision)) {
    throw new ApiError('Decision must be ACCEPT or REJECT.', 400, 'VALIDATION_ERROR');
  }

  const type = decision === 'ACCEPT' ? 'RETURN_ACCEPTED' : 'RETURN_REJECTED';

  const result = await executeStockTransaction({
    itemId: body.itemId,
    type,
    quantity: body.quantity,
    partyName: body.partyName || '',
    referenceNumber: body.referenceNumber || '',
    referenceTransactionId: body.referenceTransactionId,
    remarks: body.remarks || (decision === 'ACCEPT' ? 'Return inspected & accepted' : ''),
    transactionDate: body.transactionDate || new Date().toISOString(),
    idempotencyKey: body.idempotencyKey,
    user,
  });

  return sendOk(res, result, result.duplicate ? 200 : 201);
});
