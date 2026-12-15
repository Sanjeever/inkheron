# Implementation

[简体中文](implementation.zh-CN.md) · [Home](../README.md)

## Runtime

InkHeron runs one TanStack Start application on Cloudflare Workers.
The Cloudflare Vite plugin stays on 1.x for Wrangler configuration support.
Static Assets serves the client bundle. The Worker handles HTML, feeds,
images and same-origin JSON requests. D1 owns the content. R2 stays private.
There is no separate service or content management CLI.

- `src/server.ts` routes requests and applies response policies.
- `src/server/auth.ts` verifies setup credentials and OPAQUE login proofs.
- `src/server/content.ts` saves drafts, publishes revisions and filters reads.
- `src/server/schema.ts` is the Drizzle schema. Generate migrations with
  `pnpm db:generate --name <name>`. Apply local changes with `pnpm db:migrate`.
- `src/routes/$.tsx` loads public data with a server function. The admin
  application uses session-authenticated endpoints under `/api/v1`.
  [Token API v1](api.md) lists bearer endpoints. Configure API_LIMIT for
  per-client and per-token throttling. Dashboard operations require a session.

## Admin navigation

TanStack Router validates the `tab`, `section` and `edit` search parameters on
`/admin`. For example, `/admin?tab=settings&section=tokens` opens API tokens
after sign-in. Draft links use the translation ID. Browser Back attempts to
save pending editor changes before leaving. Lists adjust page size to the
viewport and use the existing offset queries.

## Publication

A content ID groups translations. Each language has a separate draft, URL,
revision history and publication time. A draft update requires the current
version. A conflicting write returns HTTP 409. The editor stores local changes
in IndexedDB after 300 ms and attempts a sync after five seconds of inactivity
or 30 seconds of continuous input. An open editor can keep working offline.
Each draft stores its own `draft_visibility` and nullable `draft_publish_at`
(epoch milliseconds). Saving these leaves reader access unchanged. The editor
keeps a new reading password in memory until publication.

The editor previews Markdown locally. At publication the Worker renders the
source again with raw HTML disabled, rather than accepting client HTML.
It stores the revision, HTML, attachment references and published pointer in
one D1 batch. The latest 20 published revisions are kept per translation.
The renderer currently limits source to 1.5 MB and output to 1.95 MB.
The production CPU cost of rendering long articles still needs measurement.

Public queries check the current pointer, trash state, visibility and time.
Unlisted posts are readable by URL. Private content is available in the editor.
Requests for images check the live references before reading R2. An image
shared by several posts stays visible while a public or unlisted post uses it.
The Worker reads visibility from D1 before consulting the Cache API. The
internal cache holds rendered HTML by immutable revision ID and published
images by object ID for up to a day. Republishing selects a different revision
and withdrawal closes access immediately. Responses to browsers use
`no-store`. The Server-Timing header reports render and media cache hits.

The home page, archive and notes use a 15-item cursor ordered by publication
time and translation ID. Feeds select five posts. Search uses D1 FTS5 with
trigrams and a quoted literal query. One or two characters use substring
matching. The search API takes `locale` and `q` and returns up to 20 titles,
paths, IDs and excerpts. Publication triggers maintain the index. Reads check
the current revision, date, visibility and language again.

Uploads accept PNG, JPEG, GIF, WebP and AVIF up to 10 MiB. The server compares
the detected format and dimensions with the declared type and checks the byte
count. This checks image headers without decoding all pixels. Each scan in
**Settings → Cleanup** fetches up to 25 files. Deletion checks drafts and retained revisions
again in D1. If R2 deletion fails, scan again to retry the pending deletion.
Local-only drafts on other devices cannot be checked.

## Protected posts and URLs

The browser derives a reading key with PBKDF2-SHA-256, 600,000 iterations and
a fresh salt per password. D1 stores a digest. The derived proof is sensitive.
Use HTTPS and keep request bodies out of logs. After a rate-limited unlock,
an HttpOnly cookie identifies the browser. D1 grants access per translation
for 24 hours. Changing the password, withdrawing, trashing or changing
visibility revokes access. A shared image remains accessible through any
other visible reference. Locked HTML excludes the title, body and attachments.

