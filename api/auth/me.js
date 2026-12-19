import { withAuth, sendOk } from '../_lib/http.js';

export default withAuth(['GET'], async (_req, res, user) => {
  return sendOk(res, { user });
});
