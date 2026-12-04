import { defineConfig } from "prisma/config";

// The database is Cloudflare D1. Prisma generates the client and writes
// migration SQL (`prisma migrate diff`); the cf CLI applies that SQL to D1
// (see the README's Database section). The schema engine wants a SQLite
// datasource even for diffs that never open it, so this names a file that
// is never created.
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    url: "file:./unused.db",
  },
});
