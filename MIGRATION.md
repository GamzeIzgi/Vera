# Moving Vera: Voice Enhanced Reading Assistant off Anything

This is the full source code of Vera: Voice Enhanced Reading Assistant, ready to run on your own hosting. It no longer depends on Anything's servers. Follow the steps below to get it running.

## What's in this export

- `apps/web`: the web app and its API (Next.js).
- `apps/mobile`: the mobile app (Expo / React Native).
- `.env.example`: every environment variable the project needs.
- `AGENTS.md`: project instructions for AI coding tools.
- `history/chat.md`: your chat history with Anything.

The code is the latest version in Anything's editor, so it can include changes you haven't published yet. Your production data (`production.sql`) comes from the published app: if those unpublished changes altered the database schema, the code and that data may not match until you apply the same changes to the restored database.

## Your old address can stop working on January 4

Your app is live at https://vera-voice-enhanced-reading.created.app until at least January 4. After that it can stop working at any time, so move everything that uses it before then.

- **Visitors, links and QR codes:** share your new address everywhere you posted the old one (your website, social profiles, emails, printed QR codes, store listings). Search engines treat the new address as a new site, so add it to Google Search Console and submit its sitemap.
- **Custom domains** (`heyvera.live`, `www.heyvera.live`): they keep working once their DNS points at your new host. Add them in your new host's domain settings and update the DNS records it shows you before January 4. If you bought a domain through Anything, move it to your own registrar account with the domain handoff on the Domains page in Anything.

**Links stored in your database.** Rows that saved a full URL (password-reset or invite links, image URLs, redirects) still point at `vera-voice-enhanced-reading.created.app`. After restoring the database, list the columns that contain it. This only reads:

```sql
DO $$
DECLARE
  col record;
  hits bigint;
BEGIN
  FOR col IN
    SELECT c.table_name, c.column_name
    FROM information_schema.columns AS c
    JOIN information_schema.tables AS t
      ON t.table_schema = c.table_schema AND t.table_name = c.table_name
    WHERE c.table_schema = 'public'
      AND t.table_type = 'BASE TABLE'
      AND c.data_type IN ('text', 'character varying', 'json', 'jsonb')
  LOOP
    EXECUTE format(
      'SELECT count(*) FROM public.%I WHERE %I::text ILIKE ANY ($1)',
      col.table_name, col.column_name
    ) INTO hits USING ARRAY['%vera-voice-enhanced-reading.created.app%'];
    IF hits > 0 THEN
      RAISE NOTICE '%.%: % row(s)', col.table_name, col.column_name, hits;
    END IF;
  END LOOP;
END
$$;
```

Then take a backup and update each column it lists. Replace the table, column, cast and new address, and repeat for each old address (and for `http://` if the scan still finds rows):

```sql
UPDATE public.my_table
SET my_column = replace(my_column::text, 'https://vera-voice-enhanced-reading.created.app', 'https://your-new-domain.com')::text -- the column's type: text, varchar, json or jsonb
WHERE my_column::text ILIKE '%vera-voice-enhanced-reading.created.app%';
```

## Run it locally

You need Node.js 22 (see `.nvmrc`) and a PostgreSQL database (see Database). The project uses Yarn 4.14.1. If `yarn --version` prints something else, save Yarn 4.14.1 into the project once with the first command; you don't need corepack.
Your secret values are already in `apps/web/.env.development`, which `yarn dev` loads (see Environment variables).

Then put `development.sql` from your database export in the project root, unless this export already has it in `database/`. After `yarn install`, `yarn db:setup` creates a free development database, saves its URL to `apps/web/.env` and loads your data (see Database). Skip it if `DATABASE_URL` already points at a database you restored yourself.

```bash
npx -y --package=@yarnpkg/cli-dist@4.14.1 -- yarn set version 4.14.1 --yarn-path
YARN_ENABLE_IMMUTABLE_INSTALLS=false yarn install
yarn db:setup
cd apps/web && yarn dev
```

If there's no `yarn` command at all, use `node .yarn/releases/yarn-4.14.1.cjs` wherever these steps say `yarn`. The export adds dependencies, so its first install must update `yarn.lock`. `.yarnrc.yml` allows this even on CI hosts running plain `yarn install`. After a successful install, run `yarn config set enableImmutableInstalls true` and commit both `.yarnrc.yml` and `yarn.lock` to make later installs enforce the lockfile. If your host explicitly sets `YARN_ENABLE_IMMUTABLE_INSTALLS=true` or passes `--immutable`, use the first-install command above in its install settings.

The web app runs on http://localhost:4000, so set `APP_URL=http://localhost:4000` while developing. To build for production, run `yarn build` then `yarn start -p "${PORT:-4000}"` in `apps/web`. This uses your host's `PORT` environment variable, falling back to 4000 when it is unset or empty. Set `APP_URL` to your deployed app's public URL.

