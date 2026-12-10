# Web #181 图片发现与无 IO 回退（2026-12-10）

C 原来的前四张原生图片不能覆盖真实首屏：禁用页面 JavaScript 后，390×844 可见 2 张且有 2 个 img；1440×900 可见 8 张却仅有 4 个 img；1440×1800 可见 20 张却仅有 4 个 img。修复将 C 当前最多 24 条全部交给原生 lazy，在首 HTML 提供候选，避免首屏等待 hydration/普通 observer。没有增加 priority、preload、调度器或其他页查询。

另一个真实故障是首页在缺少 IntersectionObserver 时，Framer useInView 抛出构造异常，整页落入错误边界。现有 FadeInOnScroll 内的兼容 hook 让 Framer 观察空 ref，能力缺失时显示最终状态；StaggerChildren 复用同一个回退；AwardWall的逐卡透明门控在下述可见性回归后移除。普通浏览器继续原有观察与动画。首页证书仍在已测得远离首屏的位置使用 LazyFillImage 的近视口 gate；动态授权素材仍 unoptimized。

## 固定环境与原始证据

- Node 22.23.5、pnpm 10.34.5、Windows、已安装 Chrome 159.0.8154.58，桌面浏览器模拟视口，非真机。
- 基线 Web `bec54f80a1f47170f104061680076abdf544a34a`，构建 `Sqffa1TTUOx_kuNvuIGtV`；处理构建 `E-Bn8dlm4wwgbyRnxY-ou`，修改源摘要见[原始样本](./issue-181-samples.json)。API `281e1b4d34839e6aac9b5fb81eec71d957599093`。
- 独立 API/PostgreSQL/Web，30 条合成记录，指定赛事 25 条、当前 24 条，横/竖 PNG；未使用真实学生、OSS 或生产数据库。
- 390×844 / 1440×900、DPR1；正常网络 CPU1 与 CDP 150ms、1.6Mbps 下载 / 0.75Mbps 上传、CPU4。每个冷缓存使用新 context，暖缓存为同 context reload；每格 5 份完成样本，前后各 40 份。
- 本机原始完整 resource/PerformanceObserver 数据及每种视口/网络首样本 Performance trace 保存在工作区 `.audit/issue46/browser181-perf-*`。入库 JSON 保留全部 80 份完成样本、LCP 元素与四阶段、文档 TTFB、图像请求/TTFB/字节、JS、CLS、Long Task、失败及源码摘要，便于复核。
- Chrome 自动更新使早期基线混用了158/159，旧数据保留但排除；本表已在159下重测完整40份基线。处理首轮桌面弱网暖 repeat2 的可见图等待超时 45s，日志保留。其原因未获完整失败 DOM 证据，不能断言为限流或组件故障；同条件 repeat2–5 的 8 份冷暖复测完成。原始尝试并非全部成功，完成样本不等于零失败率。

## C 同条件对照

下表为各格 5 次的中位数，时间 ms；末列是浏览器报告的图像 encodedBodySize 字节。原始 JSON 同时保留 min/max，n=5 的最大值不能当稳定 P95/P99。短标题固定在“合成首屏发现赛事”，每个新 fixture 的随机 ID 与响应版本变化是已知限制。

| 视口 / 网络 / 缓存 | LCP 前→后 | 可见图完整前→后 | 初始图像请求前→后 | 图像正文前→后 |
| --- | --- | --- | --- | --- |
| mobile / 正常CPU1 / cold | 520 → 496 | 545 → 534 | 4 → 5 | 96398 → 121345 |
| mobile / 正常CPU1 / warm | 244 → 264 | 276 → 324 | 4 → 5 | 0 → 0 |
| mobile / 4G+CPU4 / cold | 3068 → 3016 | 3069 → 3041 | 4 → 5 | 96398 → 121345 |
| mobile / 4G+CPU4 / warm | 892 → 576 | 864 → 545 | 4 → 5 | 0 → 0 |
| desktop / 正常CPU1 / cold | 440 → 584 | 711 → 613 | 12 → 24 | 288840 → 576076 |
| desktop / 正常CPU1 / warm | 304 → 356 | 440 → 387 | 12 → 24 | 0 → 0 |
| desktop / 4G+CPU4 / cold | 3284 → 3148 | 4962 → 4437 | 12 → 24 | 288840 → 576076 |
| desktop / 4G+CPU4 / warm | 676 → 888 | 1714 → 1127 | 12 → 24 | 0 → 0 |

