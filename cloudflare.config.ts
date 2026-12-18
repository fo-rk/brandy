import { bindings, defineConfig } from 'cf/config';
import * as entrypoint from './worker/index.ts' with { type: 'cf-worker' };

export default defineConfig({
  worker: {
    // This becomes the Worker name, the workers.dev subdomain and the default R2 bucket prefix.
    // Change it to something unique for each client before deploying from the CLI.
    name: 'brandy',
    entrypoint,
    compatibilityDate: '2026-12-10',
    workersDev: true,
    observability: {
      enabled: true,
    },
    assets: {
      notFoundHandling: 'single-page-application',
      // Only /api/* wakes the Worker; everything else is served from static assets.
      runWorkerFirst: ['/api/*'],
    },
    env: {
      // No bucket name: `cf deploy` (and the Deploy to Cloudflare button) creates one in the target account.
      ASSETS_BUCKET: bindings.r2(),
    },
  },
});
