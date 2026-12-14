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
  These endpoints are under development. No stable token API is available yet.

## Publication

A content ID groups translations. Each language has a separate draft, URL,
revision history and publication time. A draft update requires the current
version. A conflicting write returns HTTP 409. The editor stores local changes
in IndexedDB after 300 ms and attempts a sync after five seconds of inactivity
or 30 seconds of continuous input. An open editor can keep working offline.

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
Dynamic responses use `no-store` until version-aware caching is tested.
Search fetches the public Markdown for the selected language on demand.

## Writing and reading

The Live preview mode uses CodeMirror syntax nodes to style headings, emphasis,
links and inline code within the viewport. Lines under the cursor or selection
keep their markers. Switching modes leaves the document and undo history
intact. Use Split or Preview for the full Markdown renderer.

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
Remove the setup key after installing the site. There is no password reset
flow in this build. Protect the server setup and database backups separately.

The OPAQUE distribution embeds Wasm. Vite extracts that asset for static
loading on Workers. Check the adapter and rerun the login tests on upgrades.
Passwords are stretched on the client. The server stores a registration
record, short-lived single-use challenges and hashed session tokens.

## Remaining milestones

1. Measure Worker CPU, compressed JS, D1 reads and R2 operations in staging.
   Target 5 ms P95 for ordinary article requests and 100 KB gzip of initial
   JS. Check long posts, authentication and the free plan limits separately.
2. Complete account recovery, password-protected articles, attachment validation,
   custom permalinks, redirects, search indexing and publication cache control.
3. Complete the editor, series, tag pages, diagrams and media
   library. Add optional moderated comments, Turnstile, Analytics Engine and
   daily D1 rollups. Keep notifications in the dashboard.
4. Add scoped API tokens, batch import, full backups and restore drills.
   Implement optional projects, album wall and profile extensions.
