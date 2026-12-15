# 墨鹭 HTTP API v1

[English](api.md) · [首页](../README.zh-CN.md)

在「设置 → API 令牌」命名、选择权限并指定 1 到 365 天有效期。明文显示一次，
D1 保存 SHA-256 摘要。撤销即删除，含过期记录最多 50 条。最近使用时间每分钟
最多更新一次。使用 HTTPS，发送 `Authorization: Bearer $TOKEN`，无需 Cookie。
请勿将令牌写入 URL。Authorization 优先于会话。每个节点按 IP 和令牌各限每分钟 60 次。

以下路径以 `/api/v1` 开头。响应为 JSON。图片以外的请求体使用 `application/json`。
令牌权限限于下表。后台管理、登录、历史、恢复、审核和令牌管理均不开放给令牌。

| 方法和路径                 | 权限         | 输入与成功响应                                                                                                                                                 |
| -------------------------- | ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET /posts                 | drafts:read  | 查询参数见下文。返回最多 21 个摘要。                                                                                                                           |
| GET /posts/{id}            | drafts:read  | 摘要加 markdown。                                                                                                                                              |
| PUT /posts                 | drafts:write | 完整草稿，返回 `{"version":1}` 或下一版本号。                                                                                                                  |
| POST /posts/{id}/publish   | publish      | 发布参数，返回 `{"path":"/posts/example"}`。                                                                                                                   |
| POST /posts/{id}/withdraw  | publish      | 无请求体，返回 `{}`。                                                                                                                                          |
| POST /media?name=photo.png | media:upload | 不超过 10 MiB 的 PNG、JPEG、GIF、WebP 或 AVIF 原始字节，准确指定 MIME 和 Content-Length。可选 owner 为未删除的翻译 UUID。返回 201 和 `{"url":"/media/{id}"}`。 |

offset 为 0 到 1000000，存在第 21 条则下一页加 20。kind 可选 post、note、page、trash，
省略时含回收站在内全部返回。q 按标题、链接或标签子串搜索，最多 220 字符。
filter 可选 all、draft、edited、published、scheduled、private、password、public、
unlisted、en、zh-CN。sort 支持 updated（默认）、title、published。published 包含
已有线上版本又修改过的草稿。摘要为除 markdown 外的草稿字段，加 updated_at、
path、visibility、published_at、trashed_at、published_version、comments_open、
translated。时间使用 Unix 毫秒，空时间、路径和版本号表示不存在。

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

草稿必须包含 draft_visibility 和 draft_publish_at（Unix 毫秒或 null），发布后才会改变线上文章。
生成新 UUID。相同类型（post、note 或 page）的翻译共用 content_id，语言 en、zh-CN
各有独立 id。创建传 version 0，更新保留标识并传上次保存返回的版本号。
title、slug、description、tags 最长分别为 220、180、800、400 个 UTF-16 单元。
Markdown 上限 1500000 字节，以 UTF-8 编码。标签用逗号分隔。保存草稿后需另行发布。

发布传 `{"version":1,"visibility":"public"}`。权限支持 public、private、unlisted、
password。可选 published_at，未指定时依次采用草稿时间、已上线时间或当前时间。将已上线内容改为
将来发布须先撤回。设置或修改阅读密码时传 reader_key，内含随机 UUID 的 salt
及 64 位小写十六进制 proof，派生方法见 [reader-key.ts](../src/shared/reader-key.ts)。
省略 reader_key 保留已有密码。请妥善保管 proof。

成功默认返回 200。错误返回 `{"error":"code"}`。400 invalid 表示输入错误，
401 credentials 表示认证失败，403 scope 表示权限不足，404 missing 表示不存在，
409 conflict/path/scheduled 表示版本、路径或定时冲突，413 large 表示过大，
415 invalid 表示图片格式错误，422 incomplete/reader_required 表示缺少必填项或密码，
429 limit 表示限流，500 server 表示服务错误。冲突后重新读取并合并，限流后等待下一窗口。
写入中断时先核实状态再重试。