修复保证 HTML 发现范围，**没有证实字节减少或整体性能预算达标**。Chrome 原生 lazy 的提前范围较大：桌面本样本从 12 增到 24 个初始图像请求，移动从 4 增到 5；部分正常/暖缓存 LCP 或可见完成时间也有回退，不能把弱网桌面的可见完成改善外推到全部场景。#182 继续按实际渲染宽度/DPR选择已有尺寸，#64 必须使用最终配对构建核验资源与性能，不能用本次正确性修复替代预算签收。首页已知的远端折叠内容仍保持严格 gate；C 依赖原生扩展视口，不承诺 320px 外零请求。

可见完成指与视口相交的每个 C 图片 `complete && naturalWidth > 0` 后的首个 animation frame；C 卡片没有透明入场动画。LCP 单独记录绘制结果与元素，不能将 HTTP/完整下载认定为绘制完成。文本 LCP 的资源阶段为 0。未交互的 INP 缺失不填 0；本组不是 INP 或真实 CWV 实验。CLS 原始样本保留；系统负载、数据库和多连接下载竞争没有隔离到生产等价 cgroup，因果范围有限。

暖缓存的 Playwright/Resource Timing 可将底层 304 合并为 200，不能用这些状态推断未读存储。资格复核、ETag/撤回竞争与存储读取计数使用 API 独立 HTTP 回归；真实 OSS 仍待验收。

## 浏览器与回归

修复后的三个无 JS 几何样例均为当前 24 个 img，所有 2/8/20 个可见项均从 HTML 可发现。首页移除 IO 后证书图、标题、详情入口可用且无构造异常。更新既有 `tests/verify-awards-gallery.mjs`，加入高视口无 JS 和可选首页无 IO 场景。fixture 可提供 `homepageAwardId`；合成 ingress 可设置 `TEST_BROWSER_CLIENT_IP_PREFIX=127.0.0.`，为各独立场景分配测试客户端，生产限流不变。

组件回归 26/26、目标 lint、完整 lint（2 个既有 warning）、typecheck、生产 build 通过。详情链接、动态素材校验、坏图回退未改。截图见[高视口](../screenshots/issue-181-high-viewport.png)、[无 IO 首页](../screenshots/issue-181-home-no-observer.png)，均为合成资料。当前含fixture的16项入库浏览器检查通过，包含普通、减少动态效果和无IO三模式的实际可见性。

回滚本 PR 的 C 策略与兼容 hook 即恢复原行为；不需要数据库、存储或部署配置变更。真实 OSS、Safari/手机/微信、历史裁剪缩略图与生产性能不在已验证范围。

## 内容可见性补充（2026-12-10）

真实配对浏览器中，首页图片已解码、observer已命中视口，但逐卡包装器的inline opacity仍为0，持续30秒未显示。以下载完成截图不足以签收。移除AwardCard逐卡透明/位移/缩放包装，让证书卡片默认可见；保留网格滚动变换，减少动态效果用CSS直接禁用该变换。没有引入新的调度或状态。该修复针对已复现的显示阻断，不据此归因到具体库内部或声称主线程/CWV收益。

在本PR自身的新构建与API #179实现上，已有探针16项检查通过：普通、reduced-motion和无IO三种模式都在滚动后核验图片解码及所有祖先opacity非0，另有高视口无JS、A/B/C导航和分页检查。早期80份C性能样本保留其原构建和源摘要，未冒充此后首页修复的性能样本；最终配对指标由#64复核。
