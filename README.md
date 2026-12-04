This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Running and deploying

The site runs on Cloudflare Workers through [vinext](https://github.com/cloudflare/vinext) (Next.js on Vite). It needs Node 22.12+ (`nvm use` picks it up from `.nvmrc`).

```bash
npm run dev      # local dev server on http://localhost:3000, running in workerd
npm run build    # production build into .cloudflare/output
npm run deploy   # build and deploy the jaedon-dev Worker (sign in once with `npx cf auth login`)
```

Pushes to `master` deploy automatically through Cloudflare Workers Builds (deploy command `npm run deploy`, Node from `.nvmrc`). Worker settings, bindings and the `jaedon.dev` domains live in `cloudflare.config.ts`.

### Database

Comments, likes, view counts and the guestbook use Postgres through Prisma. Production is the Neon project `jaedon-dev` (free plan), reached through the Cloudflare Hyperdrive config `jaedon-dev`. Local dev uses `DATABASE_URL` from `.env`. Apply new migrations to Neon with `DATABASE_URL=<neon url> npx prisma migrate deploy`.

### Secrets

Set these on the Worker (dashboard, or `cf` CLI): `AUTH_SECRET`, `AUTH_GITHUB_ID`, `AUTH_GITHUB_SECRET` (GitHub OAuth app with callback `https://jaedon.dev/api/auth/callback/github`), and optionally `ADMIN_PASSWORD`, `ADMIN_GITHUB_TOKEN`, `ADMIN_GITHUB_REPO`, `COMMENT_ADMIN_GITHUB_IDS`.

## Admin editor

A hidden, password-protected editor lives at `/admin` (not linked anywhere and `noindex`). It edits books, the about-me text and photos, experience, and blog posts. There's no database: content stays in the repo as JSON/MDX/images.

| Content | File |
| --- | --- |
| Books | `src/lib/data/books.json` |
| About summary, paragraphs, photos | `src/lib/data/about.json` |
| Experience | `src/lib/data/work.json` |
| Blog posts | `content/blog/*.mdx` |
| Uploaded images | `public/uploads/<section>/` |

Environment variables:

```bash
ADMIN_PASSWORD=...            # required; /admin returns 404 without it. Use a long random value.
AUTH_SECRET=...               # already required for Auth.js; also signs the admin session cookie

# Production: saves are committed to GitHub, and the push redeploys through Workers Builds.
ADMIN_GITHUB_TOKEN=...        # fine-grained PAT, this repo only, "Contents: Read and write"
ADMIN_GITHUB_REPO=owner/repo
ADMIN_GITHUB_BRANCH=master    # optional, defaults to master
```

- **Local dev without a GitHub token**: also disabled now, since dev runs inside workerd. Set the GitHub token locally to edit.
- **Production without a GitHub token**: editing is disabled, because Workers have no filesystem.
- Changing `ADMIN_PASSWORD` or `AUTH_SECRET` signs out every session. Sessions last 12 hours.
