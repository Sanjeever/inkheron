# Changelog

[简体中文](CHANGELOG.zh-CN.md)

## [2026-12-18]

### Changed

- The homepage pairs the newest post with a botanical collage. Recent posts retain their dates, tags and descriptions, with a link to the full archive. Reading pages use a warm paper palette and vermilion accents in both themes.
- Sites without a custom logo now use a leaf for the public header and browser tab.

## [2026-12-16]

### Added

- Edit formulas, Mermaid diagrams, tips and expandable sections in the visual editor. Set table alignment per column. Both illustrated samples open in visual mode when you resume editing.
- Reading pages credit InkHeron by default. Hide the link in Settings → Site. Backups preserve this choice.
- Settings → Advanced shows the commit and build time on Workers Builds.
- Customize the homepage with an avatar and bio, edit footer text, arrange pages and add external links. The archive groups posts by year.
- Edit formatted text, tables and captioned images visually. Try an illustrated sample post, restore previous revisions and copy links after publishing.
- Preview batch import results and choose between an unencrypted writing export and an encrypted site backup.

### Changed

- The homepage shows dates beside posts on wide screens and above titles on narrow screens. Author-written descriptions stay on the homepage. The archive keeps its compact year index.
- Reading pages use warmer light and dark palettes, with distinct heading styles for English and Chinese and tighter spacing in nested lists and callouts.
- Article tags stand out as links. Table headers and tips have distinct backgrounds.
- Long articles and archives render as complete HTML documents to reduce response processing time.
- The archive loads titles from an index, sends the list once and has a distinct page title. Apply [migration 0004](migrations/0004_archive_title.sql) before updating the Worker. The standard deployment command runs it automatically.
- Reading pages load KaTeX styles for articles with math and defer the Mermaid renderer until a diagram is near the viewport.
- Search avoids repeated scans of published text, especially for one- and two-character queries.
- InkHeron now delivers rolling updates through `main`. [Sync your fork](README.md#update-your-blog) when ready to upgrade.
- New installations need one Worker secret. Keep your existing `OPAQUE_SERVER_SETUP` when upgrading. Migration `0003` adds site settings. The site logo now doubles as the favicon.

### Fixed

- The desktop outline keeps the current heading in view when the chapter list is taller than the available space.
- The visual editor uses the article language for fonts and line spacing, matching the preview even when the admin language differs.
- Closing media details returns keyboard focus to the thumbnail. Copying Markdown or a post link keeps adjacent controls in place.
- Narrow admin lists show full filter labels. Import and export actions align in Data settings.
- Article tags wrap closer to the author and date. Scrolling long lines of code keeps the copy button clear of the text. Reading settings scroll independently in short windows.
- Captioned images no longer add blank lines in the visual editor.
- Editor menus stay within the viewport and settings remain accessible when the publish button wraps. Escape closes the topmost menu first.

### Removed

- **Breaking change.** Comments, reading passwords and custom path templates have been retired. Existing protected entries stay hidden until you choose visibility and republish. Posts use `/posts/{slug}` on their next publication and retain redirects. Back up before updating. Existing comments remain in storage and encrypted backups.

## [2026-12-15] · Rolling baseline

### Added

- Create a single-author blog in English or Simplified Chinese with an optional sample draft and an About page template. Generate missing Cloudflare secrets in the browser before installation.
- Open the admin dashboard from the footer of any reading page.
- Preview, replace or reset the public site logo and favicon independently in Settings.
- Write posts and pages with live Markdown preview, image insertion, lists, formatted paste, link fields and editable tables. Switch to source or split view for diagrams, equations and code. Recover local drafts after working offline.
- Save visibility and publication time with each translation's draft. Read published revisions, compare changes and restore earlier text.
- Choose public, unlisted, private or password-protected access. Show or hide links to protected posts and pages. Reading passwords grant temporary access to the article and its images.
- Organize posts with tags. Filter entries by publication status or visibility and manage them in batches.
- Upload and reuse images, check their format and dimensions, and review unused files before deleting them.
- Preview and import Markdown files or ZIP archives with translations and local images. Pair VitePress posts by path and preserve their old links. Export a single draft or download all Markdown files and images together. Batch publishing skips drafts, restricted entries and files with embedded HTML.
- Customize post URLs and redirect previous addresses after republication. Publish canonical URLs, language links, Open Graph metadata and JSON-LD.
- Browse server-rendered articles, archives and full-text search results with matching excerpts. Subscribe through RSS or Atom and discover public content through the sitemap.
- Adjust typography, resume reading, navigate headings, enlarge images and copy code. Choose a light or dark theme or follow the system. Desktop and mobile layouts support keyboard navigation and reduced motion.
- Moderate guest comments, reply as the author and track unread submissions.
- Change the administrator password, generate a one-time recovery code and revoke sessions.
- Export an encrypted site backup with drafts, revisions, media, redirects, settings and comments. Restore it to an empty site.

[2026-12-18]: https://github.com/Sanjeever/inkheron/commits/main/?since=2026-12-18&until=2026-12-18
[2026-12-16]: https://github.com/Sanjeever/inkheron/commits/main/?since=2026-12-16&until=2026-12-16
[2026-12-15]: https://github.com/Sanjeever/inkheron/tree/775c6ce
