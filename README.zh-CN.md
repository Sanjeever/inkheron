# InkHeron 墨鹭

[English](README.md) · [实现说明](docs/implementation.zh-CN.md) · [更新日志](CHANGELOG.zh-CN.md)

InkHeron 是面向 Cloudflare Workers、D1 和 R2 的单作者 Markdown 博客。
当前开发版支持中英文写作、发布和阅读。Workers 免费套餐的实际负载仍待验证。

## 本地开发

使用 Node.js 24 或更新版本和 pnpm 12。首次克隆仓库后执行

```sh
pnpm install --frozen-lockfile
pnpm init:local
pnpm db:migrate
pnpm dev
```

打开本地地址下的 `/admin`，填写自动生成的 `.dev.vars` 中的
`INKHERON_SETUP_KEY`，创建管理员。初始化完成后安装入口自动关闭。
请妥善保管该文件，重复运行 `init:local` 会拒绝覆盖它。
丢失 `OPAQUE_SERVER_SETUP` 将导致现有密码凭据失效。

初始化默认创建空白站点。选择「候鸟来信」会公开发布双语示例，启用项目、唱片墙和个人简介。
在 `/posts/rain` 查看 Markdown 排版。示例 `/posts/2036` 的公开演示密码为
`river-2036`，改作私人文章前请更换密码。先同步各设备上的草稿，再到「设置 → 站点」
清理示例。已编辑的内容、有新评论的文章和仍在使用的图片会保留。备份恢复后，示例按普通内容管理。

若已有本地数据，可用 `pnpm db:migrate --persist-to .wrangler/letters` 和
`INKHERON_STATE_DIR=.wrangler/letters pnpm dev` 启动独立站点。

在「设置 → 账户」生成一次性恢复码，离线保存。忘记密码时，在登录页选择
「使用恢复码」，输入用户名和恢复码。修改或重设密码后，所有旧会话失效，
请重新生成恢复码。「设置 → 图片清理」会检查已保存的草稿与历史版本。
永久删除图片前，请检查其他设备上尚未同步的修改。

点击「新建」写文章，点击「发布」上线。继续编辑草稿时，读者仍能看到上一个发布版本。
在「文章设置」中管理权限、定时、历史版本与撤回。选择「密码保护」后，设置至少
8 个字符的阅读密码。已保护的文章留空时保留原密码。浏览器解锁后，文章和关联图片的
访问授权有效期为 24 小时。

文章地址默认使用 `/posts/{slug}`。可在设置中将「文章链接模板」改为
`/journal/{year}/{month}/{slug}` 等格式。每篇文章下次发布时应用新模板，保留旧地址。

在「标签与合集」编辑草稿标签，按数字排列各语言的合集文章，清空合集名即可移出。
「媒体库」列出已保存的引用。在回收站勾选条目可批量恢复或永久删除对应翻译。
编辑器支持 Ctrl 或 ⌘ 搭配 B、I、K、E 插入粗体、斜体、链接和代码。
使用 `mermaid` 代码围栏插入图表。

评论与统计默认关闭，在后台「评论」「统计」分别开启。访客提交后在「通知」中审核。
在「媒体库」拖放图片或点击「上传图片」。在「批量导入」拖放或选择 Markdown、
关联图片和 ZIP，预览后确认导入，默认保存为草稿。「扩展」按语言管理项目、
唱片墙和个人简介。在「设置 → API 令牌」创建带权限的凭据，详见[接口 v1](docs/api.zh-CN.md)。

在「设置 → 备份」导出第二版加密 ZIP，包含已保存的内容、历史版本、重定向、
站点设置、图片、评论、扩展和访问样本。支持恢复第一版和第二版。
请单独保管备份密码。初始化空站点并登录后，在同一位置选择「恢复备份」。
目标站点保留自己的管理员。未同步的本地修改和部署密钥不在备份中。
编辑器仍可单独导出 Markdown 文件。本地开发数据存放在 `.wrangler/state`。

## 验证构建

```sh
pnpm verify
pnpm exec playwright install chromium
pnpm test:e2e
```

浏览器测试启动三个本地 Worker，使用各自独立的 D1 和 R2 演练备份恢复与示例初始化。设置
`PLAYWRIGHT_CHANNEL=chrome` 可使用本机 Chrome。设置 `INKHERON_SAMPLE`
为长篇 Markdown 文章路径可替换测试生成的长文本。请使用不含敏感信息的本地样本。

项目处于开发阶段。连接 Cloudflare 账户前请阅读[部署要求](docs/implementation.zh-CN.md#部署)。
源代码采用 [MIT 许可证](LICENSE)。
