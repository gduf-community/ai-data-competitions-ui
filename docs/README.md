# Web 文档

[本地配置与排错](./开发环境与HTTP边界.md) · [协作](./开源协作指南.md) · [API 文档](https://github.com/gduf-community/competition-Q-A-website/blob/main/docs/README.md)

- 查页面和跳转，运行 `node scripts/check-docs.mjs --facts`，流程见[页面与用户流程](./页面结构与用户流程.md)。
- 改界面，查[组件约定](./代码组织与组件约定.md)、[视觉与交互](./视觉与交互规范.md)和[兼容基线](./浏览器兼容策略与测试基线.md)。
- 改请求，查[HTTP 消费契约](./HTTP接口参考.md)、[搜索协议](./搜索协议.md)和[官方获奖名单](./官方获奖名单.md)。
- 做联调或发布检查，查[测试与验收](./测试与验收.md)、[CI 与构建](./CI与构建.md)和[ECS 部署记录](./阿里云ECS部署.md)。

[设计与调研](./设计与调研.md)和[历史归档](./archive/README.md)保留原稿和旧版本证据。只补充源码和测试无法说明的约束、决策或操作步骤。任务进展留在 Issue 和 PR。文档改动运行 `pnpm check:docs` 和 `git diff --check`。
