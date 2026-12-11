# Web #183 配对主线程、动画与字体诊断（2026-12-10）

当前字体消费和导航可用；移动CPU4仍有加载及滚动长任务。本次没有足够的单变量因果证据将这些长任务归为AwardWall某项动画，保留现有实现，不扩大为框架/共享布局重构。字体预载已在历史PR取消，当前无需再次修改。**不是“无主线程瓶颈”，也没有声称性能改善或真实CWV通过。**

## 条件与方法

Web `38ea2ad32f66d2e296a0e1efa2f583579981ded0`，API `e379e94a7220d64fa758a898eb913646bd970197`，build `Vg8Vgx0WjjEOanL4sNpWl`，Chrome159.0.8154.58/Windows/Node22.23.5。真实独立PostgreSQL/API/Web、本地文件存储，合成横竖证书及20条首页精选，无真实资料或OSS。API后续单元测试替身修复不改变本次业务代码。

移动390×844/DPR3/CPU4/150ms/下行200KB/s；桌面1440×900/DPR1/CPU1/40ms/下行1.25MB/s，上行93.75KB/s。每设备冷/暖各5份，共20份。冷为新context，暖为相同context再次导航；每份加载首页，实际wheel滚动进入荣誉墙，确认图片完成且全部祖先可见，使用Tab/Shift+Tab/Enter进入D并返回，再实际click进入D并返回。没有取消默认导航或用脚本派发事件代替真实输入。

每份同时保存PerformanceObserver的LCP/Long Task/Layout Shift/Event Timing、ResourceTiming、Chrome timeline和1ms CPU采样。此诊断带trace/自动化开销，不能与#182无profiler样本混作A/B。主机未隔离CPU、无生产cgroup限额；采集中有短暂的终端只读/测试操作，不能据此推断生产分位数。没有treatment，所以不报告改善率。

## 结果

下表每格5份的中位数；交互列为**各次已记录交互的最大duration**再取中位数，不是INP。Event Timing阈值16ms，未记录的更快事件属于缺测，不补0。

| 设备/缓存 | LCP ms | 加载Long Task总ms | 滚动Long Task总ms | 本次最大观测交互ms | 字体传输B | JS传输B |
| --- | --- | --- | --- | --- | --- | --- |
| mobile/cold | 2148 | 2182 | 107 | 136 | 352540 | 307169 |
| mobile/warm | 568 | 325 | 180 | 160 | 0 | 0 |
| desktop/cold | 668 | 481 | 0 | 40 | 352540 | 330587 |
| desktop/warm | 396 | 0 | 0 | 40 | 0 | 0 |

LCP元素均为Hero H1，中文标题没有等待荣誉墙。字体冷请求1份352,240B正文/352,540B传输，暖传输0；Mono正常/斜体均unloaded，无额外字体下载。Chrome平台字体审计在390/1440均确认H1的18个中文字形使用Microsoft YaHei，分隔符使用Inter Variable；CSS的Inter fallback保留，不能将Inter当成覆盖中文的字体。没有预载全部字体或新增字体库。

CLS中位数各格接近0，20份最大0.010999983；未把它写为全部零。原始Layout Shift来源矩形保留，但序列化未保留可可靠回溯的DOM身份，不能强行归因字体。图片contain和槽位继承#182，未发现整卡透明；独立reduced-motion/缺IO回归见#181/#182。

## 调用栈与归因边界

移动首份滚动段约2.54s，两次RunTask约51/61ms；暖首份约2.80s，两次约71/62ms。trace和CPU profile同时出现共享React提交、浏览器原生样式/布局、Next/Image挂载/图片src赋值、header被动scroll处理、Framer keyframe解析以及Playwright的check/computeBox。样例profile里共享React的`hH`对应img提交分支，header函数`a`对应`setScrolled(window.scrollY>28)`；不能将共享chunk全部时间算给AwardWall。

可在压缩trace中分开查看EvaluateScript、v8.compile、FunctionCall、IntersectionObserver计算、FireAnimationFrame、UpdateLayoutTree、Layout、Paint和Decode Image。durations为各事件独立累计，存在父子嵌套，**不能相加作为总CPU**；V8编译事件也不代表全部JS解析。生产bundle未提供组件级sourcemap/React profiling，CPU采样包含native `(program)`，本次不能精确拆出hydration或Framer的独占CPU，更不能由Long Task总时长直接推出某个组件重构的收益。

结论：当前字体请求/系统中文回退和20份实际导航通过（VERIFIED）；“只改一项动画就能消除移动长任务”的因果主张为INCONCLUSIVE。P2允许据证据决定不改，本PR交付当前诊断和未解决项，保持reduced-motion、键盘与安全错误回退。#64继续汇总预算，不把本结论当性能门槛全通过。

## 工件与复现

[20份原始样本、完整事件与每份trace/profile SHA256](./issue-183-samples.json)。入库两份代表性原始trace/profile（gzip，解压后可在Chrome Performance加载）：[移动trace](./issue-183-mobile-cold-1.trace.json.gz)、[移动CPU profile](./issue-183-mobile-cold-1.cpuprofile.gz)、[桌面trace](./issue-183-desktop-cold-1.trace.json.gz)、[桌面CPU profile](./issue-183-desktop-cold-1.cpuprofile.gz)。其余18份完整压缩工件、脚本`verify-main-thread183.mjs`、字体审计`verify-font183.mjs`和日志保留在本地`.audit/issue46/browser183*`。原始数据不包含生产密钥；本地fixture使用合成账号。

复现需按API工程文档构建精确配对仓库、准备独立回环PostgreSQL测试库；脚本复用现有HTTP fixture及临时本地存储，finally写done、关闭服务并销毁测试库。当前build与#182相同，本PR仅更新文档/证据，不重复声明新构建。字体/主线程本次没有新产品代码，回滚仅移除此报告和工件；历史字体改动仍由历史PR维护。

每格5份不足以验收稳定P95/P99，实验室交互不等于field INP。真实OSS、真机和生产资源/PSI按本轮交付边界留待验收；不部署、迁移、回填或提高限额。
