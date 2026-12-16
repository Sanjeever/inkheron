# Implementation

[简体中文](implementation.zh-CN.md) · [User guide](../README.md) · [Changelog](../CHANGELOG.md)

## Runtime

One TanStack Start application runs on Cloudflare Workers. Static Assets
serves the client bundle. The Worker handles HTML, feeds, images and
same-origin requests under `/api/v1`. D1 holds content, access rules and site
settings. Private R2 keeps images behind the same access checks as the pages
that reference them.

The [build](../vite.config.ts) uses the Wrangler-compatible Cloudflare Vite
plugin line so development and deployment share one binding configuration.
Check that contract before changing the plugin's major version.

Reading pages use ordinary links. The server sends article HTML once and
the [client](../src/client.tsx) hydrates the reading area from it. This
keeps the admin router and a second copy of long articles out of the initial
reading payload. The dashboard uses the full router so browser history can
restore the editor or a specific settings tab.

## Local development

Use the Node.js version in [CI](../.github/workflows/verify.yml) and the pnpm
version in [package.json](../package.json). From a fresh checkout run

```sh
pnpm install --frozen-lockfile
pnpm start:local
```

[Local setup](../scripts/init-local.mjs) creates `.dev.vars` if missing,
applies local migrations and opens `/admin`. Use `INKHERON_SETUP_KEY` from
that file to initialize the administrator. Keep the file private. An existing
password depends on the original `OPAQUE_SERVER_SETUP`.

For separate storage, run `pnpm init:local` if the file is absent. Run
`pnpm exec wrangler d1 migrations apply DB --local --persist-to <directory>`,
set `INKHERON_STATE_DIR` to that directory and run `pnpm dev`.

**Destructive reset.** Stop the development server before running
`pnpm reset:local`. It permanently deletes the default database and uploads
in `.wrangler/blog`, preserves `.dev.vars` and restarts with a fresh database.
It refuses to run with `INKHERON_STATE_DIR` set.

## Database upgrades

