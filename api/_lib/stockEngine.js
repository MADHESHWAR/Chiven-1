import Decimal from 'decimal.js';
import { initFirebaseAdmin, FieldValue } from './firebaseAdmin.js';
import { ApiError } from './http.js';

Decimal.set({ precision: 20, rounding: Decimal.ROUND_HALF_UP });

export const ALLOWED_UNITS = [
  'Kg',
  'Gram',
  'Nos',
  'Piece',
  'Box',
  'Bag',
  'Roll',
  'Metre',
  'Litre',
  'Set',
  'Cone',
  'Pack',
];

export const TRANSACTION_TYPES = [
  'OPENING',
  'PURCHASE',
  'SALE',
  'ISSUE',
  'CUSTOMER_RETURN',
  'RETURN_ACCEPTED',
  'RETURN_REJECTED',
  'QUALITY_REJECTION',
  'PURCHASE_RETURN',
  'ADJUSTMENT_IN',
  'ADJUSTMENT_OUT',
];

export function parsePositiveDecimal(value, fieldName = 'quantity', allowZero = false) {
  if (value === null || value === undefined || value === '') {
    throw new ApiError(`${fieldName} is required.`, 400, 'VALIDATION_ERROR');
  }
  let d;
  try {
    d = new Decimal(String(value).trim());
  } catch {
    throw new ApiError(`${fieldName} must be a valid number.`, 400, 'VALIDATION_ERROR');
  }
  if (!d.isFinite()) {
    throw new ApiError(`${fieldName} must be a finite number.`, 400, 'VALIDATION_ERROR');
  }
  if (allowZero ? d.lt(0) : d.lte(0)) {
    throw new ApiError(
      allowZero ? `${fieldName} cannot be negative.` : `${fieldName} must be greater than zero.`,
      400,
      'INVALID_QUANTITY'
    );
  }
  return d;
}

/**
 * Pure, decimal-safe stock accounting computation.
 * Register formula for Available Stock:
 * Closing = Opening + Received - Issued - Quality Rejection (from available) + Accepted Returned Material
 */
