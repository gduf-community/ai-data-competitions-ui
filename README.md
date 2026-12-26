# 学院竞赛管理与问答平台 Web

Web 负责页面、组件、SSR 和同源 BFF。认证授权、业务规则和数据写入由 [API](https://github.com/gduf-community/competition-Q-A-website) 处理。

按 [.node-version](./.node-version) 和 [package.json](./package.json) 选择 Node.js 和 pnpm。先启动本地 API，将 [.env.example](./.env.example) 复制为 `.env.local`，在两端设置相同的随机 `API_SERVICE_TOKEN`。

```sh
pnpm install --frozen-lockfile
pnpm dev
```

访问 `http://localhost:3000`。默认 `public` 只提供公开预览，登录和写入需按[联调说明](./docs/开发环境与HTTP边界.md)配置 `trusted` 和隔离合成数据。

提交业务改动前运行 `pnpm check:framework` 和 `pnpm run ci`。联调与浏览器检查见[测试与验收](./docs/测试与验收.md)。

[Web 文档](./docs/README.md) · [参与贡献](./CONTRIBUTING.md)