The rolling compatibility baseline is [775c6ce](https://github.com/Sanjeever/inkheron/commit/775c6ce).
Earlier development databases and backups missing password listing fields
are incompatible. Preserve the originals for a separate migration.

Update the [Drizzle schema](../src/server/schema.ts), run
`pnpm db:generate --name <name>` and inspect the SQL. Preserve applied
[migrations](../migrations), including custom triggers. Use `pnpm db:migrate`
for the default local database.

Users may skip many commits. The [database tests](../tests/database.test.ts)
cover empty installation and upgrades from a populated baseline. Keep the
previous Worker functional against the new schema. Deployment can fail after
D1 succeeds, and rolling back a Worker leaves the migrated schema in place.

## Publication and access

Translations share a content ID. Each has its own draft, URL, publication
time and revision history. The [editor](../src/client/editor.tsx) keeps local
changes in IndexedDB and attempts server saves after a pause, periodically
during editing and when connectivity returns. A stale draft version produces
HTTP 409 so another session cannot silently overwrite newer work.

The Worker renders Markdown with raw HTML disabled because client HTML is
untrusted. A single D1 batch publishes the revision, HTML, image references
and current pointer together. See the [publication code](../src/server/content.ts)
for retention and render limits and the [shared schemas](../src/shared/content.ts)
for draft limits and permalink rules.

Public reads check the current revision, publication time, trash state and
visibility. Listed password-protected entries expose a link and title, plus
a date for posts. Search, tags, sitemaps and feeds exclude protected,
unlisted and private content. Old paths remain reserved for the translation.
A 308 redirect points directly to the current path while it is accessible.

The browser [derives a key](../src/shared/reader-key.ts) with a fresh salt for
each new reading password. D1 stores a digest. Treat proofs as sensitive,
use HTTPS and keep request bodies out of logs. An HttpOnly cookie identifies
the browser. [Grants](../src/server/reader.ts) apply per translation.
[Triggers](../migrations/0001_triggers.sql) revoke them on password change,
withdrawal, trash or a change away from password protection.

Access checks precede [cache reads](../src/server/cache.ts). Immutable revision
and object IDs allow reuse without caching permission decisions. Browser
responses for pages and images use `no-store`. Server-Timing reports render
and media cache hits. A shared image stays accessible through any other
authorized reference, including an active site icon.

The home page and archive use publication time and translation ID as a cursor
so ties have a stable order. Search uses quoted FTS5 trigram queries and
substring matching for shorter terms. [Search and listings](../src/server/content.ts)
check language and visibility even when an index already contains the text.
Public articles expose canonical URLs, social metadata and alternates for
public translations through the [reading route](../src/routes/$.tsx).

Markdown previews run off the main thread. [Mermaid diagrams](../src/client/diagrams.ts)
use a separate, time-limited worker and render SVGs as images. The source
remains readable if rendering fails.

## Images and comments

The [upload policy](../src/shared/images.ts) applies to logos, favicons and
article images. The [media handler](../src/server/media.ts) checks byte count,
headers, dimensions and declared type without decoding every pixel. Deleting
a translation leaves uploads available for reuse. Cleanup checks site icons,
synced drafts and retained revisions. If R2 deletion fails, scan again and
select the pending image to retry deletion.

Comments require a live public translation with both site and entry comments
enabled. Approval and read state are independent. [Moderation](../src/server/comments.ts)
uses the per-location IP limiter in [Wrangler](../wrangler.jsonc) without
storing IPs in D1. To require [Turnstile](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/),
configure `TURNSTILE_SITE_KEY` and the Worker secret `TURNSTILE_SECRET` together.
The Worker checks the challenge, hostname and action. Partial configuration
blocks submissions.

## Imports and backups

[Import preparation](../src/client/import-files.ts) defines file limits,
path checks and language inference. Front matter takes precedence over file
suffixes and directory conventions. Use `language` and a common `translation_key`
or `id` to pair translations in one batch. Use an ISO timestamp with a time
zone or Unix milliseconds for `published_at` or `date`. See the [VitePress
examples](../tests/content.test.ts) for pairing, images and excluded drafts.
The server [checks conflicts](../src/server/imports.ts) again before saving.

[Markdown export](../src/client/files.ts) marks working copies as drafts,
preserves visibility and listing preferences and omits reading passwords.
For history and settings, follow the [backup guide](../README.md#backup-and-restore).
The [archive schema](../src/shared/archive.ts) defines the manifest and counts.
Earlier `inkheron-1` archives without `show_attribution` restore with credit enabled.
File names reveal opaque IDs. The manifest contains reading password digests
and salts, so keep the archive private.

[Restore](../src/server/backup.ts) stages validated records, rebuilds HTML
from Markdown and commits D1 changes in one batch. The database rechecks
destination emptiness, counts and references. R2 writes occur separately.
Allow space for staged and final data and enough browser memory for the ZIP.
Test large restores with representative data in isolation.

## Deployment

Follow the [installation steps](../README.md#start-on-cloudflare) for resource
names and build commands. The intended production source for `fromlian.top`
is **Sanjeever/inkheron → main**. Other owners connect their forks.
Verify the Git connection, production branch and domains in Cloudflare.

Keep [binding names](../wrangler.jsonc) stable. For multiple sites in one
account, give each Worker, database and bucket distinct names and reflect
them in the corresponding fork. Check the target resources and the build
token's D1 migration and deployment permissions before connecting Git.
Use separate storage and secrets for staging or previews.

[Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/)
runs independently of GitHub checks. Test before merging. The [deployment
script](../package.json) applies remote migrations before publishing.
Never run it during local verification. The build uses `WORKERS_CI_COMMIT_SHA`
when available to identify deployed code.

Generate production secrets independently of local development. Registration
submits the setup key. The OPAQUE server setup goes directly into Worker secrets.
[Vite](../vite.config.ts) extracts the embedded OPAQUE Wasm for static loading
on Workers. Recheck that adapter and login tests on dependency upgrades.
Changing credentials invalidates sessions, pending challenges and the recovery code.

## Verification

Follow the [CI workflow](../.github/workflows/verify.yml) for installation,
checks, Chromium setup and browser tests. Skip secret initialization when
`.dev.vars` already exists. [Playwright](../playwright.config.ts) uses isolated
local Workers for publishing, restore and sample setup. Set `PLAYWRIGHT_CHANNEL=chrome`
to use installed Chrome. Set `INKHERON_SAMPLE` to a non-sensitive long Markdown
file to override the generated article.

The [publishing test](../tests/publishing.spec.ts) enforces a gzip budget for
reading scripts and checks that long article text occurs once in HTML.
Local tests cannot predict hosting cost. In staging, measure CPU for ordinary
reads (target p95 of 5 ms), long posts, sign-in and publishing. Check
[Worker limits](https://developers.cloudflare.com/workers/platform/limits/),
[D1 rows and storage](https://developers.cloudflare.com/d1/platform/pricing/)
and [R2 operations](https://developers.cloudflare.com/r2/pricing/). Even a
cached image request performs a D1 permission check.
