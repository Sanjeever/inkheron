# InkHeron

[简体中文](README.zh-CN.md) · [Implementation](docs/implementation.md) · [Changes](CHANGELOG.md)

InkHeron is a single-author Markdown blog for Cloudflare Workers, D1 and R2.
The current development build supports writing, publishing and reading in
English and Simplified Chinese. It has not been qualified on Workers Free.

## Run locally

Use Node.js 24 or newer and pnpm 12. From a fresh checkout, run

```sh
pnpm install --frozen-lockfile
pnpm init:local
pnpm db:migrate
pnpm dev
```

Open `/admin` at the local URL. Enter `INKHERON_SETUP_KEY` from the generated
`.dev.vars` and create the administrator. The setup form closes once the site
exists. Keep this file private. Running `init:local` again refuses to overwrite
it. Losing `OPAQUE_SERVER_SETUP` invalidates the password record.

In **Settings → Account security**, generate a one-time recovery code and
store it offline. To reset a forgotten password, choose **Use recovery code**
at sign-in and enter your username and code. Changing or resetting the
password signs out all existing sessions. Generate a new code afterwards.
**Settings → Unused images** checks saved drafts and historical revisions.
Check offline edits on other devices before permanently deleting an image.

Use **New** to write a post, then **Publish**. Editing the draft leaves the
published revision intact. Use **Post settings** for visibility, scheduling,
history and withdrawal. Export downloads a single Markdown file. Back up
images separately. Local data lives under `.wrangler/state`.

## Check a build

```sh
pnpm verify
pnpm exec playwright install chromium
pnpm test:e2e
```

Browser tests start a built Worker with isolated D1 and R2 storage. Set
`PLAYWRIGHT_CHANNEL=chrome` to use an installed Chrome instead. Set
`INKHERON_SAMPLE` to the path of a long Markdown article to replace the
generated long-text test case. Use a non-sensitive local sample.

This project is under development. Read the [deployment requirements](docs/implementation.md#deployment)
before connecting a Cloudflare account. The source code is available under [MIT](LICENSE).
