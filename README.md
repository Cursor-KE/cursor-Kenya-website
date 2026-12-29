# SpaceXSI Community Kenya

Next.js site for SpaceXSI Community Kenya, a volunteer-led community for AI-assisted development: a public marketing area (home, about, events, gallery, and dynamic forms) plus a password-protected admin for forms, media, and responses.

## Stack

| Layer | Choice |
| --- | --- |
| Framework | [Next.js](https://nextjs.org) 16 (App Router), React 19 |
| Styling | Tailwind CSS 4, [shadcn/ui](https://ui.shadcn.com)–style components (Radix) |
| Database | [PostgreSQL](https://www.postgresql.org) via [Drizzle ORM](https://orm.drizzle.team) and [`postgres`](https://github.com/porsager/postgres) ([`lib/db/postgres.ts`](lib/db/postgres.ts)) |
| Auth | [Better Auth](https://www.better-auth.com) with Drizzle adapter ([`lib/auth.ts`](lib/auth.ts), [`app/api/auth/[...all]/route.ts`](app/api/auth/[...all]/route.ts)) |
| Media | [Cloudinary](https://cloudinary.com) for signed uploads and folder listing ([`app/api/cloudinary/sign/route.ts`](app/api/cloudinary/sign/route.ts)) |
| Events | [Luma](https://lu.ma) public API plus optional webhooks when `LUMA_API_KEY` is set ([`lib/luma/client.ts`](lib/luma/client.ts), [`app/webhook/route.ts`](app/webhook/route.ts)) |

## Features

- **Marketing** (`app/(marketing)/`): landing page, about, events (Luma-backed when configured), Cloudinary-backed gallery, published forms at `/forms/[slug]`, and the event passport at `/passport`.
- **Admin** (`app/admin/`): sign-in, dashboard, form builder (draft/publish), gallery tooling, and form response review.
- **Data model** ([`db/schema.ts`](db/schema.ts)): Better Auth tables, `images` / `videos`, `forms` / `form_responses` (JSON field definitions and answers).

## Getting starte

This repo uses [pnpm](https://pnpm.io).

```bash
pnpm install
```

Create **`.env`** or **`.env.local`** in the project root (see [Environment variables](#environment-variables)). Then:

```bash
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000). Admin UI lives under **`/admin`** (e.g. `/admin/login`).

Apply the database schema after Postgres is reachable:

```bash
pnpm db:migrate
```

Use **`pnpm db:probe`** to verify connectivity and pooler/SSL behavior without starting the app ([`scripts/db-probe.cjs`](scripts/db-probe.cjs)).

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Yes (runtime + migrate) | Postgres connection string for the app and migrations ([`lib/db/postgres.ts`](lib/db/postgres.ts), [`scripts/migrate.cjs`](scripts/migrate.cjs)). |
| `DIRECT_URL` or `DATABASE_MIGRATE_URL` | Often (hosted DB) | **Direct/session** URL (often port `:5432`) for the long-lived development server, build-time static generation, Drizzle CLI, and `db:migrate`. Production runtime continues to use `DATABASE_URL`. Transaction poolers (e.g. port `:6543`) are rejected for migrations—see below. |
| `DATABASE_PREPARED_STATEMENTS` | If pooler errors | Set to `false` if you see prepared-statement errors with a transaction pooler. |
| `BETTER_AUTH_SECRET` | Production | Secret for Better Auth (min length enforced in production). |
| `BETTER_AUTH_URL` | Production | Public origin of the app (e.g. `https://example.com`). Defaults to `http://localhost:3000` in development. |
| `NEXT_PUBLIC_APP_URL` | Recommended | Canonical site URL for metadata and the auth client ([`lib/auth-client.ts`](lib/auth-client.ts)). |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | For gallery/admin uploads | Cloudinary API credentials. |
| `CLOUDINARY_UPLOAD_PREFIX` | Optional | Upload folder prefix ([`lib/cloudinary/folder.ts`](lib/cloudinary/folder.ts)). |
| `LUMA_API_KEY` | Optional | Enables event listings from Luma and webhook setup; without it, events UI degrades gracefully. |
| `LUMA_WEBHOOK_SECRET` | Required for Luma webhooks | Verifies Luma webhook signatures from `webhook-*` / `svix-*` headers using the returned `whsec_...` secret. `/webhook` rejects writes when this is missing. |
| `LUMA_WEBHOOK_ROUTE_TOKEN` | Recommended for Luma webhook setup and sync | Shared token accepted by `/webhook` through `?token=...`, `x-webhook-token`, or bearer auth, and required by `/api/passport/sync`. |
| `LUMA_WEBHOOK_URL` | Optional | Absolute webhook URL for `pnpm luma:webhook:create`. Defaults to `${NEXT_PUBLIC_APP_URL}/webhook` or `${BETTER_AUTH_URL}/webhook`. |
| `LUMA_WEBHOOK_EVENTS` | Optional | Comma-separated event types for webhook creation. Defaults to event lifecycle plus guest/ticket registration events. |
| `OPENAI_API_KEY` | For admin AI features | Enables showcase AI reviews, guarded batch review, auto-approval plus featuring for qualifying pending submissions, and AI form draft generation. |
| `OPENAI_MODEL` | Optional | Overrides the default OpenAI model used for showcase reviews (`gpt-4o-mini`). |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM` | For showcase emails | Enables Nodemailer email receipts and AI score summaries for community showcase submitters. Missing SMTP config disables outbound email gracefully. |
| `SMTP_SECURE` | Optional | Overrides SMTP TLS mode. Defaults to `true` when `SMTP_PORT=465`, otherwise `false`. |
| `SHOWCASE_SUBMIT_AI_AUTO_APPLY` | Optional | Set to `1` to let submit-triggered AI reviews auto-approve and feature qualifying pending showcase submissions. Defaults to review-only scoring emails. |

**Optional tuning (Neon, SSL, connectivity):** `DATABASE_SSL_STRICT`, `DATABASE_PG_IPV4`, `DATABASE_CONNECT_TIMEOUT` / `PGCONNECT_TIMEOUT`, `DATABASE_PG_MAX`, `DATABASE_CONNECT_TIMEOUT_MS` (migrate script)—see [`drizzle.config.ts`](drizzle.config.ts), [`lib/db/postgres.ts`](lib/db/postgres.ts), and [`scripts/migrate.cjs`](scripts/migrate.cjs).

Showcase AI reviews still run from the admin workspace at `/admin/community-showcase`. The public `/community-showcase` and `/recaps` pages have been removed; those URLs redirect to `/`.

Luma webhook setup:

1. Configure `LUMA_API_KEY`, `NEXT_PUBLIC_APP_URL` or `LUMA_WEBHOOK_URL`, and preferably `LUMA_WEBHOOK_ROUTE_TOKEN`.
2. Run `pnpm luma:webhook:create`.
3. Save the returned Luma `secret` as `LUMA_WEBHOOK_SECRET`.
4. Run `pnpm db:migrate` so webhook deliveries and event snapshots can be stored.
5. Check `/admin/events` for synced events, recent webhook deliveries, guests, tickets, and failures.

## Event passport

`/passport` is an attendee’s private stamp book, reached by a magic link sent to their Luma email. `/passport/@handle` is the opt-in public view (off by default) and never shows a name or email. Share cards are generated at `/api/passport/card/{x,linkedin,ig-story}`.

Stamps come only from ticket-level Luma check-ins (`event_tickets[].checked_in_at` via `GET /v1/events/guests/list`) on in-person events (`location_type` of `offline`) in the allowlisted Luma calendar in [`lib/passport/config.ts`](lib/passport/config.ts). Online types such as `meet` and `zoom` are excluded. An empty allowlist awards no stamps.

Sync uses the existing Luma webhook at `/webhook` (`guest.updated` fires on check-in), a light on-demand sync of recent and upcoming events (`lib/passport/sync.ts`), and a history backfill. Run `pnpm passport:backfill` (add `--dry-run` to only count) to load check-ins from every past in-person event on the allowlisted calendar; it needs `LUMA_API_KEY` and `DATABASE_URL`, skips online events, stores only guests with a recorded check-in, and is safe to re-run. `POST /api/passport/sync` is optional and is protected by `LUMA_WEBHOOK_ROUTE_TOKEN` (it returns 401 while that variable is unset; the passport itself does not need it). Run `pnpm db:migrate` so the `0011_event_passport` tables exist before using the pages.

Magic links are stored as SHA-256 hashes, expire after 30 minutes, and do not need a new signing secret. They are sent with the existing SMTP variables.

## Analytics

`/admin/analytics` shows first-party visits and clicks for the public site (24h, 7d, 30d, 90d). It needs no new environment variables; run `pnpm db:migrate` so the `0012_analytics_events` table exists.

- **Collection:** [`components/analytics-tracker.tsx`](components/analytics-tracker.tsx) sits in the marketing layout, sends a pageview on each route change and clicks on links, buttons and `data-track="label"` elements with `navigator.sendBeacon` to `POST /api/analytics/collect` (always `204`).
- **Privacy:** no cookies and no raw IPs. The visitor id is an HMAC of IP + user agent + UTC date keyed with `BETTER_AUTH_SECRET`, so it rotates daily (a returning person counts again the next day). The session id lives in `sessionStorage`. Query strings and hashes are dropped from paths and link targets. Do Not Track / Global Privacy Control, bots, `/admin` and `/api` are skipped.
- **Limits:** ad blockers can block the beacon, server-side only fetches (crawlers that do not run JavaScript) are not counted, and the in-memory rate limit is per server instance.

## Database migrations

- **`pnpm db:migrate`** applies SQL from `drizzle/` using [`pg`](https://www.npmjs.com/package/pg). **`drizzle.config.ts`** loads `.env` then `.env.local` and uses **`DIRECT_URL`** (or **`DATABASE_MIGRATE_URL`**) when set; otherwise **`DATABASE_URL`**. **Transaction pooler** URLs (often port `:6543`) are rejected for migrations—use a direct or session connection for CLI. Remote hosts use explicit **`ssl`** options for `node-pg`; set **`DATABASE_SSL_STRICT=1`** for strict TLS verification.
- If **`pnpm db:migrate`** errors with **already exists** / duplicate type or table, the schema may already be applied while **`drizzle.__drizzle_migrations`** is empty (e.g. schema applied earlier via **`db:push`** or raw SQL). Either insert a matching row into **`drizzle.__drizzle_migrations`** (hash = SHA-256 of the migration `.sql` file; **`created_at`** = `when` from `drizzle/meta/_journal.json` for that tag), use **`pnpm db:push`** to align without history, or start from an empty database and run **`pnpm db:migrate`** once.

Other scripts: **`pnpm db:generate`**, **`pnpm db:push`**, **`pnpm db:studio`**, **`pnpm db:migrate:kit`** (Drizzle Kit migrate).

## Scripts

| Command | Description |
| --- | --- |
| `pnpm dev` | Next.js development server |
| `pnpm build` / `pnpm start` | Production build and server |
| `pnpm lint` | ESLint |
| `pnpm db:migrate` | Run SQL migrations ([`scripts/migrate.cjs`](scripts/migrate.cjs)) |
| `pnpm db:probe` | Test DB URL / SSL / pooler behavior |
| `pnpm db:generate` | `drizzle-kit generate` |
| `pnpm db:push` / `pnpm db:studio` | Drizzle Kit push / Studio |
| `pnpm luma:webhook:create` | Register `${APP_URL}/webhook` with Luma using `LUMA_API_KEY` |

## Deploying

Build with **`pnpm build`**. Set the same environment variables on the host as in development. For serverless or pooled Postgres, keep **`DATABASE_PREPARED_STATEMENTS=false`** or a non-pooled URL if the driver misbehaves. See [Next.js deployment](https://nextjs.org/docs/app/building-your-application/deploying) for platform-specific notes.
