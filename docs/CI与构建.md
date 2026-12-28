# Web CI 与构建

[工作流](../.github/workflows/ci.yml)在 push、PR 和手动触发时运行。手动配对先校验 `companion_api_sha`，需填写 API 的 40 位小写十六进制提交 SHA。构建使用 public 模式与合成服务凭据。普通 CI 无生产部署权限。

`Web build and tests` 依次显示 lint、类型检查、测试、构建、打包和探针结果。安全继承、依赖审计、Gitleaks、CodeQL 各自独立运行。查看 `Web quality and runtime artifact` 确认五项作业全部成功。任一项失败、取消或跳过都不能通过。

本地先执行 `pnpm check:framework`，再执行 `pnpm run ci`。质量检查和构建顺序见 [package.json](../package.json)。[边界检查](../scripts/check-web-boundaries.mjs)限制 Web 引入后端实现和凭据。[API CI](https://github.com/gduf-community/competition-Q-A-website/blob/main/.github/workflows/ci.yml) 独立运行，确认该次使用的 Web 提交后再引用配对结果。

## runtime 产物

输出为 `build/release/runtime.tar.gz`、`build/release/runtime-manifest.json`，artifact 名为 `web-runtime-<精确 SHA>`。manifest 包括版本、unit、repository、sha、可选 companionSha、lockSha256、payloadSha256、server、Node 版本、platform 和 arch。

脚本要求当前 HEAD 等于指定源码 SHA，跟踪文件无差异；检查环境文件、外部依赖链接与浏览器后端配置/凭据名，保留打包所需 pnpm 相对链接。它使用锁定的 tar 开发依赖，不依赖 Next 私有 compiled/tar。

解包探针在独立临时目录启动 standalone：Web `/sign-in` 返回 public 阻断 503，私有 POST `/api/me/session` 返回 404。该探针验证脱离源码目录的基本运行/边界，不验证页面完整业务、真实身份、生产网络或 S3。

Actions 的 artifact ID/digest 与 manifest 的 payload/lock 摘要分别记录；不同平台/架构产物不能因 SHA 相同就混用。Web CI 的手动输入 companion_api_sha 可固定配套版本；自动事件 manifest 的 companionSha 可为 null；跨仓联调仍需在任务/PR 记录精确 API SHA，不能从空 companion 自动推断版本匹配。

## 安全检查

PR 使用目标分支的基线，push 使用推送前的提交，新建分支和手动运行使用当前提交。安全继承与 Gitleaks 共用基线选择规则。Gitleaks 对合并提交检查相对于第一父提交的差异。分支变基后，两个作业各自在本地缺少旧提交时按 `github.event.before` 的完整 SHA 从 origin 补取，补取失败会中止相应作业。

安全作业基于候选提交和事件基线检查源码继承，构建与 CodeQL 检查 PR 合并候选。入口或依赖变化后，用 `node scripts/check-security.mjs snapshot` 查询摘要，在[策略](../.github/security-policy.json)逐方法登记实际控制和负向测试，指定可信基线 `SECURITY_BASE_SHA` 运行 `pnpm security:check`。修改基线不能替代审查。

Web 传输层的 `permittedBrowserRequest` 只有在 handler 顶层明确 `if (!predicate(...))` 后无条件返回 4xx 或抛错时才获得 Origin 信用；忽略返回、反向/组合/嵌套条件与符号遮蔽不授信，未知形态需重新核对。`privateNoStoreHeaders` 仅登记私有响应缓存能力；二者不能证明身份、业务授权或当前权限。BFF/proxy 的精确 review 逐项说明 API 职责与 Web 职责，并关联实际入口的拒绝、缓存和 Cookie 回归。公开素材仍沿用 API 的缓存策略，成功页面 handoff 不新增私有缓存头；官方获奖路径和名人堂待审照片预览强制私有 no-store，传输回归同时检查上游误给 public 缓存头时仍不能覆盖该保护。

依赖与 CodeQL 例外应绑定具体版本或发现指纹，注明理由和到期日。详细判定见[安全检查器](../scripts/check-security.mjs)。真实入口、运行进程和回退需按[部署记录](./阿里云ECS部署.md)独立核验。
