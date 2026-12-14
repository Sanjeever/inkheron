# Changelog

[简体中文](CHANGELOG.zh-CN.md)

## [Unreleased]

### Added

- Create and manage series from post settings or the series directory. Search posts by title, add them in order and move them between series.
- See who can read each entry alongside its publication status in the admin list.
- Compare the title, description, tags and Markdown with a revision before loading it into the draft.
- Start with an optional bilingual literary journal and remove unchanged samples from site settings.

- Manage expiring tokens for the [v1 API](docs/api.md).
- Preview and import Markdown and ZIP batches with translations and local images.
- Publish optional projects, album covers, profiles and social links.
- Back up series, comments, analytics and extensions in version 2 archives
  and restore either archive version.

- Moderate guest comments, reply as the author and track unread submissions.
- Enable private daily traffic samples by page and referral category.

- Navigate headings, format selections, preview diagrams and reuse library images.
- Filter and manage translations in batches. Browse published tags and ordered series.

- Set up a bilingual single-author blog and sign in with a username and password.
- Write posts, notes and pages in Markdown with previews, local draft recovery,
  revision history, scheduled publication and image uploads.
- Read server-rendered pages and browse the archive, search, RSS, Atom and sitemap.
- Preview Markdown inline while editing. Move the cursor to a line to see its syntax.
- Personalize typography, resume long articles, navigate sections and copy code.
- Change your password, generate a one-time recovery code and revoke sessions.
- Review unused images in Settings and confirm each permanent deletion.
- Protect posts and their images with a reading password and time-limited access.
- Customize post URLs and redirect previous addresses after republication.
- Publish canonical URLs, language links, Open Graph tags and JSON-LD.
- Export an encrypted site backup and restore it on an empty site.

### Changed

- Pick System, Light or Dark directly from the theme control in the reader and admin.

- The homepage opens with the latest post and its summary. In index view, the cover sits beside the title on wide screens and above it on phones. The archive shares the same serif titles and short dates.

- Press Enter in search to open the first match, or use the arrow keys to choose another. Ctrl or ⌘ with K returns to the query. Results stay in place while the next search loads.
- Press Enter on an article image to enlarge it. Escape closes the preview or search dialog and returns focus.

- Long titles wrap in the editor. Press Enter in the title to start writing. Settings and media appear alongside the draft on larger screens. On phones, the toolbar groups formatting and file actions on separate rows and keeps the published link in reach.

- Forms, menus and dialogs share focus and selection styles across light and dark themes. Switches identify settings that take effect immediately. Transitions respect reduced motion.

- Browse 30 days of traffic samples in an interactive chart and compare shares by page or source.
- Public lists use small text links and arrows for pagination. Previous page replaces First page.
- The header marks the current section and folds navigation into a keyboard-accessible menu on smaller screens. Article tags wrap as units.
- Open a draft from its title or status. Admin lists wrap long titles on phones and keep rows in place during bulk selection. Settings now has separate sections for the site, account, API tokens, image cleanup and backups.
- Upload images and preview imports with a file picker or drag and drop. Failed uploads identify the affected files.

- Public lists use cursor pagination. Search returns up to 20 matching excerpts.
- Readers load a smaller script bundle. Published HTML and images use an
  internal cache after visibility checks.

### Fixed

- Split view switches to source when the writing area is too narrow and returns when there is room. Album covers keep their square format on phones.

- Markdown links, text selections and highlighted code stay legible in dark mode.

- Display equations no longer show a vertical scrollbar around fractions. Wide equations can still scroll horizontally.
- Approved comments appear below the article without opening the comment form.
- Page links stay in the same order and position when moving between the home page and articles.
- Refreshing an admin section or saved draft keeps it open. Browser history now follows admin navigation.
- Keep the sidebar within the viewport and align extension controls and API permissions with their labels.

- Saving immediately after opening the editor now works while offline.

### Security

- Reject images with invalid dimensions or a format that conflicts with the declared type.

[Unreleased]: https://github.com/Sanjeever/inkheron/commits/main/
