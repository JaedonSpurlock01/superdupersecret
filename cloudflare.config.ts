import "dotenv/config";
import { bindings, defineConfig, defineWorker } from "cf/config";

export default defineConfig({
  accountId: "165015b9d03d337cf4852f30c20400d2",
  worker: defineWorker({
    name: "jaedon-dev",
    entrypoint: "vinext/server/fetch-handler",
    compatibilityDate: "2026-12-04",
    // pg, Prisma and Auth.js need Node APIs; this also fills process.env
    // from the Worker's secrets.
    compatibilityFlags: ["nodejs_compat"],
    domains: ["jaedon.dev", "www.jaedon.dev"],
    workersDev: false,
    observability: { enabled: true },
    assets: {
      htmlHandling: "none",
      notFoundHandling: "none",
      runWorkerFirst: ["/*", "!/_next/static/*", "!/*/_next/static/*"],
    },
    env: {
      ASSETS: bindings.assets(),
      // Only declared secrets reach the Worker: local dev fills them from
      // .env, production from the Worker's secrets. A deploy fails if one is
      // missing there, so declare only secrets set on the Worker.
      ADMIN_PASSWORD: bindings.secret(),
      AUTH_SECRET: bindings.secret(),
      AUTH_GITHUB_ID: bindings.secret(),
      AUTH_GITHUB_SECRET: bindings.secret(),
      // Neon project "jaedon-dev" (free plan). Local dev uses DATABASE_URL.
      HYPERDRIVE: bindings.hyperdrive({
        id: "ffde6886d6364f2c87b58f562a6d4a64",
        dev: { connectionString: process.env.DATABASE_URL },
      }),
    },
  }),
});
