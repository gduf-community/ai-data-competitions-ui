# Web #182 原生响应式证书（2026-12-10）

首页/C/D复用API已生成的320/960/1920 WebP。API提供可选`imageSources:[{maxDimension,imageUrl}]`，每个URL都经过现有公开资格与版本解析；Web不猜key或版本，也不预取详情页。旧API/历史单图没有候选时继续使用原`imageUrl`。

`maxDimension`是处理尺寸上限，不是实际图片宽度。竖图320档实际为160×320，不能标成320w。现有证书组件按固定槽位、网格断点和16px根字号的保守长边上界生成原生`picture/source`密度候选，浏览器在SSR后直接选择，resize自动重新选择。该保守上界可能让竖图多取一档；小原图仍不放大，不能从尺寸档名保证实际像素。动态素材保持unoptimized，无长期Next图像缓存。D保留eager加载，有原生候选时关闭不匹配的Next preload。

选中变体错误后仅尝试一个不同的已校验地址（优先960中图，其次原始URL），再失败显示原占位文本；固定槽位、标题和详情入口保持。已有单图错误与整页数据错误继续分开。

## 固定环境和证据

[原始80份样本、功能矩阵和29项探针](./issue-182-samples.json)。前后均为Windows、Chrome159.0.8154.58、Node22.23.5，真实独立PostgreSQL/API/Web与本地文件存储。未施加systemd/cgroup限额，无OSS调用。

| 阶段 | Web | API | Web构建 |
| --- | --- | --- | --- |
| baseline | `141a27e48ae394262aad1666e3a41ee442e922c7` | `c07ed37bb34cb8927c24a143a19208855506130d` | `kfGju3FKdfn3GXK47RB1J` |
| treatment | `418f7ad15a87702ccdde6d3f53519fcc27caa0e2` | `f51d43a3074956a2a7530f7f893ba8bccca1cbf2` | `Vg8Vgx0WjjEOanL4sNpWl` |

合成30张、2赛事、2年度；C当前24条，源为2400×1200或1200×2400的文字/边框PNG，实际调用API处理函数生成三尺寸。性能采样390×844：C DPR3、D DPR2；正常网络/CPU1与受限4G（150ms、1.6Mbps下行、0.75Mbps上行）/CPU4，冷/暖各5份，每阶段40份。冷为新浏览器context，暖为同context reload；固定同一变更组，未更改字体、编码参数或资源限额。

这不是同进程交错A/B；API候选解析是本次必要配套，属于端到端treatment。不同fixture的ID/版本不同、内容和分布一致，启动/系统调度仍可能影响延迟。每格5份仅用于方向诊断，不足以判断稳定P95/P99。

## 清晰度与字节取舍

真实编码像素由`createImageBitmap`或Sharp读取，不用经过density折算的`naturalWidth`代替。10组C/D覆盖390/1440的DPR1/2/3、800、844×390、320、1440×1800：两种方向均满足`min(实际contain绘制长边×DPR,1920)`的可用像素要求；并验证无JS桌面→移动resize、首页省流开/关、reduced-motion无网格transform、C/D缺大图→中图及全部候选撤回404。数值验收限定这些合成输入和默认字号，不能替代真实证书文字/真机视觉验收。

- C首个竖图由160×320（484 B）变为960×1920（7,484 B），解决原高DPR模糊，同时增加字节。普通网络的已请求图片中位数5→9；受限网络5→5。浏览器原生lazy的请求范围会变化，不是只请求可见两图。
- D横图在DPR2由1920×960（7,588 B）改960×480（2,654 B），正文减少约65%；这个样例不代表全站图片都减少。
- 以下图片传输是ResourceTiming `transferSize`（含协议开销），可见完成为可见图ready的探针时刻，不是呈现时间。LCP另由浏览器PerformanceObserver记录；C中的LCP可能仍是文本，不能把完整页Long Task直接归因图片。

| 页面/条件 | LCP中位ms 前→后 | 可见完成ms 前→后 | 图片传输B 前→后 | CLS |
| --- | --- | --- | --- | --- |
| C正常冷 | 384→392 | 398→416 | 3,954→71,632 | 0→0 |
| C正常暖 | 244→272 | 279→337 | 1,500→2,700 | 0→0 |
| C受限冷 | 2,672→2,712 | 4,662→4,678 | 3,954→39,376 | 0→0 |
| C受限暖 | 844→728 | 1,142→1,043 | 1,500→1,500 | 0→0 |
| D正常冷 | 280→248 | 386→320 | 7,888→2,954 | 0→0 |
| D正常暖 | 240→196 | 264→227 | 300→300 | 0→0 |
| D受限冷 | 1,684→1,764 | 4,426→4,237 | 7,888→2,954 | 0→0 |
| D受限暖 | 684→568 | 871→697 | 300→300 | 0→0 |

可见图片TTFB中位数：C正常冷60→72ms、D正常冷49→28ms；受限各格约150ms。文档TTFB、全部ResourceTiming、Long Task与布局偏移原值均保留在JSON。暖缓存图片正文`encodedBodySize`为0；原始CDP状态只有数字没有URL映射，不据此声称某个304必定属于图片。资格复核/304/旧版本/多引用由配对HTTP回归另验，SQL与OSS成本也不能从浏览器缓存字节推断。

**本次通过像素/资格/回退要求，但没有通过全场景省40%或P95不回退的性能结论。** 后续#64按清晰度与资源预算一并签收，不能只选择D的节省数字。

## 验证、失败和复现

组件/合同28/28、lint/typecheck/build通过；API候选DB15/15、46份实际SQL计划保持C look-ahead最多25行。配对完整HTTP结果和精确最终CI见两侧PR。手工`tests/verify-awards-gallery.mjs`本次29项，包含原16项及12组C/D DPR与一次缺大图回退。可选fixture配置`responsiveCertificateId`、`responsiveMaxDimension`、`missingVariantCertificateId`、`missingVariantUrl`和`fallbackVariantUrl`，按脚本头设置loopback Web/浏览器/fixture路径运行。

曾有无JS resize探针等待超时，但诊断图片已完成；改为Node侧读取fresh locator的ready状态。曾有缺大图时D原主URL也缺失而直接占位，修为优先中图的一次回退。另一次完整probe在C导航等待`load`30秒超时，前次harness总时长约20.9分钟；没有充分证据归因限流、网络或应用。补充pending/response/DOM失败诊断后，**保留相同load等待和全部验收**，重跑29项完成，harness约60秒。失败记录位于本地`.audit/issue46/browser182-functional/prior-timeout-*`，未删除失败，也不声称已证明超时根因。

截图只含合成资料：[移动DPR3](../screenshots/issue-182-mobile3-detail.png)、[桌面DPR2](../screenshots/issue-182-desktop2-detail.png)。原始采集脚本/完整日志在本地`.audit/issue46/verify-responsive-*.mjs`和`browser182-*`；每份入库样本绑定实现SHA、build和浏览器版本，后续文档/探针提交不冒充重新构建。

回滚Web候选消费即可继续兼容旧`imageUrl`；API可选字段也可单独撤销，没有新表、迁移或编码。真实OSS、生产cgroup/PSI与真机按用户确认留待验收；本轮不部署、不回填、不提高限额。
