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

## Admin navigation

TanStack Router validates the `tab`, `section` and `edit` search parameters on
`/admin`. For example, `/admin?tab=settings&section=account` opens the account settings
after sign-in. Draft links use the translation ID. Browser Back attempts to
save pending editor changes before leaving. Lists adjust page size to the
viewport and use the existing offset queries.

## Publication

A content ID groups translations. Each language has a separate draft, URL,
revision history and publication time. A draft update requires the current
version. A conflicting write returns HTTP 409. The editor stores local changes
in IndexedDB after 300 ms and attempts a sync after five seconds of inactivity
or 30 seconds of continuous input. An open editor can keep working offline.
Each draft stores `draft_visibility`, `draft_password_listed` and nullable `draft_publish_at`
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

The home page and archive use a 15-item cursor ordered by publication
time and translation ID. Feeds select five posts. Search uses D1 FTS5 with
trigrams and a quoted literal query. One or two characters use substring
matching. The search API takes `locale` and `q` and returns up to 20 titles,
paths, IDs and excerpts. Publication triggers maintain the index. Reads check
the current revision, date, visibility and language again.

Uploads accept PNG, JPEG, GIF, WebP and AVIF up to 10 MiB. The server compares
the detected format and dimensions with the declared type and checks the byte
count. This checks image headers without decoding all pixels. Each scan in
**Media → Cleanup** fetches up to 25 files. Deletion checks site icons, drafts and retained revisions
again in D1. If R2 deletion fails, scan again to retry the pending deletion.
Local-only drafts on other devices cannot be checked.

In **Settings → Site**, choose a logo and a favicon independently. Both use
the media formats and size limit above. Square PNGs work well at small sizes.
Preview changes locally, then select **Save** to upload the images and publish
the settings. **Restore default** takes effect on save. The admin area keeps
the InkHeron icons. Each active site image is public, including on password
prompts. Replaced images stay in Media and follow their remaining references.

## Protected posts and URLs

When publishing with a password, the Worker copies the saved draft's
`draft_password_listed` flag to `password_listed`. A value of `1` lists posts
on the home page and in the archive, and pages in the navigation for their language.
Lists show a lock, title, URL and publication date for posts. The query omits
protected descriptions, tags and attachments. Tag indexes include public content only.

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

The manifest requires feature flags, record counts and both site image fields
(`logo_id`, `favicon_id`). Each holds a media ID or `null` for the default.
New backups include `site.show_attribution` (0 or 1). Earlier `inkheron-1`
archives without the field restore with the footer credit enabled.
Each translation requires its discussion setting, import key and `password_listed`.
Drafts require visibility, publication time and `draft_password_listed`.
Encrypted pages store 20 comments each, including read state. Restore rebuilds
tags and image references from revisions. Pause edits and moderation during export.
The final transaction checks counts, parent links and the empty destination,
including independent uploads.

Use a newly initialized destination with its own D1 database and R2 bucket.
The Worker checks each record, validates images, regenerates HTML from
Markdown and stages data before committing the D1 changes in a single batch.
The transaction checks that the site is still empty and rebuilds publication
pointers and search indexes. After interruption retry the same file or use
**Clear incomplete restores** in Settings. Check pending image deletions if
R2 cleanup fails. Allow space for both staged and final data, plus the ZIP
in browser memory. Test with representative data before a large restore.

## Comments

Only public, live translations accept comments. Guests submit plain text for
approval. The COMMENT_LIMIT binding allows six submissions per minute per IP
at each location. IPs are not stored in D1. To require [Turnstile](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/),
set TURNSTILE_SITE_KEY and the TURNSTILE_SECRET Worker secret together.
Siteverify checks the challenge, hostname and action. Guest rows double as
notifications, with a read timestamp independent of approval.

## Imports

Import up to 100 Markdown files and their local images in one batch. ZIP and
loose inputs share a 64 MiB expanded budget and 300 files. YAML fields include
title, slug, description, tags, type, language, date and published_at. Use ISO
dates with an offset or epoch milliseconds. Match translation_key or id, or
pair `story.en.md` and `story.zh-CN.md`. Relative inline Markdown image links
resolve within the package. Remote URLs are left alone. The preview checks
language, slug, current and historical paths. Re-import never updates a draft.
The importer flags HTML blocks and inline tags outside code and saves these files as drafts for review.
Markdown exports contain the current working copy with `draft: true`, `visibility` and `password_listed` (0 or 1). Batch publication skips drafts and any entry whose visibility is restricted. Reading passwords stay out of Markdown.
Retry failed rows in the same tab. A failed publication keeps the saved draft.
Review unused uploads if an import is abandoned.

VitePress archives can pair `posts/` with `en/posts/` under the same root.
Matching paths use Chinese and English unless metadata overrides the language.
Site-relative image links also resolve under the root's `public/` directory.
Files under `posts/drafts/` are excluded. For posts, paths of up to 512
characters with letters, digits and hyphens in each segment can be reserved
in `path_history` without the Markdown extension. A redirect requires a
published destination that passes the usual access checks.

## Writing and reading

Markdown preview runs in a browser worker. Mermaid fences start a separate
worker on demand. Supported beautiful-mermaid diagrams render as isolated SVG
images. Unsupported input and blocks over 12,000 characters retain source.
Revision tags are indexed at publication. Public tag directories require a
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

Connect [Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/) to your GitHub fork.
The maintainer's site `fromlian.top` uses the upstream `Sanjeever/inkheron` repository directly.
Keep custom domains in Cloudflare. Select `main` as the production branch and disable preview builds
unless you have isolated preview storage. GitHub verification and Workers Builds run independently.
Test changes before merging. Workers Builds provides `WORKERS_CI_COMMIT_SHA` for the build identifier.

Use Node.js 24 and the pnpm version in `package.json`. Match the Worker name to
`wrangler.jsonc`. Before connecting the repository, create `inkheron-db` (D1 binding `DB`)
and `inkheron-media` (private R2 binding `MEDIA`). Keep `AUTH_LIMIT` and `COMMENT_LIMIT`.
For a second site in the same account, choose distinct Worker, database and bucket names
and update those names in your fork. Preserve the binding names. Check the target database
and bucket before the first build. Give the deployment token access to migrate D1 and deploy the Worker.

Leave the build command empty. Use `pnpm run deploy` as the production deploy command.
It builds once, applies pending remote D1 migrations and deploys the Worker on success.
Never run it for local tests. If deployment fails after migration, check the build logs
and fix the deployment. Rolling back Worker code leaves the database at its migrated schema.

The rolling baseline is [775c6ce](https://github.com/Sanjeever/inkheron/commit/775c6ce).
Keep applied migrations immutable and append new ones. Cover both a fresh database and a populated
baseline in tests. Plan schema changes so the previous Worker continues to serve requests
during migration. For staging, use a separate Worker, database, bucket and secrets.

On an empty site, `/admin` lists missing secret names and can generate their values in memory. The generated server setup stays in the browser until the owner copies it to Cloudflare. Only the setup key is submitted to InkHeron during registration.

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