export function computeStockMovement(currentBalances, params) {
  const balances =
    typeof currentBalances === 'number' || typeof currentBalances === 'string'
      ? { currentStock: currentBalances, pendingReturnStock: 0, rejectedStock: 0 }
      : {
          currentStock: currentBalances?.currentStock ?? 0,
          pendingReturnStock: currentBalances?.pendingReturnStock ?? 0,
          rejectedStock: currentBalances?.rejectedStock ?? 0,
        };

  const prevAvailable = new Decimal(balances.currentStock);
  const prevPending = new Decimal(balances.pendingReturnStock);
  const prevRejected = new Decimal(balances.rejectedStock);

  const {
    type,
    quantity,
    unitPrice = null,
    inspectionStatus = null,
    usableConfirmed = false,
    deductFromAvailable = true,
    remarks = '',
  } = params;

  if (!TRANSACTION_TYPES.includes(type)) {
    throw new ApiError(`Invalid transaction type: ${type}`, 400, 'INVALID_TRANSACTION_TYPE');
  }

  const qty = parsePositiveDecimal(quantity, 'quantity', type === 'OPENING');

  let availableDelta = new Decimal(0);
  let pendingDelta = new Decimal(0);
  let rejectedDelta = new Decimal(0);
  let resolvedInspectionStatus = inspectionStatus || null;

  switch (type) {
    case 'OPENING':
    case 'PURCHASE':
      availableDelta = qty;
      break;

    case 'CUSTOMER_RETURN': {
      // Normalize legacy usableConfirmed flag or explicit inspectionStatus
      const status = resolvedInspectionStatus
        ? String(resolvedInspectionStatus).toUpperCase()
        : usableConfirmed
        ? 'ACCEPTED'
        : 'PENDING';

      if (!['PENDING', 'ACCEPTED', 'REJECTED'].includes(status)) {
        throw new ApiError('Inspection status must be PENDING, ACCEPTED, or REJECTED.', 400, 'INVALID_STATUS');
      }
      if (!remarks || String(remarks).trim().length < 2) {
        throw new ApiError('Return reason is required for returned material.', 400, 'REASON_REQUIRED');
      }
      resolvedInspectionStatus = status;

      if (status === 'ACCEPTED') {
        availableDelta = qty;
      } else if (status === 'PENDING') {
        // Uninspected returned material must NOT increase available stock
        pendingDelta = qty;
      } else if (status === 'REJECTED') {
        // Rejected returned material must NOT increase available stock
        rejectedDelta = qty;
      }
      break;
    }

    case 'RETURN_ACCEPTED': {
      if (qty.gt(prevPending)) {
        throw new ApiError(
          `Cannot accept ${qty.toNumber()}: only ${prevPending.toNumber()} is pending inspection.`,
          400,
          'INSUFFICIENT_PENDING_RETURN'
        );
      }
      resolvedInspectionStatus = 'ACCEPTED';
      pendingDelta = qty.neg();
      availableDelta = qty;
      break;
    }

    case 'RETURN_REJECTED': {
      if (qty.gt(prevPending)) {
        throw new ApiError(
          `Cannot reject ${qty.toNumber()}: only ${prevPending.toNumber()} is pending inspection.`,
          400,
          'INSUFFICIENT_PENDING_RETURN'
        );
      }
      if (!remarks || String(remarks).trim().length < 2) {
        throw new ApiError('Rejection reason is required.', 400, 'REASON_REQUIRED');
      }
      resolvedInspectionStatus = 'REJECTED';
      pendingDelta = qty.neg();
      rejectedDelta = qty;
      break;
    }

    case 'QUALITY_REJECTION': {
      if (!remarks || String(remarks).trim().length < 2) {
        throw new ApiError('Quality rejection reason is required.', 400, 'REASON_REQUIRED');
      }
      resolvedInspectionStatus = 'REJECTED';
      if (deductFromAvailable) {
        if (qty.gt(prevAvailable)) {
          throw new ApiError(
            `Insufficient available stock for quality rejection. Available: ${prevAvailable.toNumber()}, Requested: ${qty.toNumber()}`,
            400,
            'INSUFFICIENT_STOCK'
          );
        }
        availableDelta = qty.neg();
      }
      rejectedDelta = qty;
      break;
    }

    case 'ADJUSTMENT_IN':
      if (!remarks || String(remarks).trim().length < 3) {
        throw new ApiError('An explanation is required for stock adjustment.', 400, 'REASON_REQUIRED');
      }
      availableDelta = qty;
      break;

    case 'SALE':
    case 'ISSUE':
    case 'PURCHASE_RETURN':
      if (qty.gt(prevAvailable)) {
        throw new ApiError(
          `Insufficient stock. Available: ${prevAvailable.toNumber()}, Requested: ${qty.toNumber()}`,
          400,
          'INSUFFICIENT_STOCK'
        );
      }
      availableDelta = qty.neg();
      break;

    case 'ADJUSTMENT_OUT':
      if (!remarks || String(remarks).trim().length < 3) {
        throw new ApiError('An explanation is required for stock adjustment.', 400, 'REASON_REQUIRED');
      }
      if (qty.gt(prevAvailable)) {
        throw new ApiError(
          `Adjustment cannot result in negative stock. Available: ${prevAvailable.toNumber()}, Requested deduction: ${qty.toNumber()}`,
          400,
          'INSUFFICIENT_STOCK'
        );
      }
      availableDelta = qty.neg();
      break;

    default:
      throw new ApiError(`Unsupported transaction type: ${type}`, 400, 'INVALID_TRANSACTION_TYPE');
  }

  const nextAvailable = prevAvailable.plus(availableDelta);
  const nextPending = prevPending.plus(pendingDelta);
  const nextRejected = prevRejected.plus(rejectedDelta);

  if (nextAvailable.lt(0) || nextPending.lt(0) || nextRejected.lt(0)) {
    throw new ApiError('Stock balance cannot become negative.', 400, 'NEGATIVE_STOCK_PREVENTED');
  }

  let parsedUnitPrice = null;
  let totalAmount = null;
  if (unitPrice !== null && unitPrice !== undefined && unitPrice !== '') {
    const up = parsePositiveDecimal(unitPrice, 'unitPrice', true);
    parsedUnitPrice = Number(up.toFixed(4));
    totalAmount = Number(qty.times(up).toFixed(2));
  }

  return {
    quantity: Number(qty.toFixed(4)),
    stockDelta: Number(availableDelta.toFixed(4)),
    pendingDelta: Number(pendingDelta.toFixed(4)),
    rejectedDelta: Number(rejectedDelta.toFixed(4)),
    previousStock: Number(prevAvailable.toFixed(4)),
    newStock: Number(nextAvailable.toFixed(4)),
    previousPendingStock: Number(prevPending.toFixed(4)),
    newPendingStock: Number(nextPending.toFixed(4)),
    previousRejectedStock: Number(prevRejected.toFixed(4)),
    newRejectedStock: Number(nextRejected.toFixed(4)),
    inspectionStatus: resolvedInspectionStatus,
    unitPrice: parsedUnitPrice,
    totalAmount,
  };
}

