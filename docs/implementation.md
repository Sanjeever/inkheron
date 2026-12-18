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

Reading pages use ordinary links. The [client](../src/client.tsx) reuses
server-rendered article bodies and archive lists during hydration. The server
does not serialize a second copy of either in the page data. Archive links
and year anchors work without JavaScript. The [admin route](../src/routes/admin.tsx) renders its startup
screen on the server. Only the browser imports the dashboard, editor and
import tools. The full router restores the editor or a specific settings tab
from browser history.

The [shared stylesheet](../src/styles.css) includes typography for both
published articles and previews. The [reading page](../src/routes/__root.tsx)
and [dashboard](../src/routes/admin.tsx) link their own stylesheets in HTML.
Editor styles load with the [editor](../src/client/editor.tsx).

Prefer Tailwind utilities in JSX and use [theme tokens](../src/styles/theme.css)
for colors, fonts, radii and shadows. Use BEM names such as `entry__title` and
`entry--post` for custom component styles. Keep generated Markdown and
third-party editor markup scoped to their containers.

Tailwind scans shared components and routes in the shared stylesheet.
The [reader](../src/styles/reader.css), [dashboard](../src/styles/admin.css)
and [editor](../src/styles/editor.css) each scan their own components with
`@source`. When adding an editor component, keep the editor include and
dashboard exclusion in sync.

Route loaders finish before rendering, and the dashboard starts with a
static loading screen. The [Worker](../src/server.ts) uses TanStack Start's
full-document renderer to avoid merging hydration scripts into a stream of
small chunks. This buffers the HTML until rendering completes. Revisit that
trade-off if a route introduces deferred data or server-side Suspense.

## Local development

Use the Node.js version in [CI](../.github/workflows/verify.yml) and the pnpm
version in [package.json](../package.json). From a fresh checkout run

```sh
pnpm install --frozen-lockfile
pnpm start:local
```

[Local setup](../scripts/init-local.mjs) creates `.dev.vars` if missing,
applies local migrations and opens `/admin`. Use `OPAQUE_SERVER_SETUP` from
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
time and revision history. The [editor](../src/client/editor.tsx) delegates
[draft sync](../src/client/draft-sync.ts) to a hook that stores edits in IndexedDB
and queues saves after a pause, periodically during editing and when connectivity
returns. If the author keeps typing during a save, the draft retains those edits
and takes the acknowledged version number for the next save. A stale version produces
HTTP 409 so another session cannot silently overwrite newer work.

The Worker renders Markdown with raw HTML disabled because client HTML is
untrusted. A single D1 batch publishes the revision, HTML, image references
and current pointer together. See the [publication code](../src/server/publication.ts)
for retention and render limits and the [shared schemas](../src/shared/content.ts)
for draft limits and permalink rules.

Public reads check the current revision, publication time, trash state and
visibility. Search, tags, sitemaps and feeds include only public entries.
Old paths remain reserved for the translation.
A 308 redirect points directly to the current path while it is accessible.

Earlier password-protected entries stay inaccessible to readers. The editor
opens protected drafts as private. Republishing replaces the previous access
rule and clears the old reading credential.

Access checks precede [cache reads](../src/server/cache.ts). Immutable revision
and object IDs allow reuse without caching permission decisions. Browser
responses for pages and images use `no-store`. Server-Timing reports render
and media cache hits. A shared image stays accessible through any other
authorized reference, including an active site icon.

The home page paginates by publication time and translation ID. It reads
descriptions from current published revisions without loading Markdown. The
[homepage collage](../public/herbarium.webp) appears alongside the first post
on page one. It combines three CC0 works, Mary Altha Nims’s
[Magnolia](https://clevelandart.org/art/1934.136),
William Morris’s [Honeysuckle](https://clevelandart.org/art/1937.697) and
Anna Atkins’s [Scolopendrium Vulgare](https://clevelandart.org/art/1995.26).
The full archive groups posts by year. Its [covering index](../migrations/0004_archive_title.sql)
lets D1 read published titles without fetching the Markdown for every revision.
Search looks up quoted FTS5 trigram hits by
current revision. For one or two characters it matches substrings directly
in the visible revisions to avoid rescanning the full-text index for each post.
[Search and listings](../src/server/public-content.ts)
check language and visibility even when an index already contains the text.
Public articles expose canonical URLs, social metadata and alternates for
public translations through the [reading route](../src/routes/$.tsx).

The [visual editor](../src/client/visual-document.ts) shares the publication
parser's [Markdown extensions](../src/shared/markdown-extensions.ts). It checks
conversion back to Markdown before switching modes. Formulas and diagrams keep
their source in the document. Tips and details contain editable blocks.

Reading pages link the KaTeX stylesheet in the HTML when the published
article contains rendered math. Formulas work with JavaScript disabled.
Markdown previews run off the main thread. [Mermaid diagrams](../src/client/diagrams.ts)
use a separate, time-limited worker and render SVGs as images. Reading pages
load the renderer when a diagram approaches the viewport. The source
remains readable before rendering or if rendering fails.

## Images

The [upload policy](../src/shared/images.ts) applies to logos, avatars and
article images. The [media handler](../src/server/media.ts) checks byte count,
headers, dimensions and declared type without decoding every pixel. Deleting
a translation leaves uploads available for reuse. Cleanup checks site icons,
synced drafts and retained revisions. If R2 deletion fails, scan again and
select the pending image to retry deletion.

## Imports and backups

[Import preparation](../src/client/import-files.ts) defines file limits,
path checks and language inference. Front matter takes precedence over file
suffixes and directory conventions. Use `language` and a common `translation_key`
or `id` to pair translations in one batch. Use an ISO timestamp with a time
zone or Unix milliseconds for `published_at` or `date`. See the [VitePress
examples](../tests/imports.test.ts) for pairing, images and excluded drafts.
The server [checks conflicts](../src/server/imports.ts) again before saving.

[Markdown export](../src/client/files.ts) marks working copies as drafts,
and retains their visibility. Earlier password drafts export as private.
For history and settings, follow the [backup guide](../README.md#backup-and-restore).
The [archive schema](../src/shared/archive.ts) defines the manifest and counts.
Earlier `inkheron-1` archives without `show_attribution` restore with credit enabled.
Old comments, icon references and path templates remain in D1 and encrypted
backups for rollback. Older manifests can contain reading password digests
and salts. Keep archives private.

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

Generate the production secret independently of local development. The
[browser](../src/client/login.tsx) submits a derived setup proof. Store the
original `OPAQUE_SERVER_SETUP` in Worker secrets and retain it across updates.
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

The [publishing checks](../tests/reading-checks.ts) enforce a gzip budget for
reading scripts. The [reader test](../tests/reader.spec.ts) checks that long
article text occurs once in HTML.
Local tests cannot predict hosting cost. In staging, measure CPU for ordinary
reads (target p95 of 5 ms), long posts, sign-in and publishing. Check
[Worker limits](https://developers.cloudflare.com/workers/platform/limits/),
[D1 rows and storage](https://developers.cloudflare.com/d1/platform/pricing/)
and [R2 operations](https://developers.cloudflare.com/r2/pricing/). Even a
cached image request performs a D1 permission check.
