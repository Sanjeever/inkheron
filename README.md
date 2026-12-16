# InkHeron

[简体中文](README.zh-CN.md) · [Local development](docs/implementation.md#local-development) · [Implementation](docs/implementation.md) · [Changelog](CHANGELOG.md)

InkHeron is a single-author Markdown blog for English and Simplified Chinese.
Write and manage the site in your browser. Your Cloudflare account runs the
application on Workers, stores articles and settings in D1 and keeps images
in private R2. Costs depend on [usage](docs/implementation.md#verification).
The workload on Workers Free still needs testing.

## Start on Cloudflare

1. [Fork InkHeron](https://github.com/Sanjeever/inkheron/fork). Copying just `main` is enough.
2. Create an empty D1 database named `inkheron-db` and a private R2 bucket named `inkheron-media` to match the [Wrangler configuration](wrangler.jsonc). If a name is taken, review [multi-site deployment](docs/implementation.md#deployment) to avoid connecting another site's storage.
3. In Workers & Pages, create an application, connect GitHub and select your fork. Use `inkheron` for the Worker name and `main` for the production branch. Leave the build command blank. Set the deploy command to `pnpm run deploy`. Disable builds for other branches.
4. Open `/admin` on the new Worker and select **Generate secrets**. Save the values offline and keep the tab open. In Cloudflare, open the Worker's **Settings → Variables and Secrets**. Add each name and value as a **Secret** and deploy.
5. Return to **Check configuration** and create your administrator account and blog. You can include one unpublished sample draft. Remove `INKHERON_SETUP_KEY` from the Worker afterwards. Keep `OPAQUE_SERVER_SETUP` unchanged. Losing it invalidates the stored password credential.

Generate a one-time recovery code in **Settings → Account** and store it offline.
If you forget your password, choose **Use recovery code** at sign-in. Changing or
resetting a password invalidates old sessions and the recovery code. Generate a new code afterwards.

## Update your blog

InkHeron delivers rolling updates on `main`. You choose when to sync your fork.

1. Review the [changelog](CHANGELOG.md) and [export an encrypted backup](#backup-and-restore).
2. Select `main` in your GitHub fork and click **Sync fork → Update branch**. If GitHub reports conflicts, review and preserve your configuration changes.
3. With the setup above, Cloudflare builds the updated branch, migrates D1 and deploys the Worker. Keep the existing database, bucket and secrets. Check the deployment in Cloudflare, then verify your articles and images. **Settings → Advanced** shows the Workers Builds commit and build time.

Independent clones may lack **Sync fork**. Check the upstream repository shown
on GitHub and the branch connected in Cloudflare.

## Site and comments

Select **Admin dashboard** next to RSS in the footer to open `/admin`.

- **Settings → Site** controls the site name, author, logo and favicon. Square PNGs work well. Saved icons appear publicly, including on password prompts. The dashboard keeps the InkHeron icons. The footer credit is enabled by default. Clear **Show “Built with InkHeron” in the footer** and save to hide it.
- **Settings → Site → Comments** opens the moderation page. Select **Enable comments** to add **Comments** to the main navigation. Use **Pending** to moderate submissions and **Unread** to catch up. The **Allow comments** checkbox in the editor takes effect immediately for a public entry.
- **Media → Cleanup → Scan** lists unreferenced images. Check unsynced drafts on all devices before permanently deleting an image.

## Write and publish

The first time you choose **Write post**, the editor opens in **Live preview**.
Use the toolbar to insert images, links and tables. Click a table row to edit it.
**More** includes **Source** and, on wider screens, **Split**. The editor remembers
your choice of Live preview or Source. In ordinary paragraphs, Enter starts a
paragraph and Shift+Enter inserts a line break. Use Ctrl or ⌘ with B, I, K or E
for bold, italic, links or inline code. Use a `mermaid` fence for diagrams.
Source stays visible if rendering fails.

You can keep writing offline in an open editor. Let local changes sync before
switching devices. In Trash, select entries to restore or permanently delete.

Edit tags, visibility and publication time in **Post settings**. Saving a draft
leaves the published content unchanged. You can schedule an initial publication.
Scheduling a replacement for a live entry is unavailable.
In **Revision history**, select **Show changes** to compare a version with the
draft, including unsaved edits, inline or side by side. Loading a revision
replaces the draft title, description, tags and body. Publish again to update the live entry.

- **Visibility.** Choose public, unlisted, private or password-protected access. Use at least eight characters for a new reading password. Drafts omit the password. Leave the field empty to keep an existing one. Unlocking grants access to that translation for 24 hours.
- **List publicly** is enabled by default for protected entries. A post title and lock appear on the home page and in archives. Pages appear in navigation for their language. Clear the checkbox and publish to hide the link.
- **Pages and translations.** Publish a profile or portfolio from **Pages**. An empty list offers an About page template. To create translations, enable **Show translation tools on this device** in **Settings → Advanced** and save.
- **Links.** Post paths default to `/posts/{slug}`. Change **Post permalink pattern** in **Settings → Advanced**, for example to `/journal/{year}/{month}/{slug}`. Dates use the site time zone. Each post adopts the new pattern on its next publication and retains redirects from earlier URLs.

Readers can adjust font, size, line spacing and desktop width. The browser saves
reading preferences and progress in long articles. A link to a heading takes
precedence over the saved position. The desktop outline follows the current
heading. On narrow screens, expand the contents list to jump to a heading.

## Import and export Markdown

In **Settings → Data → Import**, select or drop Markdown, linked images and ZIP
files. Review the preview before confirming. Entries start as drafts by default.
Even with batch publication enabled, flagged HTML, drafts and restricted content
stay in drafts. Conflicts leave existing drafts intact. Retry failed rows in the
same tab. A failed publication keeps the saved draft.

For VitePress, include articles and images in one ZIP. For example,
`docs/posts/2025/03/04-lake.md` and `docs/en/posts/2025/03/04-lake.md` pair by
path. Place an image referenced as `/lake.png` in `docs/public/lake.png`.
Without an English counterpart, an unmarked post uses the site language.
Files under `posts/drafts/` are skipped. After publication, supported old URLs
redirect to the new address. See [import rules](docs/implementation.md#imports-and-backups).

Export one Markdown file from the editor. **Settings → Data → Export Markdown and images**
downloads an **unencrypted ZIP** with the latest synced drafts, private content,
Trash and all images. Keep it private.

## Backup and restore

1. Let local edits sync and pause editing and moderation. Choose **Settings → Data → Export backup**. Store the password separately. The encrypted ZIP includes content, revisions, redirects, site settings, images and comments.
2. Initialize an independent empty site. Skip the sample draft and icon uploads. The destination must have no content, media or pending image deletions. Sign in as its administrator and choose **Restore backup** under **Settings → Data**.
3. Verify the result. The destination retains its administrator and deployment secrets. After interruption, retry with the same archive or select **Clear incomplete restores**.

[Development checks](docs/implementation.md#verification) · [MIT license](LICENSE)
