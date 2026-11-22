import { handleApi } from './accounts.js';
export { Hub } from './hub.js';

// Only /api/* requests reach this Worker (see run_worker_first in wrangler.jsonc).
// Everything else is served straight from the ./public folder.
export default {
  async fetch(request, env) {
    return handleApi(request, { ...env, DB: env.chess_accounts });
  }
};
