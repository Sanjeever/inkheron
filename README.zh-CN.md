# InkHeron 墨鹭

[English](README.md) · [实现说明](docs/implementation.zh-CN.md) · [更新日志](CHANGELOG.zh-CN.md)

InkHeron 是面向 Cloudflare Workers、D1 和 R2 的单作者 Markdown 博客。
当前开发版支持中英文写作、发布和阅读。Workers 免费套餐的实际负载仍待验证。

## 在 Cloudflare 建站

[部署到 Cloudflare](https://deploy.workers.cloudflare.com/?url=https://github.com/Sanjeever/inkheron) 使用 GitHub 公开仓库。先启用 R2，选择新的数据库和私有存储桶。保留默认构建和部署命令，以便初始化数据库。

1. 打开新站点的 `/admin`，点击「生成密钥」。离线保存密钥，保留此页面。
2. 在 Cloudflare 控制台打开对应 Worker 的「设置 → 变量和机密」，按名称逐项添加为 Secret 并部署。
3. 回到原页面，点击「检查配置」，创建博客。完成后移除 Worker 上的 `INKHERON_SETUP_KEY`，长期保留 `OPAQUE_SERVER_SETUP`。

## 本地开发

使用 Node.js 24 或更新版本和 pnpm 12。首次克隆仓库后执行

```sh
pnpm install --frozen-lockfile
pnpm start:local
```

命令会在缺少 `.dev.vars` 时生成该文件，执行本地迁移并打开 `/admin`。
填写文件中的 `INKHERON_SETUP_KEY`，创建管理员。初始化完成后安装入口自动关闭。
请妥善保管该文件，后续启动时会继续使用。
丢失 `OPAQUE_SERVER_SETUP` 将导致现有密码凭据失效。

默认创建空白站点，也可添加一篇尚未发布的示例草稿。

初始迁移需要空数据库。若已有本地开发数据，请选择新目录，执行
`pnpm db:migrate --persist-to .wrangler/letters`，设置环境变量
`INKHERON_STATE_DIR=.wrangler/letters` 后再运行 `pnpm dev`。

在「设置 → 账户」生成一次性恢复码，离线保存。忘记密码时，在登录页选择
「使用恢复码」，输入用户名和恢复码。修改或重设密码后，所有旧会话失效，
请重新生成恢复码。「媒体库 → 图片清理」会检查已保存的草稿与历史版本。
永久删除图片前，请检查其他设备上尚未同步的修改。

## 写作与发布

点击「写文章」进入即时渲染模式。用工具栏设置文字格式、添加链接、插入图片或填写表格。
点击表格行可继续编辑。通过「更多」切换到「源码」，宽屏还可选择「分栏」。
普通正文按 Enter 分段，Shift+Enter 换行。选中多行可生成列表。粘贴富文本可保留标题、强调和链接。

在「文章设置」选择访问权限和发布时间，两项都随草稿保存。发布前可在按钮上核对访问权限。
继续编辑草稿时，读者仍能看到上一个发布版本。

打开「历史版本」阅读原文，点击「查看修改」可逐行或并排对比当前草稿，包括尚未保存的修改。
载入历史版本会替换草稿的标题、摘要、标签和正文。

选择「凭密码访问」后，发布时输入至少 8 个字符的阅读密码。草稿不保存阅读密码。
已保护的文章留空时保留原密码。
浏览器解锁后，文章和关联图片的访问授权有效期为 24 小时。

文章地址默认使用 `/posts/{slug}`。可在「设置 → 高级」中将「文章链接模板」改为
`/journal/{year}/{month}/{slug}` 等格式。每篇文章下次发布时应用新模板，保留旧地址。

## 管理博客

在「设置 → 高级」开启「在此设备显示双语写作工具」，即可在文章或页面列表创建翻译。
在「文章设置」编辑标签。用「页面」发布个人简介、项目介绍或收藏，公开页面会进入对应语言的导航。
「媒体库」列出已保存的引用。在回收站勾选条目可批量恢复或永久删除对应翻译。
编辑器支持 Ctrl 或 ⌘ 搭配 B、I、K、E 插入粗体、斜体、链接和代码。
使用 `mermaid` 代码围栏插入图表。

评论默认关闭。在「设置 → 站点」启用后，可通过「评论 → 未读」审核留言。允许评论的文章会在正文下方显示已批准的评论。

在「媒体库」拖放图片或点击「上传图片」。在「设置 → 数据 → 批量导入」拖放或选择 Markdown、
关联图片和 ZIP，预览后确认导入，默认保存为草稿。
检查到 HTML 或组件的文章会保留源码并存为草稿，发布前请核对排版。

从 VitePress 迁移时，将文章目录与引用的图片一起打包成 ZIP。例如，
`docs/posts/2025/03/04-lake.md` 与 `docs/en/posts/2025/03/04-lake.md` 会配对为中英文版本。
正文引用的 `/lake.png` 放在 `docs/public/lake.png`。预览会标出 `posts/drafts/` 下的文件并跳过。
发布后，若地址有变，`/posts/2025/03/04-lake` 这类旧链接会重定向到新地址。

在「设置 → 数据 → 导出 Markdown 和图片」下载未加密的 ZIP。压缩包包含最新同步的草稿，
包括私密内容和回收站，正文用相对路径引用包内图片。请妥善保管。

在「设置 → 数据」导出加密 ZIP，包含已保存的内容、历史版本、重定向、
站点设置、图片和评论。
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
