import { initFirebaseAdmin } from './firebaseAdmin.js';

export class ApiError extends Error {
  constructor(message, statusCode = 400, code = 'BAD_REQUEST') {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

export async function verifyRequestUser(req) {
  const header = req.headers.authorization || req.headers.Authorization || '';
  if (!header.startsWith('Bearer ')) {
    throw new ApiError('Missing or invalid Authorization Bearer token.', 401, 'UNAUTHORIZED');
  }
  const idToken = header.slice(7).trim();
  if (!idToken) {
    throw new ApiError('Empty authentication token.', 401, 'UNAUTHORIZED');
  }

  const { auth, db } = initFirebaseAdmin();
  let decoded;
  try {
    decoded = await auth.verifyIdToken(idToken);
  } catch {
    throw new ApiError('Invalid or expired Firebase ID token.', 401, 'INVALID_TOKEN');
  }

  const userSnap = await db.collection('users').doc(decoded.uid).get();
  if (!userSnap.exists) {
    throw new ApiError(
      'User profile not found in Firestore. Contact administrator to provision your profile.',
      403,
      'USER_PROFILE_MISSING'
    );
  }

  const profile = userSnap.data();
  if (profile.isActive === false) {
    throw new ApiError('This user account is deactivated.', 403, 'USER_INACTIVE');
  }

  return {
    uid: decoded.uid,
    email: decoded.email || profile.email || '',
    name: profile.name || decoded.name || decoded.email || 'Store User',
    role: String(profile.role || 'STAFF').toUpperCase(),
    isActive: true,
  };
}

export function requireWriteRole(user) {
  const allowed = ['ADMIN', 'STAFF', 'STORE_KEEPER'];
  if (!user || !allowed.includes(String(user.role || '').toUpperCase())) {
    throw new ApiError('You do not have permission to create or modify stock records.', 403, 'FORBIDDEN');
  }
}

export function sendOk(res, data, status = 200) {
  return res.status(status).json({ success: true, data });
}

export function handleApiError(res, err) {
  if (err instanceof ApiError) {
    return res.status(err.statusCode).json({
      success: false,
      error: { code: err.code, message: err.message },
    });
  }

  console.error('[API ERROR]:', err?.message || err);
  return res.status(500).json({
    success: false,
    error: {
      code: 'INTERNAL_ERROR',
      message: err?.message?.includes('Firebase Admin SDK credentials')
        ? err.message
        : 'An unexpected server error occurred.',
    },
  });
}

export function withAuth(allowedMethods, handler) {
  return async (req, res) => {
    if (req.method === 'OPTIONS') {
      return res.status(204).end();
    }
    if (!allowedMethods.includes(req.method)) {
      return res.status(405).json({
        success: false,
        error: { code: 'METHOD_NOT_ALLOWED', message: `Method ${req.method} not allowed.` },
      });
    }
    try {
      const user = await verifyRequestUser(req);
      return await handler(req, res, user);
    } catch (err) {
      return handleApiError(res, err);
    }
  };
}
