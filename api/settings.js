import { initFirebaseAdmin, FieldValue } from '../_lib/firebaseAdmin.js';
import { ApiError, requireWriteRole, sendOk, withAuth } from '../_lib/http.js';

const DEFAULT_COMPANY = {
  companyName: 'CHIVEN SPINNING',
  companyLogoUrl: '',
  registerCompanyName: 'CHIVEN SPINNING',
  registerAddress: '',
  registerPhone: '',
  registerEmail: '',
  appName: 'Stock Management System',
  appVersion: '2.0.0',
};

export default withAuth(['GET', 'PATCH'], async (req, res, user) => {
  const { db } = initFirebaseAdmin();
  const docRef = db.collection('settings').doc('company');

  if (req.method === 'GET') {
    const snap = await docRef.get();
    return sendOk(res, {
      settings: snap.exists ? { ...DEFAULT_COMPANY, ...snap.data() } : DEFAULT_COMPANY,
    });
  }

  requireWriteRole(user);

  const body = req.body || {};
  const companyName = String(body.companyName || '').trim();
  const companyLogoUrl = String(body.companyLogoUrl || '').trim();

  if (!companyName) {
    throw new ApiError('Company Name is required.', 400, 'VALIDATION_ERROR');
  }
  if (companyLogoUrl && !/^https?:\/\//i.test(companyLogoUrl) && !companyLogoUrl.startsWith('data:image/')) {
    throw new ApiError('Company Logo URL must be an https:// URL or image data URI.', 400, 'VALIDATION_ERROR');
  }

  const payload = {
    companyName,
    companyLogoUrl,
    registerCompanyName: String(body.registerCompanyName ?? DEFAULT_COMPANY.registerCompanyName).trim() || DEFAULT_COMPANY.registerCompanyName,
    registerAddress: String(body.registerAddress ?? '').trim(),
    registerPhone: String(body.registerPhone ?? '').trim(),
    registerEmail: String(body.registerEmail ?? '').trim(),
    updatedBy: user.uid,
    updatedAt: FieldValue.serverTimestamp(),
  };

  await docRef.set(payload, { merge: true });
  const updated = await docRef.get();
  return sendOk(res, { settings: { ...DEFAULT_COMPANY, ...updated.data() } });
});
