# InkHeron

- Keep development and test fixtures independent of personal blog repositories.
- Keep one TanStack Start application on Cloudflare Workers, D1 and private R2.
  Read [the design notes](docs/implementation.md) before changing the architecture.
  Use pnpm, strict TypeScript, Drizzle migrations and Cloudflare bindings.
  Keep public fields and database columns in snake_case. Use Worker secrets.
- Preserve independent drafts, immutable published revisions and translation
  identities. Check visibility on every read, including attachments and feeds.
- Support English and Simplified Chinese, keyboard navigation, narrow screens,
  system/light/dark themes and reduced motion. Keep docs bilingual.
- Follow the [migration workflow](docs/implementation.md#database-upgrades).
  Leave snapshots, the route tree and pnpm lockfile to their generators.
- Use local bindings for development. Never commit local credentials or dumps.
- Deployment, remote migrations, Git pushes and domain changes require explicit
  authorization. Keep production data out of fixtures and CI artifacts.

## Styling

- Prefer Tailwind utilities in JSX for layout, spacing, typography, states
  and responsive behavior. Reuse [theme tokens](src/styles/theme.css) for
  colors, fonts, radii and shadows.
- Use BEM for custom component classes (`block`, `block__element`,
  `block--modifier`). Keep complex selectors and generated Markdown or
  third-party styles scoped to the owning component. Preserve class names
  required by external libraries.
- Keep [shared](src/styles.css), [reader](src/styles/reader.css),
  [dashboard](src/styles/admin.css) and [editor](src/styles/editor.css)
  styles separate. When adding or moving components, check Tailwind
  `@source` paths and keep editor includes and dashboard exclusions in sync.

## Rolling updates

- Keep every commit on `main` deployable. A push can trigger [Workers Builds
  and remote D1 migrations](docs/implementation.md#deployment).
  Keep personal site content, branding, domains and resource IDs out of the
  shared application and fixtures.
- Start each task on a short-lived branch from the latest upstream `main`.
  Rebase onto the latest `main` before integration. Run `pnpm verify` and
  `pnpm test:e2e` on the final code before merging. For documentation-only
  changes check links and formatting. Keep external contributions on PRs.
- When authorized, fast-forward `main` to the tested change, push without
  force, check CI and available deployment results, then remove the merged
  task branch. If upstream moved, integrate and revalidate first.
- Identify builds by Git commit. Skip application version bumps, release
  branches, tags and GitHub Releases. Record user-visible changes and upgrade
  instructions by date in both changelogs.
- Append migrations without changing applied SQL or snapshots. Test fresh
  installs and upgrades from the documented baseline. Keep the previous
  Worker functional after migration. Never reset existing data without approval.
- Preserve API clients and restore existing backups. Get explicit approval
  for format changes that require a new version. Reject unknown formats.
- Preserve product behavior such as revision history, concurrency checks,
  permalink redirects and support for external import formats.

## Documentation

- When changing an interface, configuration or behavior, check the affected
  README, design notes, examples and comments against code and tests. Update
  both languages in the same change. Link to the source of changing values.
- Preserve design rationale. If implementation and intended behavior conflict,
  record the evidence and confirm significant changes before documenting them.
