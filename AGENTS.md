# InkHeron

- Keep development and test fixtures independent of personal blog repositories.
- Keep one TanStack Start application on Cloudflare Workers, D1 and private R2.
  Use pnpm, TypeScript strict mode, Drizzle migrations and Cloudflare bindings.
- Read `docs/implementation.md` before changing the architecture. Keep public
  fields and database columns in snake_case. Keep secrets in Worker secrets.
- Preserve independent drafts, immutable published revisions and translation
  identities. Check visibility on every read, including attachments and feeds.
- Support English and Simplified Chinese, keyboard navigation, narrow screens,
  system/light/dark themes and reduced motion. Keep docs bilingual.
- Generate migrations with `pnpm db:generate --name <name>`. Leave generated
  snapshots, the route tree and pnpm lockfile to their respective tools.
- Use local bindings for development. Run `pnpm verify` and `pnpm test:e2e`
  for changes to the publishing flow. Never commit local credentials or dumps.
- Deployment, remote migrations, Git pushes and domain changes require explicit
  authorization. Keep production data out of fixtures and CI artifacts.

## Before the first release

InkHeron is developing its initial release. Treat intermediate commits as
development work, with no compatibility commitment to earlier builds.

- Evolve the initial API, archive and storage formats in place. Get explicit
  approval before bumping the application version or a format version.
- Keep one canonical representation per format. Require complete records and
  reject unknown formats. Avoid fallback values, aliases and upgrade tests
  for unreleased data shapes.
- Keep the D1 baseline reproducible from an empty database. Consolidate
  development migrations before release, preserving custom SQL and testing
  fresh installation. Never reset existing development data without approval.
- Preserve product behavior such as revision history, concurrency checks,
  permalink redirects and support for external import formats.
- Keep both Unreleased sections focused on what users will receive at launch.
  Leave intermediate changes and fixes in Git history.