export async function executeStockTransaction({
  itemId,
  type,
  quantity,
  unitPrice = null,
  partyName = '',
  referenceNumber = '',
  referenceTransactionId = '',
  remarks = '',
  transactionDate,
  idempotencyKey = '',
  inspectionStatus = null,
  usableConfirmed = false,
  deductFromAvailable = true,
  user,
}) {
  if (!itemId) {
    throw new ApiError('Item is required.', 400, 'VALIDATION_ERROR');
  }
  const cleanKey = idempotencyKey ? String(idempotencyKey).trim() : '';
  if (!cleanKey) {
    throw new ApiError('Idempotency key is required to prevent duplicate submissions.', 400, 'IDEMPOTENCY_REQUIRED');
  }

  const parsedDate = transactionDate ? new Date(transactionDate) : new Date();
  if (Number.isNaN(parsedDate.getTime())) {
    throw new ApiError('Invalid transaction date.', 400, 'INVALID_DATE');
  }

  const { db } = initFirebaseAdmin();
  const itemRef = db.collection('items').doc(String(itemId));
  const idempRef = db.collection('idempotencyKeys').doc(cleanKey);
  const txnRef = db.collection('transactions').doc();

  return db.runTransaction(async (tx) => {
    const idempSnap = await tx.get(idempRef);
    if (idempSnap.exists) {
      const existingData = idempSnap.data();
      const existingTxnSnap = await tx.get(db.collection('transactions').doc(existingData.transactionId));
      return {
        duplicate: true,
        transaction: existingTxnSnap.exists ? { id: existingTxnSnap.id, ...existingTxnSnap.data() } : null,
      };
    }

    const itemSnap = await tx.get(itemRef);
    if (!itemSnap.exists) {
      throw new ApiError('Inventory item not found.', 404, 'ITEM_NOT_FOUND');
    }

    const item = itemSnap.data();
    if (!item.isActive) {
      throw new ApiError(`Item "${item.itemCode}" is inactive and cannot accept transactions.`, 400, 'ITEM_INACTIVE');
    }

    // Check referenced transaction for double-rejection or double-inspection protection
    let refTxnRef = null;
    let refTxnData = null;
    if (referenceTransactionId) {
      refTxnRef = db.collection('transactions').doc(String(referenceTransactionId));
      const refSnap = await tx.get(refTxnRef);
      if (!refSnap.exists) {
        throw new ApiError('Referenced transaction was not found.', 404, 'REF_TXN_NOT_FOUND');
      }
      refTxnData = refSnap.data();
      if (refTxnData.itemId !== itemSnap.id) {
        throw new ApiError('Referenced transaction belongs to a different item.', 400, 'ITEM_MISMATCH');
      }
    }

    const movement = computeStockMovement(
      {
        currentStock: item.currentStock || 0,
        pendingReturnStock: item.pendingReturnStock || 0,
        rejectedStock: item.rejectedStock || 0,
      },
      {
        type,
        quantity,
        unitPrice,
        inspectionStatus,
        usableConfirmed,
        deductFromAvailable,
        remarks,
      }
    );

    if (type === 'QUALITY_REJECTION' && refTxnData) {
      const maxRejectable = new Decimal(refTxnData.quantity || 0);
      const alreadyRejected = new Decimal(refTxnData.rejectedQuantityTotal || 0);
      const reqQty = new Decimal(movement.quantity);
      if (alreadyRejected.plus(reqQty).gt(maxRejectable)) {
        throw new ApiError(
          `Cannot reject ${reqQty.toNumber()} ${item.unit}: only ${maxRejectable
            .minus(alreadyRejected)
            .toNumber()} remaining unrejected on receipt ${refTxnData.referenceNumber || refTxnRef.id}.`,
          400,
          'DOUBLE_REJECTION_PREVENTED'
        );
      }
      tx.update(refTxnRef, {
        rejectedQuantityTotal: Number(alreadyRejected.plus(reqQty).toFixed(4)),
      });
    }

    if ((type === 'RETURN_ACCEPTED' || type === 'RETURN_REJECTED') && refTxnData) {
      if (refTxnData.type !== 'CUSTOMER_RETURN' || refTxnData.inspectionStatus !== 'PENDING') {
        throw new ApiError('Only PENDING returned material records can be inspected.', 400, 'ALREADY_INSPECTED');
      }
      const remaining = new Decimal(
        refTxnData.pendingRemainingQty !== undefined ? refTxnData.pendingRemainingQty : refTxnData.quantity
      );
      const reqQty = new Decimal(movement.quantity);
      if (reqQty.gt(remaining)) {
        throw new ApiError(
          `Inspection quantity (${reqQty.toNumber()}) exceeds remaining pending quantity (${remaining.toNumber()}).`,
          400,
          'EXCEEDS_PENDING_QUANTITY'
        );
      }
      const nextRemaining = remaining.minus(reqQty);
      tx.update(refTxnRef, {
        pendingRemainingQty: Number(nextRemaining.toFixed(4)),
        inspectionStatus: nextRemaining.isZero()
          ? type === 'RETURN_ACCEPTED'
            ? 'ACCEPTED'
            : 'REJECTED'
          : 'PENDING',
      });
    }

    const isoDate = parsedDate.toISOString();
    const txnData = {
      id: txnRef.id,
      itemId: itemSnap.id,
      itemCode: item.itemCode,
      itemName: item.name,
      storeRackNo: item.storeRackNo || '',
      type,
      transactionType: type,
      date: isoDate,
      transactionDate: isoDate,
      quantity: movement.quantity,
      stockDelta: movement.stockDelta,
      pendingDelta: movement.pendingDelta,
      rejectedDelta: movement.rejectedDelta,
      previousStock: movement.previousStock,
      newStock: movement.newStock,
      unit: item.unit,
      unitPrice: movement.unitPrice,
      totalAmount: movement.totalAmount,
      partyName: partyName ? String(partyName).trim() : '',
      referenceNumber: referenceNumber ? String(referenceNumber).trim() : '',
      referenceTransactionId: referenceTransactionId ? String(referenceTransactionId) : '',
      remarks: remarks ? String(remarks).trim() : '',
      inspectionStatus: movement.inspectionStatus,
      ...(type === 'CUSTOMER_RETURN' && movement.inspectionStatus === 'PENDING'
        ? { pendingRemainingQty: movement.quantity }
        : {}),
      deductFromAvailable: type === 'QUALITY_REJECTION' ? Boolean(deductFromAvailable) : null,
      createdBy: user.uid,
      createdByName: user.name,
      createdAt: FieldValue.serverTimestamp(),
    };

    tx.set(txnRef, txnData);
    tx.update(itemRef, {
      currentStock: movement.newStock,
      pendingReturnStock: movement.newPendingStock,
      rejectedStock: movement.newRejectedStock,
      updatedAt: FieldValue.serverTimestamp(),
    });
    tx.set(idempRef, {
      transactionId: txnRef.id,
      itemId: itemSnap.id,
      type,
      createdBy: user.uid,
      createdAt: FieldValue.serverTimestamp(),
    });

    return {
      duplicate: false,
      transaction: { ...txnData, createdAt: new Date().toISOString() },
      updatedStock: movement.newStock,
      pendingReturnStock: movement.newPendingStock,
      rejectedStock: movement.newRejectedStock,
    };
  });
}