Post paths end in `{slug}`. Optional `{year}`, `{month}` and `{day}` segments
use the publication date in the site time zone. A D1 trigger reserves old
paths for the same translation. A 308 redirect resolves the current address
directly and stops when the destination becomes unavailable. Protected,
unlisted and private posts stay out of the sitemap, feeds and public search.
Public pages include canonical and social metadata. Public translations
include absolute language alternates.

## Backup and restore

The browser creates a password-encrypted `inkheron-1` ZIP. Entries contain a
manifest, drafts, revision sources and original media. The manifest includes
reading password digests and salts. File names expose opaque IDs. Keep the
archive private. The administrator, session records, reader grants, recovery
code and Worker secrets stay outside the archive.

The manifest requires feature flags and record counts. Each translation
includes its series order, discussion setting and import key. Drafts include
visibility and publication time. Earlier development databases and backups
without these fields are incompatible with the current baseline.
Encrypted pages of 20 records hold comments including read state, daily
aggregates and showcase entries. Tags and media references are rebuilt from
revisions. API tokens and their digests are excluded. Pause edits, moderation
and analytics during export.
The final transaction checks counts, parent links and the empty destination,
including independent uploads and extension records.

Use a newly initialized destination with its own D1 database and R2 bucket.
The Worker checks each record, validates images, regenerates HTML from
Markdown and stages data before committing the D1 changes in a single batch.
The transaction checks that the site is still empty and rebuilds publication
pointers and search indexes. After interruption retry the same file or use
**Clear incomplete restores** in Settings. Check pending image deletions if
R2 cleanup fails. Allow space for both staged and final data, plus the ZIP
in browser memory. Test with representative data before a large restore.

## Interaction and traffic

Only public, live translations accept comments. Guests submit plain text for
approval. The COMMENT_LIMIT binding allows six submissions per minute per IP
at each location. IPs are not stored in D1. To require [Turnstile](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/),
set TURNSTILE_SITE_KEY and the TURNSTILE_SECRET Worker secret together.
Siteverify checks the challenge, hostname and action. Guest rows double as
notifications, with a read timestamp independent of approval.

