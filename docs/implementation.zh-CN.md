# 实现说明

[English](implementation.md) · [使用指南](../README.zh-CN.md) · [更新日志](../CHANGELOG.zh-CN.md)

## 运行架构

InkHeron 在 Cloudflare Workers 上运行一个 TanStack Start 应用。Static Assets 分发客户端资源，
Worker 处理 HTML、订阅、图片和同源 `/api/v1` 请求。D1 保存内容、访问规则和站点设置。
R2 保持私有，让图片与引用它的页面遵循相同的权限检查。

[构建](../vite.config.ts) 采用支持 Wrangler 配置的 Cloudflare Vite 插件版本，
让开发和部署共用同一份绑定配置。跨主版本升级前需确认这一点。

阅读页使用普通链接。[客户端](../src/client.tsx) 复用服务端渲染的文章正文和归档列表，
页面数据无需重复传输这些内容。禁用 JavaScript 后仍可访问归档链接和年份锚点。
[后台路由](../src/routes/admin.tsx)在服务端渲染启动界面，
由浏览器加载管理界面、编辑器和导入工具。后台使用完整路由，浏览器前进和后退可以回到编辑器或指定设置页。

[共享样式](../src/styles.css)包含公开文章与预览共用的正文排版。
[阅读页](../src/routes/__root.tsx)和[后台](../src/routes/admin.tsx)通过 HTML 分别加载各自的样式表。
编辑器样式随[编辑器](../src/client/editor.tsx)一起加载。

在 JSX 中优先使用 Tailwind 工具类，颜色、字体、圆角和阴影复用[主题变量](../src/styles/theme.css)。
自定义组件样式采用 BEM 命名，例如 `entry__title` 和 `entry--post`。
Markdown 生成的内容和第三方编辑器的样式限定在各自容器内。

共享样式表负责扫描共享组件和路由。[阅读页](../src/styles/reader.css)、
[后台](../src/styles/admin.css)和[编辑器](../src/styles/editor.css)分别通过 `@source` 指定要扫描的组件。
新增编辑器组件时，同步检查编辑器的扫描范围和后台的排除范围。

阅读页在渲染前完成数据加载，后台首屏为静态启动界面。[Worker](../src/server.ts)
使用 TanStack Start 的整页渲染器，省去逐块合并水合脚本的开销。HTML 在渲染完成后一次发出，
引入延迟加载数据或服务端 Suspense 时需重新评估缓冲成本。

## 本地开发

Node.js 版本参照 [CI](../.github/workflows/verify.yml)，pnpm 版本见 [package.json](../package.json)。
首次克隆后执行

```sh
pnpm install --frozen-lockfile
pnpm start:local
```

[本地初始化](../scripts/init-local.mjs) 在缺少 `.dev.vars` 时生成该文件，执行本地迁移并打开 `/admin`。
使用其中的 `OPAQUE_SERVER_SETUP` 创建管理员。请妥善保管此文件，现有密码凭据依赖原密钥。

使用独立存储时，若缺少密钥文件，先执行 `pnpm init:local`。运行
`pnpm exec wrangler d1 migrations apply DB --local --persist-to <目录>`，
将 `INKHERON_STATE_DIR` 设为同一目录后运行 `pnpm dev`。

**重置会永久删除数据。** 停止开发服务后再运行 `pnpm reset:local`。
该命令删除 `.wrangler/blog` 中的数据库和上传文件，保留 `.dev.vars`，重新建库并启动服务。
设置了 `INKHERON_STATE_DIR` 时，重置命令会提前退出。

## 数据库升级