## Environment variables

The full list is in `.env.example`. For local development, copy the web variables into `apps/web/.env` and, for running the mobile app locally, the `EXPO_PUBLIC_*` variables into `apps/mobile/.env`. Store builds read `EXPO_PUBLIC_*` values from EAS environment variables or `apps/mobile/eas.json` (see Mobile app). When you deploy, set them in your hosting provider's environment settings instead.

Your secret values are already in this export: `apps/web/.env.development`, `apps/web/.env.preview` and `apps/web/.env.production` (and `EXPO_PUBLIC_*` values in the same files under `apps/mobile`). Next.js and Expo load `.env.development` when you run the app locally and `.env.production` when you build it, so you don’t need to download anything else. When you deploy, copy the values from `.env.production` into your host’s environment settings. Nothing loads `.env.preview` (Next.js reads `.env`, `.env.development` and `.env.production`), so if your host has preview or staging deployments, set the values from `.env.preview` in that environment’s settings separately. If `DATABASE_URL` pointed at a database Anything hosted, the files leave it commented out because those are winding down: set it to the database you restore your data into (see Database). Set `APP_URL` to your new web address, and update `BETTER_AUTH_URL` if it still points at the old host. `BETTER_AUTH_SECRET` is newly generated for each export. If you already deployed an earlier export, keep its `BETTER_AUTH_SECRET`. A new one signs everyone out and breaks two-factor, JWT or encrypted data.

**Required**

- `DATABASE_URL`: Postgres connection string. For development, "yarn db:setup" creates a database and sets this. Otherwise, restore the database export into this database (see MIGRATION.md).
- `APP_URL`: Public URL the web app is served from, e.g. http://localhost:4000 or https://my-app.example.com
- `BETTER_AUTH_SECRET`: If you already deployed an earlier export, keep its BETTER_AUTH_SECRET. A new one signs everyone out and breaks two-factor, JWT or encrypted data. Otherwise use the one from your secrets export, or generate one: openssl rand -base64 32. Keep this value stable after setup.

**Your project secrets.** Their values are in the `.env.*` files in this export.

- `LLM_API_KEY`
- `TTS_API_KEY`

**Sign-in** (see Sign-in)

- `NEXT_PUBLIC_AUTH_PROVIDERS`: `google`, the social sign-in buttons enabled in Anything.
- `GOOGLE_CLIENT_ID`: not saved in Anything; add your own.
- `GOOGLE_CLIENT_SECRET`: not saved in Anything; add your own.

**Mobile app**

- `EXPO_PUBLIC_APP_URL`: the URL of your deployed web app (the same value as `APP_URL`). The mobile app sends sign-in and API requests there.

**Optional.** The code also reads these. Set the ones for features you use (for example, a maps key if your app shows maps). Anything used to provide some of them; you'll need your own.

- `APPLE_APP_BUNDLE_IDENTIFIER`
- `APPLE_CLIENT_ID`
- `APPLE_CLIENT_SECRET`
- `BETTER_AUTH_TRUSTED_ORIGINS`
- `BETTER_AUTH_URL`
- `EXPO_PUBLIC_APP_ENV`
- `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY`
- `EXPO_PUBLIC_REVENUE_CAT_APP_STORE_API_KEY`
- `EXPO_PUBLIC_REVENUE_CAT_PLAY_STORE_API_KEY`
- `EXPO_PUBLIC_REVENUE_CAT_TEST_STORE_API_KEY`

## Database

Your data is in `database/` in this export, one folder per database. Each folder has `production.sql`, the data of your published app, and `development.sql`, the data you used while building in Anything.

