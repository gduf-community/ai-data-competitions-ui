# Web #46 / #64 本轮交付与验收记录（2026-12-10）

本轮按用户确认交付独立PR、本地与CI证据，真实OSS留待验收。10个原生子issue均有对应实现或证据PR；跨仓配套按根仓规范分别提交，**每个PR只包含一个issue**。PR仍待评审/合并，issue保持开放；没有部署、生产压测、迁移、历史回填或提高限额。功能交付与生产预算签收分别记录。

## 本次最小修复与配对

Web D保留原`/awards/[id]`分享直达，增加返回A入口，将`createdAt`明确标为“上传日期”；获奖年份单独展示。审图发现旧D硬编码浅色卡片，暗色模式outline按钮文字对比不足，现改用已有主题token，不改布局或重写页面。

API `getVisibleAwardById`先拒绝非法UUID，保留缺失/未公开记录404；移除吞掉所有读取异常的catch，使真实数据库/成员读取错误交给原Guard返回500。没有新增比赛join或公开资格政策，既有历史关联/成员表兼容保留。

最终浏览器Web `042951a75e2eb287b0ec268dc85740ce6c5043ee` / API `8743158962aeb756719594533b0351227777c99b`，Web build `iCzlOwW8oYSKv5sE9MZwT`，Chrome `159.0.8154.58`、Windows、Node22.23.5。真实独立PostgreSQL/API/Web、本地合成文件存储。完整本地HTTP88/88基于Web日期/返回实现`8ef4015`（最后主题class修订前）；最终完整Linux CI按两侧PR的精确head重新配对，不将旧构建冒称新实测。

## 子issue与交付

| 原任务 | PR / 证据 |
| --- | --- |
| Web #59 合同 | [Web259](https://github.com/gduf-community/ai-data-competitions-ui/pull/259)，冻结年份回退、证书记录数、状态/分页 |
| API #48 聚合分页 | [API239](https://github.com/gduf-community/competition-Q-A-website/pull/239)，真实SQL/HTTP |
| Web #61 A | [Web260](https://github.com/gduf-community/ai-data-competitions-ui/pull/260)，空集0统计、无IO回退 |
| Web #62 B | [Web261](https://github.com/gduf-community/ai-data-competitions-ui/pull/261)，摘要/HTTP404/故障 |
| Web #63 C | [Web264](https://github.com/gduf-community/ai-data-competitions-ui/pull/264)，24分页、清筛选恢复、比赛入口 |
| Web #181 图片发现 | [Web266](https://github.com/gduf-community/ai-data-competitions-ui/pull/266)，首HTML与高视口、可见性/缺IO；[80份对照](./issue-181.md) |
| API #179 比例 | [API245](https://github.com/gduf-community/competition-Q-A-website/pull/245) / [Web267](https://github.com/gduf-community/ai-data-competitions-ui/pull/267)，新thumb inside与完整contain |
| Web #182 DPR | [Web268](https://github.com/gduf-community/ai-data-competitions-ui/pull/268) / [API246](https://github.com/gduf-community/competition-Q-A-website/pull/246)，[80份尺寸/字节与回退证据](./issue-182.md) |
| Web #183 主线程 | [Web270](https://github.com/gduf-community/ai-data-competitions-ui/pull/270)，[20份trace/profile、真实交互和平台字体](./issue-183.md) |
| Web #64 集成 | 本PR及同名API配套分支，链接/最终CI在PR正文；[本次原始记录](./issue-64-samples.json) |

各Web分支按上表顺序堆叠，API按48→179→182→64堆叠，便于逐issue评审；合并顺序应先满足配套API合同，再消费Web。未把旧来源PR混成一个大PR。#179补充的CI来源文档不改变业务；历史失败run仍保留，最终head检查另核对。

## 功能验收

15组本地场景、入仓探针28项、Web目标29/29、API DB16/16及完整HTTP88/88通过；两仓lint/typecheck/build、安全继承通过。入仓探针为原16项+12组C/D像素检查；缺大图回退此前#182另有29项和本次所有图片失败场景，不把少一项误写成回归丢失。

