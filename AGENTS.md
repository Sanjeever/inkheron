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
