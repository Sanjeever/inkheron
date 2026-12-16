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
- Use local bindings for development. Never commit local credentials or dumps.
- Deployment, remote migrations, Git pushes and domain changes require explicit
  authorization. Keep production data out of fixtures and CI artifacts.

## Rolling updates

- Keep every commit on `main` deployable. The production source for
  `fromlian.top` is `Sanjeever/inkheron:main`. A push can trigger Workers
  Builds and remote D1 migrations. Keep personal site content, branding,
  domains and resource IDs out of the shared application and fixtures.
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
- Treat `775c6ce` as the compatibility baseline. Append migrations, keeping
  applied SQL and snapshots intact. Test empty installation and upgrades
  from populated databases across skipped commits. Migrations must leave
  the previous Worker functional until the new deployment succeeds.
  Never reset existing development data without approval.
- Preserve API clients and restore existing backups. Get explicit approval
  for format changes that require a new version. Reject unknown formats.
- Preserve product behavior such as revision history, concurrency checks,
  permalink redirects and support for external import formats.
