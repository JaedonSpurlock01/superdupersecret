import "dotenv/config";
import { bindings, defineConfig, defineWorker } from "cf/config";

export default defineConfig({
  accountId: "165015b9d03d337cf4852f30c20400d2",
  worker: defineWorker({
    name: "jaedon-dev",
    entrypoint: "vinext/server/fetch-handler",
    compatibilityDate: "2026-12-04",
    // Prisma and Auth.js need Node APIs; this also fills process.env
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
      // D1 database "jaedon-dev" (free plan). Local dev uses a local copy
      // in .cloudflare/state; see the README for applying migrations.
      DB: bindings.d1({ id: "69d8de3a-6343-4c0d-aa93-1341a9fba213" }),
    },
  }),
});
