import { handleApi } from './accounts.js';
export { Hub } from './hub.js';

// /api/* requests come here, and so do addresses that match no file (see run_worker_first in wrangler.jsonc).
// Everything else is served straight from the ./public folder.
export default {
  async fetch(request, env) {
    if (!new URL(request.url).pathname.startsWith('/api/')) return env.ASSETS.fetch(request);   // a file that does not exist: the lost page, with a real 404
    return handleApi(request, { ...env, DB: env.chess_accounts });
  }
};