**Quick start for development.** Run `yarn db:setup`. It creates a free [Neon](https://neon.com) Postgres database without an account, saves its connection strings (`DATABASE_URL` and `DATABASE_URL_UNPOOLED`) to `apps/web/.env`, and loads `development.sql` into it. Run it after `yarn install`; it doesn't need a PostgreSQL client. Add `--production` to load `production.sql` instead. It never replaces an existing `DATABASE_URL`.

The database is deleted after 72 hours unless you claim it: run `npx neon@9 claim accept` in the project root and sign in to Neon. Claiming resets the database password, so copy the new connection string from the Neon console into `apps/web/.env` afterwards.

**Easiest production database.** Run `yarn db:setup --production`: it creates a free Neon database the same way and loads `production.sql` into it, without psql. Claim it straight away so it isn't deleted after 72 hours: run `npx neon@9 claim accept` in the project root and sign in to Neon, which moves the database into your own free Neon account. Claiming resets the password, so copy the new pooled connection string from the Neon console into your host's `DATABASE_URL` (and `DATABASE_URL_UNPOOLED`, if you use it).

The command writes `apps/web/.env`, and it refuses to run when `DATABASE_URL` is already set there or a `.neon` link file exists from an earlier run. To also make a separate development database afterwards, delete `.neon` after claiming and move the production values out of `apps/web/.env` first.

To use another Postgres host for your published app, restore the dumps yourself:

1. Create an **empty** PostgreSQL database and put its connection string in `DATABASE_URL`. Any Postgres host works: the app uses Neon's driver for Neon databases and node-postgres (`pg`) for everything else (Supabase, Amazon RDS, your own server). For a remote database, follow your host's SSL instructions and use `sslmode=verify-full` to encrypt the connection and verify the server. If your host uses its own certificate authority (CA), download its CA bundle, make it available on your app server, and add `sslrootcert=/absolute/path/to/ca.pem` to the connection string. Use `?` for the first URL parameter and `&` for additional ones. With this version of `pg`, `sslmode=require` also verifies certificates; it does not fix an untrusted-certificate error. Use the host's CA bundle rather than disabling verification.

   Each dump creates the tables first and then loads the data, so it must go into an empty database. On a database that already has those tables, the first `CREATE TABLE` fails and psql stops before loading any data.

   Restore over a direct connection, not a pooled one. On Neon, the pooled connection string has `-pooler` in its host name: run the commands below with the unpooled one (`DATABASE_URL_UNPOOLED`, or `POSTGRES_URL_NON_POOLING` from the Vercel integration) in place of `$DATABASE_URL`, and keep the pooled one as the app's `DATABASE_URL`. Through a pooler, settings the restore makes, such as an empty `search_path`, can stay on the shared connection, and the app's queries then fail with `relation "…" does not exist`. If that happens, run `psql "$DATABASE_URL" -c 'RESET ALL'` to clear them.

   The app reads only `DATABASE_URL`. If your host adds the database with a prefix on its variable names (such as `NEON_DATABASE_URL`, which the Vercel Marketplace can create), set `DATABASE_URL` yourself to the same value as the prefixed pooled connection string. If the dashboard hides the value, copy it from your database provider.

   On a host other than Neon, check `SHOW timezone;` in the new database. The app's tables store times without a time zone, and your data was saved in UTC, so if it says anything other than `UTC` or `GMT`, run `ALTER DATABASE <database name> SET timezone TO 'UTC';` before the app writes to it. Otherwise new rows are saved in the server's local time and mixed up with the existing ones. Sorting text can also differ: Anything's databases use the `C.UTF-8` collation, so if the order of sorted lists matters, create the database with `TEMPLATE template0 LC_COLLATE 'C.UTF-8' LC_CTYPE 'C.UTF-8'` where your host allows it.
2. Restore your published app data with psql 14.19, 15.14, 16.10, 17.6 or 18.0 or newer (check with `psql --version`; it doesn't need to match the server's version):

   ```bash
   psql -v ON_ERROR_STOP=1 "$DATABASE_URL" -f database/new-database-ec9c1e40/production.sql
   ```

   `ON_ERROR_STOP=1` makes psql stop at the first error instead of leaving a half-restored database. If it fails, drop the database, create a new empty one and try again. If it stops at once with `invalid command \restrict`, your psql is too old to read the dump and nothing was loaded: install a newer PostgreSQL client and run it again.
3. Optional: to keep your development data too, create a second empty database (for local development, for example) and restore `development.sql` into it the same way:

   ```bash
   psql -v ON_ERROR_STOP=1 "<development database URL>" -f database/new-database-ec9c1e40/development.sql
   ```

## Sign-in

Sign-in uses [Better Auth](https://better-auth.com) with your own database. `BETTER_AUTH_SECRET` is in the `.env.*` files in this export. If you already deployed an earlier export, keep its `BETTER_AUTH_SECRET`. A new one signs everyone out and breaks two-factor, JWT or encrypted data. If the files don’t have one, run the command below and save the result as `BETTER_AUTH_SECRET` in `apps/web/.env` or your host’s environment settings:

```bash
openssl rand -base64 32
```

Sign-in accepts requests from `APP_URL`. If you serve the app from more than one domain, list the others in `BETTER_AUTH_TRUSTED_ORIGINS` (comma-separated).

**Sign-in methods enabled in Anything:** Google, Email and password.

`NEXT_PUBLIC_AUTH_PROVIDERS` decides which social sign-in buttons appear. It is set to `google` in `.env.example`, and in the exported `.env.*` files for each environment that has the provider's credentials. A button only works once both its client ID and secret are set.

- **Google.** **Missing:** `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`. Add them from your Google Cloud project; until then the button doesn't work. In Google Cloud Console, open Google Auth Platform → Branding and add your app's domain under Authorized domains if it isn't listed. For a custom domain, that's the domain you own (`example.com` for `app.example.com`). For an address on your host's shared domain, it's the full host name, such as `my-app.vercel.app` rather than `vercel.app`, and each preview address counts as its own domain. Then open Clients → your OAuth client and add `<APP_URL>/api/auth/callback/google` to Authorized redirect URIs.

The provider consoles still list your Anything addresses as redirect URLs. Those stop working when your app leaves Anything (a custom domain keeps working once it points at your new host), so add your new address before you switch. Use the same path for every address you serve the app from, including `http://localhost:4000` if you want to test sign-in locally (Apple doesn't accept localhost). Testing locally uses the same credentials. An export that includes secrets already has them in `apps/web/.env.development`; otherwise copy them from `anything-production.env`.

**Google sign-in works on the website only.** The mobile app signs in through a web view, and Google blocks sign-in inside web views (error `disallowed_useragent`), so hide the app's Google button or change how the app signs in (see Mobile app).

- Passwords carry over, so existing users can sign in with their current password. Users sign in again after the move. If you added two-factor sign-in, your users will need to set it up again. Once the new app is set up, keep its `BETTER_AUTH_SECRET` stable across restarts and deployments; changing it signs users out again.
- Mobile users are also signed out once after installing your first build: the app now stores its session under a new key on the device.

Email and password sign-in doesn't send password-reset or email-verification emails, unless your app added its own. To add them, connect an email provider and configure Better Auth's `sendResetPassword` and `emailVerification` options in `apps/web/src/lib/auth.ts`.

## File uploads

Uploads work without any setup: the app stores new files in its own database (table `app_uploaded_files`), or in the built-in file storage of hosts it recognizes, and serves them from `/api/upload/<key>`. The upload helpers (`apps/web/src/app/api/utils/upload.ts`, `apps/web/src/utils/useUpload.ts`, `apps/mobile/src/utils/useUpload.ts`) keep their signatures and use the app's own `/api/upload` route. Files can be up to 10 MB, but serverless hosts cap request sizes: on Vercel, uploads over about 4.5 MB fail with `413` (about 3 MB when sent as base64), and so does serving a file that size through `/api/upload/<key>`, unless the storage below gives files a public URL. As on Anything, anyone who can reach the app can upload; add an auth check to `apps/web/src/app/api/upload/route.ts` if your app needs one.

For heavier use, store new files in S3-compatible storage (Amazon S3, Cloudflare R2, MinIO, ...) by setting:

- `S3_BUCKET`: Bucket for uploaded files. When unset, uploads are stored in the database.
- `S3_ACCESS_KEY_ID`: Access key for the bucket.
- `S3_SECRET_ACCESS_KEY`: Secret for that access key.
- `S3_REGION`: Bucket region, e.g. us-east-1 (auto for Cloudflare R2).
- `S3_ENDPOINT`: For S3-compatible stores, e.g. https://<account>.r2.cloudflarestorage.com. Defaults to AWS S3.
- `S3_PUBLIC_URL`: Optional public base URL for the bucket (e.g. an R2 or CloudFront domain) to serve files from directly.

The bucket can stay private: files are served through the app unless you set `S3_PUBLIC_URL`. Files stored in the database before you switch keep working.

Existing uploads, if this export includes them, are in `apps/web/public/anything-uploads/`, and the web app serves them itself at `<APP_URL>/anything-uploads/<file name>`, so they need no separate file host. Links to them in the web app's browser code already point at `/anything-uploads/`. Server code needs a full URL, so a link there that was a whole string now reads `${process.env.NEXT_PUBLIC_APP_URL}/anything-uploads/<file name>`; `next.config.js` sets `NEXT_PUBLIC_APP_URL` from `APP_URL`, so `APP_URL` must be set when you build the web app, or those links break. Mobile links that were a whole string likewise read `${process.env.EXPO_PUBLIC_APP_URL}/anything-uploads/<file name>`, which the mobile app already needs. Links inside longer strings or non-code files, and links to HTML, SVG or XML files (which could run scripts on your app's address), are left for you to update, as `anything-uploads/README.md` describes. The files become part of your code: if you push it to a public GitHub repository, anyone can download them, so keep it private or move sensitive uploads to separate storage first.

Your database still holds the old URLs. After restoring it, run `anything-uploads/rewrite-urls.sql` with `NEW_BASE_URL=<APP_URL>/anything-uploads`, your deployed app's public address followed by `/anything-uploads`. The script previews the change before applying it; see its instructions. To keep the files on other storage (such as Amazon S3 or Cloudflare R2) instead, upload them there and use that address as `NEW_BASE_URL`.

`anything-uploads/README.md` and `anything-uploads/manifest.json` list the exported files and any that were skipped. Skipped files keep their Anything URLs, which stop working on March 4, 2027; download any you want to keep before then.

## Integrations

This project doesn't use any Anything integrations.

## Things to check

These need your attention. They were found while preparing the export and couldn't be fixed automatically:

- Secret values are included in `.env.development`, `.env.preview` and `.env.production` next to each app (`EXPO_PUBLIC_*` values in `apps/mobile`, the rest in `apps/web`), so you don't need the separate secrets export. `.gitignore` excludes them so they aren't committed, but anyone with this export can read them, so don't share it. `.env.preview` holds your Preview values. Next.js and Expo never load it, so it's only a reference: copy its values into your hosting provider's preview environment settings. If `DATABASE_URL` pointed at a database Anything hosted, it is commented out in them because those are winding down: set it to the database you restore your data into (see Database).
- `yarn.lock` locks dependencies of your dependencies that have known security advisories and no patched release within the version range that requests them: `@vitest/mocker@4.1.11` (requested as `@vitest/mocker@npm:4.1.11`), `decode-uri-component@0.2.2` (requested as `decode-uri-component@npm:^0.2.2`), `glob@10.5.0` (requested as `glob@npm:^10.4.1`), `glob@13.0.6` (requested as `glob@npm:^13.0.0`, `glob@npm:^13.0.6`), `minimatch@10.2.5` (requested as `minimatch@npm:^10.2.2`), `minimatch@9.0.9` (requested as `minimatch@npm:^9.0.4`), `node-fetch@1.7.3` (requested as `node-fetch@npm:^1.0.1`), `tar@7.5.22` (requested as `tar@npm:^7.5.4`), `tinypool@2.1.0` (requested as `tinypool@npm:2.1.0`), `uuid@3.4.0` (requested as `uuid@npm:^3.3.2`), `uuid@8.3.2` (requested as `uuid@npm:^8.3.2`), `zod@3.25.76` (requested as `zod@npm:^3.25.76`). If your host blocks vulnerable packages, upgrade the packages that depend on them or add a `resolutions` override to the root `package.json`.
- `apps/web/public/favicon.png` is still Anything's default icon, which your browser tab shows. Replace it with your own icon.
- `apps/mobile/app.json` still has the template's placeholder Android package. If the app is published, restore `android.package` from Google Play Console; otherwise choose your own before you first publish it there.
- `apps/mobile/app.json` has no `ios.bundleIdentifier` (the template doesn't set one). If the app is already in the App Store, set it to the bundle ID shown in App Store Connect; otherwise choose your own before you first publish it there.
- `apps/web/src/components/vera/shared.tsx` still references Anything-only endpoints or headers (`/_create/api/`). These won't work outside Anything.

## Logs and errors

Anything's crash and log reporting doesn't come with the export. Once the app runs on your host, server logs and runtime errors (API routes and server rendering) appear on your hosting provider's logs page, and build errors in its build or deployment logs. Errors in the browser only show in that browser's developer console. If you want error alerts and tracking, add a service such as Sentry yourself.

## Push the code to GitHub

Create an empty repository on GitHub, then from this folder:

```bash
git init
git add .
git commit -m "Import from Anything"
git branch -M main
git remote add origin https://github.com/<you>/<repo>.git
git push -u origin main
```

Never commit a filled-in `.env` file; `.gitignore` already excludes the usual names.

## Deploy

Deploy from that GitHub repository with your host's Git integration. It builds only committed files, and `.gitignore` keeps the `.env` files, database dumps and the export archive out of the repository. Don't upload this unpacked folder with a host's command-line tool: those uploads often ignore `.gitignore`, so the secrets and data in it would be uploaded too.

Set the host's root directory (some hosts call it the base or project directory) to `apps/web`, and add your production values in its environment settings (see Environment variables). If your host asks for a framework or doesn't detect one, choose Next.js.

Check your host's limits before you deploy. GitHub rejects files over 100 MB, so move any larger file out of the repository (for example into your upload storage) before you push. On Vercel, request and response bodies are capped at 4.5 MB, and a route runs for at most 300 seconds on the free Hobby plan (800 on Pro), so lower any `maxDuration` above your plan's limit. Vercel's Hobby plan only deploys repositories owned by your personal GitHub account and is for personal, non-commercial use: an app that takes payments or shows ads needs a paid plan.

## Mobile app

You'll build and submit the mobile app from your own Expo account with EAS. Do these steps in `apps/mobile`. For an already published app, use its existing store identifiers and check its last submitted version and build numbers.

This export has the template's placeholder identifiers. If you have published the app, restore `ios.bundleIdentifier` and `android.package` from your store listings. Otherwise choose identifiers you own, e.g. `com.yourcompany.yourapp`, before your first publication.

**1. Link your Expo account.** Create an account at [expo.dev](https://expo.dev), install the EAS CLI (`npm install --global eas-cli`), then run `eas login` and `eas init`.

**2. Set the app URL and other build values.** Set `EXPO_PUBLIC_APP_URL` to your deployed web app URL (the same value as `APP_URL`) and configure the other `EXPO_PUBLIC_*` values your app uses, such as RevenueCat or maps keys. The names are listed in `.env.example`. Use EAS environment variables (`eas env:create --environment production`; repeat for `preview`) or add values to `build.production.env` and `build.preview.env` in `eas.json`. Profile values override EAS environment variables, even when empty: remove a key from the profile if EAS should supply it. These values are built into the app, so configure them for the build, not only in `apps/mobile/.env`. Use `apps/mobile/.env` when running locally.

**3. Set the version and build numbers.** Set `expo.version` in `app.json`. The exported version is `1.0.0`; for an update, choose a version above the one in your store listings. A new Expo project starts its build numbers again at 1, and both stores reject a build number lower than the last one they received. Before your first update to an existing store listing, run `eas build:version:set` (once for Android, once for iOS) and enter a number above the latest `versionCode` in Google Play Console and the latest build number in App Store Connect. After that, `eas.json` keeps increasing them automatically (`appVersionSource: remote` with `autoIncrement`). If you'd rather manage them yourself, set `appVersionSource` to `local` and edit `android.versionCode` and `ios.buildNumber` in `app.json` before every build.

**4. Android upload key.** For a first publication, use the key EAS creates for your account. For an existing Google Play listing, the new key must be registered before you can upload an update, and requesting it needs admin permission in Play Console. Open the Play app signing page (Protected with Play → Play Store protection → Manage Play app signing), click **Request upload key reset** under Upload key certificate, and upload the certificate for the new key (`eas credentials` → Android → download the keystore, then export the certificate with `keytool -export -rfc`). Expo notes that Google makes the new key valid about 72 hours after it approves the reset, so start early.

If you can't wait for the reset, contact Anything support before the current platform winds down and ask whether your existing upload key can be sent to you. Only the organization owner can request it.

**5. Build and submit.** Run `eas build --platform all`, then `eas submit`. Anything's submit settings used keys that aren't part of the export, so set up your own:

- Android: create a Google Cloud service account, invite it in Play Console (Users and permissions) with permission to release, and add its JSON key with `eas credentials` (or set `serviceAccountKeyPath` in `eas.json` to a local file you never commit). You can also download the build from expo.dev and upload it in Play Console by hand.
- Android submissions go to the **internal testing** track as a **draft** (`submit.production.android` in `eas.json`). Review the draft and promote it to production in Play Console, or change `track` to `production` and `releaseStatus` to `completed`.
- iOS: `eas submit` asks you to sign in with your Apple ID, or you can add your own App Store Connect API key with `eas credentials`. Set `submit.production.ios.ascAppId` in `eas.json` to your app's Apple ID from App Store Connect (App Information → General Information); non-interactive submissions, such as `eas submit --non-interactive` or `eas build --auto-submit --non-interactive` in CI, need it. Non-interactive submissions also can't sign in with your Apple ID: assign an App Store Connect API key to the app first (`eas credentials` → iOS → App Store Connect: Manage your API Key), or set `ascApiKeyPath`, `ascApiKeyIssuerId` and `ascApiKeyId` in `submit.production.ios`, and set `EXPO_TOKEN` in CI to an Expo access token.

**Also check:**

- **Google sign-in:** the app's sign-in screen is your web sign-in page in a web view, and Google blocks sign-in inside web views (error `disallowed_useragent`), so the Google button there can't work. It still works on the website. Hide the button in the app (the app opens the page with `callbackUrl=/api/auth/token`, so the page can tell when to), or move the app's sign-in to the system browser, for example with `expo-web-browser`'s `openAuthSessionAsync`, or to a native Google Sign-In library.
- **Push notifications:** Anything didn't support remote push notifications, and any Expo push tokens your app saved belong to Anything's Expo project, so they won't work with yours. To send push notifications, set up FCM (Android) and APNs (iOS) for your Expo project with `eas credentials`, clear the old tokens, and save the new ones devices report after they update. For Android, `eas credentials` uploads the FCM V1 service account key (Firebase Console → Project settings → Service accounts → Generate new private key). Also download `google-services.json` for your Android package from the Firebase Console (Project settings → Your apps), put it in `apps/mobile`, and set `expo.android.googleServicesFile` in `app.json` to `./google-services.json`. Without it, Android devices never get a push token. If the API key in `google-services.json` is restricted in Google Cloud Console, allow the FCM Registration API and the Firebase Installations API, or devices still never get a token. See [Expo's FCM guide](https://docs.expo.dev/push-notifications/fcm-credentials/).
- **Sign in with Apple:** use your own Services ID and key. Generate the client secret (`APPLE_CLIENT_SECRET`, valid for up to 6 months) from your key, add `<APP_URL>/api/auth/callback/apple` to the Services ID's return URLs, and keep the Sign in with Apple capability on your bundle ID.
- **RevenueCat:** put your RevenueCat public SDK keys in the build values (step 2).
- **Deep links:** keep `expo.scheme` in `app.json` unchanged. Links that point at your old Anything address (password-reset emails, shared links, QR codes) need updating to your new domain.
- **Uploads:** the app uploads to your web app's `/api/upload` route, so `EXPO_PUBLIC_APP_URL` must point at the deployed web app (see File uploads). Store reviewers often test upload screens, so try one before you submit.

To try the app locally, run `yarn expo start` from `apps/mobile`.

## What changed for the export

Code that only worked on Anything (preview tooling, crash and log reporting, analytics, and Anything-specific settings) was removed or replaced:

- Moved `apps/web/src/__create/@auth/create/index.ts` to `apps/web/src/lib/auth-create-compat/index.ts`.
- Moved `apps/web/src/__create/@auth/create/react.tsx` to `apps/web/src/lib/auth-create-compat/react.tsx`.
- `signOut` from `@auth/create/react` (`apps/web/src/lib/auth-create-compat/react.tsx`) now goes to `callbackUrl` after signing out, as it did in V1.
- Removed Anything-only files under `apps/web/src/app/api/__create/`: `check-social-secrets/route.ts`.
- Removed Anything-only files under `apps/web/src/app/account/social-dev-shim/`: `page.tsx`.
- Removed preview-only social sign-in code from `apps/web/src/components/SocialSignInButtons.tsx`.
- `apps/web/src/app/account/signin/page.tsx`, `apps/web/src/app/account/signup/page.tsx`, `apps/web/src/app/account/logout/page.tsx` now only send visitors on to a `callbackUrl` on your app, so a crafted sign-in link can't run script on your app or send visitors to another site.
- `apps/web/next.config.js` now sets `NEXT_PUBLIC_APP_URL` and `NEXT_PUBLIC_CREATE_BASE_URL` from `APP_URL` instead of Anything's host variables.
- `apps/web/src/lib/auth.ts` now derives the auth URL and trusted origins from `APP_URL`.
- `apps/web/src/lib/auth.ts` keeps the sign-in cookies `Secure` with `SameSite=None` unless `BETTER_AUTH_URL` (or else `APP_URL`) starts with `http://`. Then they are `SameSite=Lax` without `Secure`, so browsers keep them on `http://localhost` and on your local network.
- Replaced Anything's Font Awesome Pro kit with the free Font Awesome stylesheet and removed the `/fontawesome` rewrite from `apps/web/next.config.js`.
- File uploads are now handled by the app itself (`apps/web/src/app/api/upload/`, `apps/web/src/lib/uploads/`, `apps/web/src/app/api/utils/upload.ts`) instead of Anything's upload service. They are stored in your database unless you connect S3-compatible storage.
- Replaced the editor's not-found page in `apps/web/src/app/not-found.tsx` with a plain one.
- `apps/web/src/app/api/auth/expo-web-success/route.ts` now sends the Expo web sign-in token only to your app's origins (`BETTER_AUTH_URL`, `APP_URL` and `BETTER_AUTH_TRUSTED_ORIGINS`).
- Renamed environment variables in `apps/web`: `NEXT_PUBLIC_CREATE_ENV` → `NEXT_PUBLIC_APP_ENV`, `NEXT_PUBLIC_CREATE_AUTH_PROVIDERS` → `NEXT_PUBLIC_AUTH_PROVIDERS`.
- The database helpers (`apps/web/src/app/api/utils/sql.ts`, `apps/web/src/lib/auth.ts`, new `apps/web/src/lib/database.ts`) now use the Neon driver only for Neon databases and node-postgres (`pg`) for any other Postgres. `pg` was added to `apps/web/package.json`.
- Pinned Node 22 (`.nvmrc` and `engines` in `package.json`).
- Moved `apps/mobile/src/__create/ErrorBoundary.tsx` to `apps/mobile/src/components/ErrorBoundary.tsx`.
- Moved `apps/mobile/src/__create/placeholder.svg` to `apps/mobile/assets/images/placeholder.svg`.
- Moved `apps/mobile/__create/sentry-expo-router-store-unavailable.js` to `apps/mobile/metro/sentry-expo-router-store-unavailable.js`.
- Replaced the mobile global `fetch` override with `apps/mobile/src/utils/app-fetch.ts`: relative and same-origin URLs go to EXPO_PUBLIC_APP_URL with the user's bearer token.
- Removed Anything's crash reporting, log shipping and preview-only log suppression from `apps/mobile/index.tsx`.
- Removed Anything's error forwarding and preview-only module handling from `apps/mobile/metro.config.js`.
- Removed platform-only request headers from the sign-in WebView in `apps/mobile/src/utils/auth/AuthWebView.tsx`.
- Removed editor preview messaging from `apps/mobile/src/components/ErrorBoundary.tsx`.
- Removed editor preview messaging from `apps/mobile/App.web.tsx`.
- Removed editor preview messaging from `apps/mobile/index.web.tsx`.
- Removed editor preview messaging from `apps/mobile/polyfills/web/statusBar.web.tsx`.
- Replaced the editor's not-found page in `apps/mobile/src/app/+not-found.tsx` with a plain one.
- `apps/mobile/src/utils/useUpload.ts` now uploads to the web app's own `/api/upload` route instead of Anything.
- Renamed environment variables in `apps/mobile`: `EXPO_PUBLIC_CREATE_ENV` → `EXPO_PUBLIC_APP_ENV`, `EXPO_PUBLIC_PROXY_BASE_URL` → `EXPO_PUBLIC_APP_URL`, `EXPO_PUBLIC_BASE_URL` → `EXPO_PUBLIC_APP_URL`.
- Removed Anything-only files under `apps/mobile/__create/`: `handle-resolve-request-error.js`, `report-error-to-remote.js`, `report-error-to-remote.test.js`, `sentry.ts`, `testflight-logger.test.ts`, `testflight-logger.ts`.
- Removed Anything-only files under `apps/mobile/src/__create/`: `analytics.ts`, `anything-menu.ios.tsx`, `anything-menu.tsx`.
- Removed Anything's builder app (`@anythingai/app`) from `apps/mobile/package.json`, with the Tailwind preset and plugins only it used. It only powered the preview menu, and it pulled in an older Expo and packages with known security advisories.
- Pinned `react-native-mmkv`, `@gorhom/bottom-sheet`, `react-native-google-mobile-ads` in `package.json`'s `resolutions`. A stored project keeps the versions it was created with; these are the versions the mobile template builds against, and without them the iOS build fails to compile (see the Mobile app notes).
- Updated `apps/mobile/package.json` dependencies so the native build matches the pins above.
- Raised dependencies with known security advisories to patched releases in `apps/web/package.json`: `better-auth` ^1.6.22 → ^1.7.16, `next` ^16.3.8 → ^16.4.5, `ws` ^8.21.0 → ^8.23.0, `vitest` ^4.1.11 → ^4.1.12.
- Raised dependencies with known security advisories to patched releases in `apps/mobile/package.json`: `zod` 4.1.11 → 4.6.6, `postcss` 8.5.12 → 8.5.23.
- Removed the `yarn.lock` entries locking `@babel/core@7.29.0`, `baseline-browser-mapping@2.10.13`, `better-auth@1.6.22`, `brace-expansion@1.1.13`, `brace-expansion@5.0.5`, `cross-spawn@7.0.6`, `ip-address@10.7.2`, `js-yaml@3.14.2`, `js-yaml@4.1.1`, `lodash@4.17.23`, `next@16.3.8`, `node-forge@1.4.2`, `postcss-selector-parser@6.1.4`, `postcss@8.5.8`, `terser@5.46.1`, `vitest@4.1.11`, `ws@7.5.10`, `ws@8.20.0`, `ws@8.21.0`, `zod@4.3.6`, which have known security advisories, so the first install resolves them to the newest patched release their dependents allow.
- Set `metadataBase` in `apps/web/src/app/layout.tsx` from `APP_URL`, so social preview image URLs are absolute on any host.
- Unlinked `apps/mobile/app.json` from Anything's Expo account: set `slug` to `vera-voice-enhanced-reading-assistant`, set `name` to the project name.
- `apps/mobile/eas.json`: the `production` and `preview` build profiles set `EXPO_PUBLIC_APP_ENV=PRODUCTION`. Configure `EXPO_PUBLIC_APP_URL`, `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY`, `EXPO_PUBLIC_REVENUE_CAT_APP_STORE_API_KEY`, `EXPO_PUBLIC_REVENUE_CAT_PLAY_STORE_API_KEY`, `EXPO_PUBLIC_REVENUE_CAT_TEST_STORE_API_KEY` through EAS environment variables or each profile's `env`. Existing profile values are preserved and take precedence over EAS environment variables.
- Removed `submit.production.android.serviceAccountKeyPath` from `apps/mobile/eas.json` because the required key files aren't part of this export. Set up your own submission credentials (see Mobile app).
- Added `yarn db:setup` (`scripts/setup-dev-database.mjs`), which creates a free development database and loads your data into it (see Database).
- Adapted direct server fetch calls so app-relative URLs use `APP_URL`. Browser requests and absolute URLs keep their existing behavior.

## Analytics

Anything's built-in analytics for your app (page views of your published web app and screen views from your mobile app) stop when you move. If this export has an `analytics/` folder, it holds your past analytics as CSV files; otherwise note the numbers you want to keep from the Analytics page in Anything before the current platform winds down. To keep measuring traffic, add an analytics tool of your choice, for example Vercel Analytics, Plausible or PostHog.

## Icons

The web app now loads icons from the free Font Awesome stylesheet instead of Anything's Font Awesome Pro kit (see `apps/web/src/app/layout.tsx`). Solid, regular and brand icons keep working. Pro-only icons (light, thin, duotone and sharp styles, and some regular icons) won't render. To use Pro icons, create a kit at [fontawesome.com](https://fontawesome.com) and replace the stylesheet link with your kit's.
