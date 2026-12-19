import { initFirebaseAdmin } from '../_lib/firebaseAdmin.js';
import { sendOk, withAuth } from '../_lib/http.js';
import { buildStockMaintenanceRegister, resolveRegisterPeriod } from '../_lib/registerEngine.js';

export default withAuth(['GET'], async (req, res) => {
  const { db } = initFirebaseAdmin();
  const {
    year,
    month,
    storeRackNo = '',
    itemCode = '',
    category = '',
    includeZeroMovement = 'true',
  } = req.query || {};

  const { periodEnd } = resolveRegisterPeriod(year, month || null);
  const periodEndIso = periodEnd.toISOString();

  const [itemsSnap, txnsSnap, settingsSnap] = await Promise.all([
    db.collection('items').orderBy('itemCode', 'asc').get(),
    db
      .collection('transactions')
      .where('transactionDate', '<=', periodEndIso)
      .orderBy('transactionDate', 'asc')
      .get(),
    db.collection('settings').doc('company').get(),
  ]);

  const items = itemsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  const transactions = txnsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));

  const register = buildStockMaintenanceRegister({
    items,
    transactions,
    year,
    month: month || null,
    storeRackNo,
    itemCode,
    category,
    includeZeroMovementItems: includeZeroMovement !== 'false',
  });

  const storeRacks = Array.from(
    new Set(items.map((i) => (i.storeRackNo || '').trim()).filter(Boolean))
  ).sort();

  const settings = settingsSnap.exists ? settingsSnap.data() : {};

  return sendOk(res, {
    ...register,
    storeRacks,
    companyHeading: {
      companyName: settings.registerCompanyName || settings.companyName || 'CHIVEN SPINNING',
      address: settings.registerAddress || '',
      phone: settings.registerPhone || '',
      email: settings.registerEmail || '',
    },
  });
});
