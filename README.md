# InkHeron

[简体中文](README.zh-CN.md) · [Implementation](docs/implementation.md) · [Changes](CHANGELOG.md)

InkHeron is a single-author Markdown blog for Cloudflare Workers, D1 and R2.
The current development build supports writing, publishing and reading in
English and Simplified Chinese. It has not been qualified on Workers Free.

## Start on Cloudflare

[Deploy to Cloudflare](https://deploy.workers.cloudflare.com/?url=https://github.com/Sanjeever/inkheron) uses the public GitHub repository. Enable R2 and choose a new database and a private bucket. Keep the build and deploy commands so the database is initialized.

1. Open `/admin` on your new Worker and select **Generate secrets**. Save the values offline and keep the tab open.
2. In the Cloudflare dashboard, open your Worker and select **Settings → Variables and Secrets**. Add each name and value as a **Secret** and deploy.
3. Return to **Check configuration** and create your blog. Remove `INKHERON_SETUP_KEY` from the Worker afterwards. Keep `OPAQUE_SERVER_SETUP` unchanged.

## Run locally

Use Node.js 24 or newer and pnpm 12. From a fresh checkout, run

```sh
pnpm install --frozen-lockfile
pnpm start:local
```

This creates `.dev.vars` if missing, applies local migrations and opens
`/admin`. Enter `INKHERON_SETUP_KEY` from that file and create the administrator.
The setup form closes once the site exists. Keep the file private and reuse it
on later starts. Losing `OPAQUE_SERVER_SETUP` invalidates the password record.

Start with an empty blog or add one unpublished sample draft.

To start over, stop the dev server and run `pnpm reset:local`. This permanently
deletes the database and uploads in `.wrangler/blog`, keeps `.dev.vars` and
restarts the server with a fresh database. If `INKHERON_STATE_DIR` is set,
the command stops before deleting any data.

The initial migrations require an empty database. Development databases and
backups without the password listing settings are incompatible.
For another location, run `pnpm exec wrangler d1 migrations apply DB --local --persist-to <directory>`
and set `INKHERON_STATE_DIR` to the same directory before running `pnpm dev`.

In **Settings → Account**, generate a one-time recovery code and
store it offline. To reset a forgotten password, choose **Use recovery code**
at sign-in and enter your username and code. Changing or resetting the
password signs out all existing sessions. Generate a new code afterwards.
**Media → Cleanup** checks saved drafts and historical revisions.
Check offline edits on other devices before permanently deleting an image.

## Write and publish

Choose **Write post**. The editor opens in **Live preview**. Use the toolbar
to format text, add links, insert images or fill in a table. Click a table
row to edit it. **More** contains **Source** and, on wider screens, **Split**.
In ordinary paragraphs, Enter starts a paragraph and Shift+Enter inserts a line break.
Select lines to make a list. Pasting formatted text keeps headings, emphasis and links.

Set visibility and publication time in **Post settings**. Both are saved
with the draft. Check the audience on the publish button before publishing.
Editing a draft leaves the published revision intact.

Open **Revision history** to read an earlier version. Select **Show changes**
to compare it with the draft, including unsaved edits, inline or side by side.
Loading a revision replaces the draft's title, description, tags and body.

For password protection, enter at least eight characters when publishing.
Drafts do not store the reading password.
Leaving it blank on a protected post keeps the current
one. An unlocked browser can read the post and its images for 24 hours.

**List publicly** is on by default for password-protected posts and pages.
Posts appear on the home page and in the archive. Pages appear in the
navigation. A lock marks each protected title. Clear the checkbox to hide the link.
The change takes effect when you publish.

The default article URL is `/posts/{slug}`. Change **Post permalink pattern**
in **Settings → Advanced** to use a path such as `/journal/{year}/{month}/{slug}`. The next
publication of each post applies the pattern and preserves previous URLs.

## Manage the blog

Open **Admin dashboard** next to RSS in the footer to return to `/admin`.

Enable **Show translation tools on this device** under **Settings → Advanced**
to create a second language version from the post or page list.
Edit tags in **Post settings**. **Media** lists saved
references. Select rows in Trash to restore or permanently delete translations.
In the editor, use Ctrl or ⌘ with B, I, K or E for bold, italic, links or code.
Use a `mermaid` fence for diagrams.

Enable comments in **Settings → Site**. Use **Comments → Unread** to review
submissions. Approved comments appear below articles that allow comments.

Drop images into **Media** or select **Upload images**. **Settings → Data → Import** accepts
Markdown, linked images and ZIP files by drop or file picker. Review the
preview before importing. New entries start as drafts by default.
Files flagged for embedded HTML or components stay in drafts for layout review, even when publishing the batch.
Drafts and files with restricted visibility also stay unpublished. The button shows how many files will be published.

Use **Pages** for an About page, a project portfolio or a collection. Public pages appear in the navigation for their language.
When the page list is empty, **Start with an About page** opens a draft with your author name.

For a VitePress blog, zip the post folders and referenced images together.
For example, `docs/posts/2025/03/04-lake.md` and `docs/en/posts/2025/03/04-lake.md`
form a translation pair. Put `/lake.png` in `docs/public/lake.png`. The preview
flags files under `posts/drafts/`. After publication, supported old paths
such as `/posts/2025/03/04-lake` redirect if the URL changed.

**Settings → Data → Export Markdown and images** downloads an unencrypted ZIP.
It includes the latest synced drafts, even private and trashed items, with
relative links to the included images. Keep this file private.

**Settings → Data** exports an encrypted ZIP with saved content, revisions,
redirects, settings, images and comments.
Keep the backup password separately.
Initialize an empty destination, sign in and select **Restore backup** there.
The destination keeps its administrator. Unsynced local edits and deployment
secrets are excluded. Editor export still downloads a single Markdown file.

## Check a build

```sh
pnpm verify
pnpm exec playwright install chromium
pnpm test:e2e
```

Browser tests start three local Workers with separate D1 and R2 storage for sample setup and
the backup and restore drill. Set
`PLAYWRIGHT_CHANNEL=chrome` to use an installed Chrome instead. Set
`INKHERON_SAMPLE` to the path of a long Markdown article to replace the
generated long-text test case. Use a non-sensitive local sample.

This project is under development. Read the [deployment requirements](docs/implementation.md#deployment)
before connecting a Cloudflare account. The source code is available under [MIT](LICENSE).
