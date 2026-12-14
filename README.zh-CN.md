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

在「设置 → 账户安全」生成一次性恢复码，离线保存。忘记密码时，在登录页选择
「使用恢复码」，输入用户名和恢复码。修改或重设密码后，所有旧会话失效，
请重新生成恢复码。「设置 → 未引用的图片」会检查已保存的草稿与历史版本。
永久删除图片前，请检查其他设备上尚未同步的修改。

点击「新建」写文章，点击「发布」上线。继续编辑草稿时，读者仍能看到上一个发布版本。
在「文章设置」中管理权限、定时、历史版本与撤回。当前导出单个 Markdown 文件，
图片请单独备份。本地数据存放在 `.wrangler/state`。

## 验证构建

```sh
pnpm verify
pnpm exec playwright install chromium
pnpm test:e2e
```

浏览器测试使用构建后的 Worker 和隔离的本地 D1、R2。设置
`PLAYWRIGHT_CHANNEL=chrome` 可使用本机 Chrome。设置 `INKHERON_SAMPLE`
为长篇 Markdown 文章路径可替换测试生成的长文本。请使用不含敏感信息的本地样本。

项目处于开发阶段。连接 Cloudflare 账户前请阅读[部署要求](docs/implementation.zh-CN.md#部署)。
源代码采用 [MIT 许可证](LICENSE)。
