# Project guide

This app is live. Read `KURULUM.md` first: where it runs (Vercel, Neon, Cloudflare R2, heyvera.live), changes made after the migration, and the open to-do list.

Read `MIGRATION.md` for environment variables, database restore, integrations, and deployment setup. Review any `AGENTS.original*.md` files for preserved project-specific instructions.

## Start here

1. Read the "Things to check" section in `MIGRATION.md`, if present, before changing code. Also check "File uploads" and "Integrations": some features need your own services configured.
2. Follow "Environment variables" and "Database" in `MIGRATION.md` before testing sign-in or data features. Secret values and database data come in separate downloads. Use the secrets file for the intended environment, or fill in `.env.example` when none is available. Preserve existing configured values, including `BETTER_AUTH_SECRET`; ask for missing provider credentials instead of inventing them. Restore data into a separate database for development.
   For local development, run `yarn db:setup` once after installing dependencies. It needs no PostgreSQL client. It creates a temporary Neon database, saves its URL to `apps/web/.env`, and loads `development.sql` from the project root or from `database/<database>/`. It does not replace an existing `DATABASE_URL`.
   The Neon database is deleted after 72 hours unless the user claims it with `npx neon@9 claim accept` (they sign in to Neon; it resets the password, so the new connection string must be copied into `DATABASE_URL`). Ask the user to claim it rather than relying on an unclaimed database. `yarn db:setup --production` is the no-psql way to create a production database: it loads `production.sql` the same way; the user claims it before publishing and sets the host's `DATABASE_URL` to its pooled connection string. Leave `--production` for the user to run: it saves the production connection string to `apps/web/.env`, so `yarn dev` and any testing would then use real production data. If it was run, point `apps/web/.env` back at a development database before running `yarn dev`.
3. Follow "Run it locally" in `MIGRATION.md` to set up Node.js and Yarn, install dependencies, and start the web app. Confirm a page loads and a database-backed feature works. Check setup and export warnings before treating failures as code bugs.
4. For mobile development, configure `apps/mobile/.env` as described in "Mobile app". Set `EXPO_PUBLIC_APP_URL` to the web backend address your device can reach and keep that backend running. A physical device cannot reach your computer through `localhost`.

If the app uses Stripe, follow the Payments section in MIGRATION.md using the same Stripe account, its own API keys and direct webhooks with new signing secrets. Test checkout, subscription access and refunds in test mode without charging real customers. List unverified production checks and remaining platform dependencies. Release the platform connection only after traffic has switched and every app sharing the account is migrated. Requesting release immediately stops payment requests through our platform. Webhook forwarding stops once release completes. Remaining connections will be released automatically; this does not migrate your apps.

## Stack

- Yarn workspaces. Use the Node.js version in `.nvmrc` and the Yarn version pinned in `package.json`.
- `apps/web`: Next.js App Router and React. API routes live in `apps/web/src/app/api`; sign-in uses Better Auth.
- Web pages and layouts: `apps/web/src/app`. Shared web components: `apps/web/src/components`.
- PostgreSQL via `DATABASE_URL`.
- `apps/mobile`: Expo / React Native with Expo Router. `EXPO_PUBLIC_APP_URL` points to the web app that serves its API.
- Mobile screens and navigation: `apps/mobile/src/app`. Shared mobile components: `apps/mobile/src/components`.

## Commands

Run each command below from the project root.

- First install, from the project root: `YARN_ENABLE_IMMUTABLE_INSTALLS=false yarn install`. See `MIGRATION.md` for Yarn setup and lockfile instructions.
- Development database: `yarn db:setup` (once, with `development.sql` in the project root or `database/<database>/`). Production database without psql: `yarn db:setup --production` (loads `production.sql`). Either is deleted after 72 hours unless the user claims it with `npx neon@9 claim accept`.
- Web development: `cd apps/web && yarn dev`.
- Web production build: `cd apps/web && yarn build`.
- Web production server: `cd apps/web && yarn start -p "${PORT:-4000}"`. Uses the host's `PORT`, or 4000 when unset or empty.
- Mobile development: `cd apps/mobile && yarn expo start`. See `MIGRATION.md` for device and store builds.

## Verify your work

- Run `cd apps/web && yarn build && yarn typecheck`, then exercise the affected pages and API or database features.
- For mobile changes, run `cd apps/mobile && yarn tsc --noEmit` and check the affected screens on a device or emulator.
- Report what you verified and any remaining failures or missing setup. A successful build alone does not verify sign-in, uploads, or integrations.

## Rules

- Before changing code, read `CONVENTIONS.md` and the guides it lists: the instructions Anything's agent followed when it wrote this code. Keep the existing sign-in setup working rather than replacing it; existing users' accounts depend on it.
- Use Yarn only to manage project dependencies. Do not use npm or pnpm or add their lockfiles.
- Preserve compatibility with both Neon and plain PostgreSQL in `apps/web/src/lib/database.ts`, `apps/web/src/app/api/utils/sql.ts`, and the database pool in `apps/web/src/lib/auth.ts`, where present. Apply any manual database fixes described in `MIGRATION.md` while preserving custom application logic.
- Do not create, alter, or migrate database tables at app startup. Run schema changes as a separate, deliberate step.
- Never commit database dumps, `.env` files containing secrets, or private keys.
