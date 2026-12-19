import { requireWriteRole, sendOk, withAuth } from '../_lib/http.js';
import { executeStockTransaction } from '../_lib/stockEngine.js';

export default withAuth(['POST'], async (req, res, user) => {
  requireWriteRole(user);
  const body = req.body || {};
  const result = await executeStockTransaction({
    itemId: body.itemId,
    type: 'PURCHASE',
    quantity: body.quantity,
    unitPrice: body.unitPrice,
    partyName: body.supplierName || body.partyName || '',
    referenceNumber: body.invoiceNumber || body.referenceNumber || '',
    remarks: body.remarks || '',
    transactionDate: body.transactionDate || body.date,
    idempotencyKey: body.idempotencyKey,
    user,
  });

  return sendOk(res, result, result.duplicate ? 200 : 201);
});