Analytics counts a random 25% of public GET article requests, honoring DNT
and GPC. D1 stores counts by UTC day, translation and one of four source
categories. No visitor IDs or referrer strings are stored. Reports show raw
sample counts for 30 days and exclude content no longer public. Low traffic
can yield zero samples. [Analytics Engine](https://developers.cloudflare.com/analytics/analytics-engine/pricing/)
includes 100,000 points and 10,000 queries per day on Free. Direct sampling
avoids the [additional account token](https://developers.cloudflare.com/analytics/analytics-engine/sql-api/)
and rollup job. At 10,000 views expect about 2,500 upserts daily plus index
writes. Check actual rows written with all other workloads.

## Imports and extensions

Import up to 100 Markdown files and their local images in one batch. ZIP and
loose inputs share a 64 MiB expanded budget and 300 files. YAML fields include
title, slug, description, tags, type, language, date and published_at. Use ISO
dates with an offset or epoch milliseconds. Match translation_key or id, or
pair `story.en.md` and `story.zh-CN.md`. Relative inline Markdown image links
resolve within the package. Remote URLs are left alone. The preview checks
language, slug, current and historical paths. Re-import never updates a draft.
Retry failed rows in the same tab. A failed publication keeps the saved draft.
Review unused uploads if an import is abandoned.

VitePress archives can pair `posts/` with `en/posts/` under the same root.
Matching paths use Chinese and English unless metadata overrides the language.
Site-relative image links also resolve under the root's `public/` directory.
Files under `posts/drafts/` are excluded. For posts, paths of up to 512
characters with letters, digits and hyphens in each segment can be reserved
in `path_history` without the Markdown extension. A redirect requires a
published destination that passes the usual access checks.

Projects, albums and profiles use `/~projects`, `/~albums` and `/~profile`
under the usual language prefix to avoid collisions with existing permalinks.
Each section has a site switch. Items have a language, display order, public
switch, local library image and HTTP(S) links. Image access requires at least
one visible reference. Hidden entries still protect their images from deletion.

## Writing and reading

Markdown preview runs in a browser worker. Mermaid fences start a separate
worker on demand. Supported beautiful-mermaid diagrams render as isolated SVG
images. Unsupported input and blocks over 12,000 characters retain source.
Revision tags are indexed at publication. Series membership is per translation
and changes immediately. Public directories and adjacent links require a
current, public, due revision outside Trash. Deleting a translation detaches
its uploads. Unreferenced files can then be deleted in Media.

Live preview is the default. CodeMirror styles visible text and displays
images and editable table rows. Active lines reveal text formatting markers.
Source exposes all Markdown. Switching modes preserves the document and undo
history. Use Split or Preview for the full Markdown renderer.

Reading settings apply to article text. Font, size adjustment, line spacing and
desktop width are saved in this browser. Leaving a long article partway through
saves a relative position per translation. Returning readers can resume or
clear it. A link to a specific heading takes precedence. The desktop outline
tracks headings and becomes a collapsible contents list on narrow screens.

## Deployment

Use a dedicated staging Worker first. Configure a D1 database named
`inkheron-db` and its binding `DB`, a private R2 bucket named
`inkheron-media` bound as `MEDIA`, and the rate limiter `AUTH_LIMIT`.
Check the D1 database ID and R2 account subscription before deploying.
The `deploy` script applies remote migrations before publishing the Worker.
Never use it for local tests.

Generate fresh production secrets independently of the development file.
Store a random 32-byte setup key as `INKHERON_SETUP_KEY` and the output
of `pnpm exec opaque create-server-setup` as `OPAQUE_SERVER_SETUP`.
Use the Cloudflare dashboard to manage these secrets. Keep the latter stable.
Remove the setup key after installing the site. Protect the server setup
and database backups separately.

The OPAQUE distribution embeds Wasm. Vite extracts that asset for static
loading on Workers. Check the adapter and rerun the login tests on upgrades.
Passwords are stretched on the client. The server stores a registration
record, short-lived single-use challenges and hashed session tokens.
Changing a password or issuing a recovery code requires a fresh password
proof. A single random 192-bit code is valid until used, replaced or a
password change. D1 stores its SHA-256 digest. Credential changes revoke
sessions, invalidate pending challenges and advance the credential version.

## Resource budget

The public client hydrates the reading area directly. The full router starts
in the admin area. The browser test measures requested JS files and inline
scripts compressed with gzip against a 100,000-byte limit. It also checks
that long article text occurs once in the HTML.

Budget ordinary reads against [Workers limits](https://developers.cloudflare.com/workers/platform/limits/),
[D1 usage](https://developers.cloudflare.com/d1/platform/pricing/) and
[R2 Standard usage](https://developers.cloudflare.com/r2/pricing/).
At 10,000 article views per day with two uncached images per view, expect
30,000 Worker requests per day and up to 600,000 R2 reads over 30 days for
that traffic. Other routes, uploads, bots and storage use additional quota.
Cache hits still need D1 permission checks. In staging, record D1 rows read
and written, database size including FTS and revision history, R2 operations
and stored bytes. Check Worker CPU separately for reads, login and publishing.
Local timings include emulation overhead. They cannot establish billed CPU
or guarantee zero cost.

## Remaining milestones

1. Measure Worker CPU, compressed JS, D1 reads and R2 operations in staging.
   Target 5 ms P95 for ordinary article requests and 100 KB gzip of initial
   JS. Check long posts, authentication and the free plan limits separately.
2. Repeat the local recovery drill in staging with representative data.
