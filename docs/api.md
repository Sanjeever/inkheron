# InkHeron HTTP API v1

[简体中文](api.zh-CN.md) · [Home](../README.md)

Create a named token under **Settings → API tokens**, select scopes and
choose 1–365 days. Copy the secret once. D1 stores its SHA-256 digest.
Revocation deletes the record. Up to 50 records including expired tokens
are retained. Last use updates at most once a minute. Use HTTPS and send
`Authorization: Bearer $TOKEN` without cookies. Never put tokens in URLs.
A supplied Authorization header always takes precedence over a session.
The per-location rate limit is 60 requests per minute each for IP and token.

All paths below start with `/api/v1`. Responses are JSON. Send JSON bodies
as `application/json` except for image uploads. Only the following operations
accept bearer credentials. Dashboard, authentication, history, restore,
moderation and token management are outside this contract.

| Method and path            | Scope        | Input and success response                                                                                                                                                      |
| -------------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET /posts                 | drafts:read  | Query below. Array of up to 21 summaries.                                                                                                                                       |
| GET /posts/{id}            | drafts:read  | A summary plus markdown.                                                                                                                                                        |
| PUT /posts                 | drafts:write | Full draft. Returns `{"version":1}` or the next version.                                                                                                                        |
| POST /posts/{id}/publish   | publish      | Publication options. Returns `{"path":"/posts/example"}`.                                                                                                                       |
| POST /posts/{id}/withdraw  | publish      | No body. Returns `{}`.                                                                                                                                                          |
| POST /media?name=photo.png | media:upload | Raw PNG, JPEG, GIF, WebP or AVIF bytes up to 10 MiB with exact MIME and Content-Length. Optional owner is an active translation UUID. Returns 201 with `{"url":"/media/{id}"}`. |

Use offset 0–1000000, advancing by 20 if a 21st item exists. Filter by
`kind` (post, note, page, trash, omit for all including trash), `q` (title,
slug or tag substring up to 220 characters), `filter` (all, draft, edited,
published, scheduled, private, password, public, unlisted, en, zh-CN).
Sort by `sort=updated` (default), title or published. Published includes
modified drafts with a live version. Summaries include the draft fields
except markdown, plus updated_at, path, visibility, published_at, trashed_at,
published_version, comments_open and translated. Times are Unix milliseconds.
Nullable times, paths and revision versions indicate absence.

```sh
curl -X PUT "$BASE/api/v1/posts" -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" --data '{
  "id":"19bdb091-5408-47dc-aeb9-1ba94a142975",
  "content_id":"24c2c155-c6bb-421a-90f1-16a635208280",
  "kind":"post","locale":"en","version":0,"title":"Example",
  "draft_visibility":"public","draft_publish_at":null,
  "slug":"example","description":"","tags":"travel,books","markdown":"Hello"
}'
```

Include draft_visibility and draft_publish_at (Unix milliseconds or null).
These preferences do not change a live article until publication.
Generate fresh UUIDs. Share content_id across translations of the same kind
(post, note or page). Use one id per language (en or zh-CN). Send version 0
to create. To update, retain identity and send the last saved version.
Limits for title, slug, description and tags are 220, 180, 800 and 400 UTF-16
units respectively. Markdown is limited to 1,500,000 UTF-8 bytes. Separate
tags with commas. Drafts remain independent until publication.

Publish with `{"version":1,"visibility":"public"}`. Visibility must be public,
private, unlisted or password. Optional published_at sets the time, defaulting
to the draft time, the original live date or now, in that order. Withdraw before moving a live post
into the future. For a new or changed password, include reader_key with a
fresh UUID salt and proof (64 lowercase hex digits). Use the reader key
derivation in [reader-key.ts](../src/shared/reader-key.ts). Omit reader_key
to retain an existing password. Treat the proof as a secret.

Success is 200 unless indicated. Errors return `{"error":"code"}`. Handle
400 invalid, 401 credentials, 403 scope, 404 missing, 409 conflict/path/scheduled,
413 large, 415 invalid, 422 incomplete/reader_required, 429 limit and 500 server.
Re-read before merging conflicts. Wait for the next rate window on 429.
Check state after an interrupted request before retrying writes.
