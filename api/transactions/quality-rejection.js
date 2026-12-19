import { requireWriteRole, sendOk, withAuth } from '../_lib/http.js';
import { executeStockTransaction } from '../_lib/stockEngine.js';

export default withAuth(['POST'], async (req, res, user) => {
  requireWriteRole(user);
  const body = req.body || {};
  const combinedRemarks = [body.reason, body.remarks].filter((s) => s && String(s).trim()).join(' — ');

  const result = await executeStockTransaction({
    itemId: body.itemId,
    type: 'QUALITY_REJECTION',
    quantity: body.quantity,
    partyName: body.partyName || '',
    referenceNumber: body.referenceNumber || '',
    referenceTransactionId: body.referenceTransactionId || '',
    remarks: combinedRemarks,
    transactionDate: body.transactionDate || body.date,
    idempotencyKey: body.idempotencyKey,
    deductFromAvailable: body.deductFromAvailable !== false,
    user,
  });

  return sendOk(res, result, result.duplicate ? 200 : 201);
});