滚动更新以 [775c6ce](https://github.com/Sanjeever/inkheron/commit/775c6ce) 为兼容起点。
缺少密码内容列出设置的早期开发数据库和备份与此基线不兼容，请保留原件，另行安排迁移。

修改 [Drizzle 表定义](../src/server/schema.ts)，运行 `pnpm db:generate --name <name>` 并检查 SQL。
保留已应用的[迁移](../migrations)及自定义触发器。默认本地数据库用 `pnpm db:migrate` 应用待执行迁移。

站长可能跳过多个提交。[数据库测试](../tests/database.test.ts) 同时覆盖空库安装和已有数据的基线升级。
D1 迁移成功后仍可能部署失败，回退 Worker 也不会撤销迁移，因此旧 Worker 必须能在新表结构上继续运行。

## 发布与访问

各语言版本共享内容 ID，分别维护草稿、地址、发布时间和历史版本。
[编辑器](../src/client/editor.tsx) 通过[草稿同步 Hook](../src/client/draft-sync.ts) 把本地修改存入 IndexedDB，
在停顿、持续编辑期间和恢复联网时依次提交保存请求。保存期间继续输入的内容留在草稿中，下次同步沿用刚确认的版本号。
草稿版本过期时返回 HTTP 409，避免其他会话覆盖新修改。

客户端 HTML 不可信，Worker 在发布时禁用原始 HTML，重新渲染 Markdown。
历史版本、HTML、图片引用和当前发布指针在同一个 D1 批次中写入。
版本保留数量和渲染结果大小限制见[发布逻辑](../src/server/publication.ts)，草稿大小和链接规则见[共享校验](../src/shared/content.ts)。

前台读取检查当前发布版本、发布时间、回收站状态和访问权限。搜索、标签、站点地图和订阅仅收录公开内容。
旧地址保留给原语言版本，目标可访问时通过 308 直接跳转到当前地址。

旧版密码内容对读者保持不可见。编辑器将原先设置为密码访问的草稿按私密内容打开。
重新发布时应用新的访问权限并清除原阅读凭据。

[读取缓存](../src/server/cache.ts) 前先检查权限。按不可变的版本和文件 ID 复用内容，避免缓存权限判断结果。
页面和图片对浏览器使用 `no-store`，Server-Timing 标记正文和图片缓存命中情况。
同一张图片仍可通过其他有权限的引用访问，包括当前站点图标。

首页按发布时间与语言版本 ID 分页，从当前发布版本读取摘要，无需加载 Markdown。第一页的最新文章配有[植物拼贴](../public/herbarium.webp)，素材来自三幅 CC0 作品，分别为 Mary Altha Nims 的《[木兰](https://clevelandart.org/art/1934.136)》、William Morris 的《[忍冬](https://clevelandart.org/art/1937.697)》和 Anna Atkins 的《[Scolopendrium Vulgare](https://clevelandart.org/art/1995.26)》。
完整归档按年份分组。
归档通过[覆盖索引](../migrations/0004_archive_title.sql)获取文章标题，避免逐篇读取存放 Markdown 的数据页。
搜索用 FTS5 三字符索引做字面量查询，再按当前修订查找译本。
一到两个字符的搜索词直接在可见修订中匹配子串，避免逐篇扫描全文索引。
[搜索和列表](../src/server/public-content.ts) 即使命中索引也要核对语言和访问权限。
[阅读页路由](../src/routes/$.tsx) 为公开文章输出规范链接、社交分享信息及其他公开译文的地址。

[可视化编辑器](../src/client/visual-document.ts) 与发布流程共用 [Markdown 扩展](../src/shared/markdown-extensions.ts)。
切换模式前校验文档转回 Markdown 后的排版。公式和图表节点保存源码，提示块与折叠块内可直接编辑正文。

文章含有渲染后的公式时，服务端在 HTML 中引入 KaTeX 样式，禁用 JavaScript 后仍能显示公式。
Markdown 预览在后台线程运行。[Mermaid 图表](../src/client/diagrams.ts) 使用有超时限制的独立线程，
生成的 SVG 以图片方式显示。阅读页在图表接近视口时加载渲染器，加载前和渲染失败时保留源码。

## 图片

站点图标、头像和文章图片遵循同一套[上传限制](../src/shared/images.ts)。
[媒体服务](../src/server/media.ts) 核对字节数、文件头、尺寸和声明类型，无需解码全部像素。
永久删除语言版本后保留上传文件，便于复用。清理时检查站点图标、已同步的草稿和保留的历史版本。
R2 删除失败时，重新扫描并选择待删除的图片重试。

## 导入与备份

[导入预处理](../src/client/import-files.ts) 定义文件限制、路径检查和语言推断规则。
文首元数据优先于文件名后缀和目录约定。同批导入时，使用 `language` 和相同的 `translation_key`
或 `id` 关联翻译。`published_at` 或 `date` 建议填写带时区的 ISO 时间或 Unix 毫秒。
[VitePress 测试示例](../tests/imports.test.ts) 覆盖翻译配对、图片路径和草稿排除。
保存前服务端会[再次检查冲突](../src/server/imports.ts)。

[Markdown 导出](../src/client/files.ts) 将工作副本标记为草稿，保留访问权限。旧版密码草稿按私密内容导出。
迁移历史版本和设置请参照[备份指南](../README.zh-CN.md#备份与恢复)。
[备份格式](../src/shared/archive.ts) 定义清单和记录数量。早期 `inkheron-1` 缺少 `show_attribution` 时默认开启署名。
D1 和加密备份保留旧评论、独立图标引用和链接模板，便于回退。清单可能包含阅读密码摘要和盐值，请妥善保管压缩包。

[恢复](../src/server/backup.ts) 时先暂存已校验的记录，从 Markdown 重建 HTML，再通过一个批次提交 D1 变更。
数据库会再次检查目标站点是否为空、记录数量及引用关系。R2 写入单独进行。
需为暂存数据和正式数据预留空间，浏览器内存也要能容纳 ZIP。大规模恢复前请在隔离环境中演练。

## 部署

资源名称和构建命令见[建站步骤](../README.zh-CN.md#在-cloudflare-建站)。
`fromlian.top` 计划直接使用 **Sanjeever/inkheron → main**，其他站长连接自己的 Fork。
仓库连接、生产分支和域名的实际状态以 Cloudflare 控制台为准。

保持[绑定名](../wrangler.jsonc)稳定。同一账户下的多个站点应使用不同的 Worker、数据库和存储桶名称，
并在各自 Fork 中同步修改资源名称。连接 Git 前核对目标资源和构建令牌的 D1 迁移、部署权限。
预发布或预览环境使用独立存储和密钥。

[Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/) 与 GitHub 检查独立运行，
合并前应完成验证。[部署脚本](../package.json) 先执行远程迁移再发布，本地验证禁止运行。
构建环境提供 `WORKERS_CI_COMMIT_SHA` 时，后台用它标识部署代码。

生产密钥应独立生成。[浏览器](../src/client/login.tsx) 提交派生的建站凭据，原始 `OPAQUE_SERVER_SETUP` 配置在 Worker 中，升级时保留。
[Vite](../vite.config.ts) 提取 OPAQUE 内嵌的 Wasm，供 Workers 静态加载。
升级依赖时检查此适配并重跑登录测试。修改密码后，旧会话、未完成的登录挑战和恢复码失效。

## 验证

安装依赖、执行检查、准备 Chromium 和运行浏览器测试的顺序见 [CI 工作流](../.github/workflows/verify.yml)。
已有 `.dev.vars` 时跳过密钥初始化。[Playwright](../playwright.config.ts) 用独立的本地 Worker 验证发布、恢复和示例初始化。
设置 `PLAYWRIGHT_CHANNEL=chrome` 可使用已安装的 Chrome。设置 `INKHERON_SAMPLE` 为不含敏感信息的长篇 Markdown 文件路径可替换生成的测试文章。

[发布测试](../tests/reading-checks.ts) 检查阅读页脚本的 gzip 体积。
[阅读测试](../tests/reader.spec.ts) 检查长文在 HTML 中出现的次数。
本地测试无法推算托管费用。应在预发布环境测量普通阅读（CPU p95 目标 5ms）、长文、登录和发布的 CPU 时间。
结合 [Workers 限制](https://developers.cloudflare.com/workers/platform/limits/)、[D1 读写与存储](https://developers.cloudflare.com/d1/platform/pricing/)
和 [R2 操作量](https://developers.cloudflare.com/r2/pricing/) 评估成本。即使图片命中缓存，仍需读取 D1 判断权限。
