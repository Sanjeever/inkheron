# 实现说明

[English](implementation.md) · [首页](../README.zh-CN.md)

## 运行架构

InkHeron 在 Cloudflare Workers 上运行单个 TanStack Start 应用。为沿用 Wrangler 配置，
Cloudflare Vite 插件使用 1.x。Static Assets 分发客户端资源，Worker 处理 HTML、
订阅、图片和同源 JSON 请求。D1 保存内容，R2 保持私有。当前没有独立服务和内容管理 CLI。

- `src/server.ts` 分发请求并设置响应策略。
- `src/server/auth.ts` 校验初始化密钥和 OPAQUE 登录凭据。
- `src/server/content.ts` 负责草稿、发布和可见性过滤。
- `src/server/schema.ts` 定义 Drizzle 数据表。通过 `pnpm db:generate --name <name>`
  生成迁移，执行 `pnpm db:migrate` 应用到本地。
- `src/routes/$.tsx` 通过 Server Function 读取公开内容。后台使用
  `/api/v1` 下的会话认证接口。接口仍在开发，尚未提供稳定的 Token API。

## 发布流程

同一内容的翻译共用内容 ID。每种语言独立管理草稿、URL、历史版本和发布时间。
更新草稿必须提交当前版本号，写入冲突返回 HTTP 409。编辑器在停顿 300ms 后将修改
保存到 IndexedDB，在停顿 5 秒或持续输入 30 秒后尝试同步。已打开的编辑器可断网写作。

编辑器在本机预览 Markdown。发布时 Worker 从源文重新渲染并禁用原始 HTML，
避免直接信任客户端提交的 HTML。版本、渲染结果、图片引用和发布指针在同一个 D1
批次中写入，每种语言保留最近 20 个发布版本。当前源文上限 1.5MB，渲染产物上限
1.95MB。长文发布消耗的生产 CPU 时间仍待实测。

公开查询统一检查发布指针、回收站、可见性和发布时间。不公开列出的文章可通过链接访问，
私密内容在编辑器中查看。读取 R2 图片前检查线上引用。多个文章共享图片时，只要仍有公开或
不公开列出的文章使用图片，该图片仍可访问。版本缓存验证完成前，动态响应使用 `no-store`。
搜索按需加载当前语言的公开 Markdown。

## 写作与阅读

「即时渲染」通过 CodeMirror 语法树为可见区域的标题、强调、链接和行内代码应用样式。
光标或选区所在行保留 Markdown 标记。切换模式会保留原文和撤销历史。
查看完整渲染结果时，使用「分栏」或「预览」。

阅读设置作用于文章正文。字体、字号调整量、行距和桌面行宽保存在当前浏览器。
中途离开长文时，浏览器按语言版本记录相对位置。再次打开文章可继续阅读或清除记录，
带章节锚点的链接优先定位到对应标题。桌面目录会跟随当前章节，窄屏使用可折叠目录。

## 部署

先使用独立的预发布 Worker。配置 D1 数据库 `inkheron-db` 和绑定 `DB`、
私有 R2 存储桶 `inkheron-media` 和绑定 `MEDIA`，以及限流器 `AUTH_LIMIT`。
部署前核对数据库 ID 和 R2 订阅状态。`deploy` 命令会先执行远程迁移再发布 Worker，
本地验证不要运行该命令。

生产密钥应独立于开发环境生成。用 32 字节随机值生成 `INKHERON_SETUP_KEY`，
用 `pnpm exec opaque create-server-setup` 的输出配置 `OPAQUE_SERVER_SETUP`。
通过 Cloudflare 控制台管理密钥。安装完成后移除初始化密钥，长期保留 OPAQUE 密钥。
当前版本尚未提供密码重置入口，服务端密钥和数据库备份应分开保管。

OPAQUE 依赖内嵌 Wasm，Vite 在构建时提取该资源供 Workers 静态加载。升级依赖时检查
适配代码并重跑登录测试。密码派生在客户端完成，服务端保存注册记录、短期单次登录挑战和会话摘要。

## 后续里程碑

1. 在预发布环境测量 Worker CPU、压缩后 JS 体积、D1 读取和 R2 操作量。
   普通文章请求 CPU P95 目标 5ms，首屏 JS 目标 100KB gzip。
   单独检查长文章、认证和免费套餐限制。
2. 完成账户恢复、文章密码、附件格式验证、永久链接模板、重定向、搜索索引和发布缓存。
3. 完善编辑器、合集、标签页、图表和媒体库。增加可选的原生评论、
   Turnstile、Analytics Engine 和 D1 按日汇总。通知保留在后台。
4. 增加带权限的 API Token、批量导入、全站备份和恢复演练。开发可选项目页、唱片墙和个人简介扩展。
