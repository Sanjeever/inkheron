# InkHeron

[简体中文](README.zh-CN.md) · [Implementation](docs/implementation.md) · [Changes](CHANGELOG.md)

InkHeron is a single-author Markdown blog for Cloudflare Workers, D1 and R2.
The current development build supports writing, publishing and reading in
English and Simplified Chinese. It has not been qualified on Workers Free.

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

Setup defaults to an empty site. Select **Publish the bilingual sample blog**
to include posts, projects, albums and a profile. Visit `/posts/rain`
for Markdown examples. The public demo password for `/posts/2036` is `river-2036`.
Change it before using the post for private writing. Sync drafts on all devices
before removing samples in **Settings → Site**. Edited content, posts with new
comments and images still in use are kept. Restored samples become ordinary content.

The initial migrations require an empty database. To keep existing development
data, choose a fresh directory with `pnpm db:migrate --persist-to .wrangler/letters`
and set `INKHERON_STATE_DIR=.wrangler/letters` before running `pnpm dev`.

In **Settings → Account**, generate a one-time recovery code and
store it offline. To reset a forgotten password, choose **Use recovery code**
at sign-in and enter your username and code. Changing or resetting the
password signs out all existing sessions. Generate a new code afterwards.
**Settings → Cleanup** checks saved drafts and historical revisions.
Check offline edits on other devices before permanently deleting an image.

## Write and publish

Choose **Write post**. The editor opens in **Live preview**. Use the toolbar
to format text, add links, insert images or fill in a table. Click a table
row to edit it. **More** contains **Source** and, on wider screens, **Split**.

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

The default article URL is `/posts/{slug}`. Change **Post permalink pattern**
in Settings to use a path such as `/journal/{year}/{month}/{slug}`. The next
publication of each post applies the pattern and preserves previous URLs.

## Manage the blog

Open **Manage posts** (…) in **Posts** for notes, tags, series and Trash.
Use **Post settings → Add to series** to pick or create a series. In
**Tags & series**, choose **Add post** next to a series or **New series**
to start one with its first post. Each translation can belong to one series.
Posts go last by default. Expand a series and select a post to change its
order or remove it. Changes take effect immediately. Readers see published
public posts only.

Use **Tags & series → Content** to edit draft tags. **Media** lists saved
references. Select rows in Trash to restore or permanently delete translations.
In the editor, use Ctrl or ⌘ with B, I, K or E for bold, italic, links or code.
Use a `mermaid` fence for diagrams.

Comments and analytics start disabled. Open **Settings → Site** to enable
either. Once enabled, **Comments** appears in the sidebar. Select **Unread**
there to review new submissions.
Approved comments appear below articles with comments enabled. Analytics
shows a 25% random sample of eligible visits over the last 30 days, grouped by UTC date.

Drop images into **Media** or select **Upload images**. **Settings → Site → Import** accepts
Markdown, linked images and ZIP files by drop or file picker. Review the
preview before importing. New entries start as drafts by default.
Manage **Projects, albums & profile** under **Pages**. Reader navigation
shows optional sections with public content in the current language.
Create scoped credentials under **Settings → API tokens**. See [API v1](docs/api.md).

For a VitePress blog, zip the post folders and referenced images together.
For example, `docs/posts/2025/03/04-lake.md` and `docs/en/posts/2025/03/04-lake.md`
form a translation pair. Put `/lake.png` in `docs/public/lake.png`. The preview
flags files under `posts/drafts/`. After publication, supported old paths
such as `/posts/2025/03/04-lake` redirect if the URL changed.

**Settings → Backup** exports an encrypted ZIP with saved content, revisions,
redirects, settings, images, series, comments, extensions and traffic samples.
Keep the backup password separately.
Initialize an empty destination, sign in and select **Restore backup** there.
The destination keeps its administrator. Unsynced local edits and deployment
secrets are excluded. Editor export still downloads a single Markdown file.
Local development data lives under `.wrangler/state`.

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