- 390/1440、浅/深色、匿名/合成签名会话，真实键盘A→B、点击B→C→D、D→A；C 24+1分页、reload/返回恢复。A全局2年/2赛/30证书，B2030年2赛/28证书，C25证书一致；计数不是去重获奖人数。
- A/B正文0图片；C当前最多24条，D保持旧URL/历史标题、关联比赛、独立获奖年份与上传日期。年度/赛事不匹配、非法年份/UUID及随机缺失ID真实404。
- 首页精选关闭后详情仍公开，证明精选与approved独立。HTTP还覆盖pending/rejected、改名/同名不同ID、撤回/重发、版本、多引用和最后资格复核。
- 物理移除当前证书全部三份合成本地文件：D只显示图片占位，标题/返回可用。真实重命名测试表：A/B/C/D均显示“荣誉数据暂时无法加载”，不会显示空态或404；恢复表后“重新加载”成功。流式错误可能已发200头，报告保留实际状态，不以页面文案推断HTTP。
- 暗色修复后原outline入口实际合成前景/背景的WCAG对比度：mobile-light 14.32:1, mobile-dark 15.37:1, desktop-light 14.32:1, desktop-dark 15.37:1，均≥4.5。没有把DOM可见性当作全部视觉验收；截图人工复核过。该结果限定当前主题/字体，不覆盖所有hover/focus/系统高对比模式。

[移动深色详情](../screenshots/issue-64-mobile-dark-detail.png)、[桌面详情](../screenshots/issue-64-desktop-light-detail.png)、[所有变体缺失](../screenshots/issue-64-missing-all-variants.png)、[真实数据故障](../screenshots/issue-64-detail-data-error.png)。截图仅含合成证书/账号；full-page截取可能在当前滚动位置绘制fixed导航，不用于推断导航的文档绝对位置。

## 查询、性能与资源结论

API48/182已有0/10/50/200/1000集中/分散的46份实际SQL计划：A/B聚合、C look-ahead25/返回24，旧全量接口只作兼容/对照，不用于A/B/C。B 28→998条摘要883→886B是#62当时固定版本证据，不能当最终生产载荷。当前可选候选不进入A/B；页面/接口规模和当前公开资格另由本次HTTP对账。

图片与浏览器应读取各阶段原始样本：#181证明首屏可发现但原生lazy提前请求增加；#182证明DPR清晰度/安全候选，C下载字节增加、D样例中图正文减少约65%。若干暖缓存/受限LCP回退仍保留，**没有证明全部场景首屏减少40%或稳定P95不回退**。#183移动CPU4存在加载/滚动长任务，不能宣布“动画已无成本”。实验室交互也不是field INP。

最终本地完整HTTP中的1000证书诊断为5波×12并发、60请求、0错误、PG池上限5、峰值active5/waiting8、acquisition errors0；描述性P50约3169ms/P95约4103ms。该运行与独立浏览器功能检查同机重叠，不用于前后性能比较；60次不足以稳定估计P99。它是HTTP/池诊断，不是1/5/10/20并发浏览会话的生产容量验收。

| 验收层 | 本轮结果 |
| --- | --- |
| 当前源码/本地DB/真实HTTP/合成浏览器/适用CI | 有版本绑定证据，功能通过 |
| 资格复核后的素材ETag/304、旧版本/撤回、BFF错误/限流 | HTTP回归通过；不从暖缓存传输0直接推导SQL减少 |
| OSS次数/延迟/真实对象故障 | 用户确认留待验收，本轮本地存储不是OSS |
| 实际systemd/cgroup限额、memory.current/peak/events/pressure、MemoryHigh/PSI、生产PG/CPU/RSS | 未采集，NOT VERIFIED；未提高限额，不以无OOM/重启替代 |
| 稳定P95/P99、真机/生产CWV、所有场景40% | 未建立通过结论，不关闭预算缺口 |

## 发布、监控与回滚交接

评审按依赖顺序合并，配套发布需独立授权；本轮没有执行发布。可选`imageSources`兼容老Web/API，先发布API再启用Web消费；撤销Web候选消费即可回到旧imageUrl，API字段可独立回退。#179只影响新上传，已存对象不改，回滚fit不重建历史；去裁剪历史回填须另定批次/版本/恢复流程。

上线前在明确测试环境核对真实OSS、入口头重建及生产等价限额；保留各实例的版本、资源限额、负载与时段。分开观察文档TTFB/gate/SSR、API/SQL/池等待、素材发现/TTFB/正文/304、LCP元素/阶段、具体交互与CLS；监控Guard错误/429/502/503/504、PG waiting、MemoryHigh与PSI。发现资格/撤回回归应停止发布并回退受影响配对版本；延迟/内存回退依据相同条件窗口判断，不用平均吞吐替代尾延迟。

Web/HTTP原始日志与可重跑脚本在本地`.audit/issue46/verify-acceptance64-final.mjs`、`browser64-final`、`api64-http.log`。修复前暗色截图及初次新VM测试的模块interop/静态注释假设失败也保留；产品暗色修复后已重新构建并重跑完整浏览器矩阵。最终Linux CI链接在两侧PR，适用版本与历史失败分开。
