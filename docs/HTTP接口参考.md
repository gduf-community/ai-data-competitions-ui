# Web HTTP 消费契约

## 先选择调用入口

| 调用方 | 使用入口 | 可访问范围 |
| --- | --- | --- |
| 浏览器组件 | 同源 `/api/...`，JSON 优先用 `requestJSON`，上传用 `fetchWithCsrf` | 必须命中 BFF 的路径和方法策略；完整业务要求 trusted 模式 |
| Server Component / 服务端数据函数 | `lib/data` 按领域调用 `readAPI` 或 `readOptionalAPI` | public 只允许公开读取策略；trusted 可带当前会话读取业务数据 |
| Web 页面入口检查 | `proxy.ts` → API `/api/web/access?path=...` | Web 内部服务调用，浏览器 BFF 不开放此路径 |

源码：[BFF](<../src/app/api/[...path]/route.ts>)、[传输策略](../src/lib/web-transport.ts)、[SSR 客户端](../src/lib/web-api.ts)、[数据适配](../src/lib/data)、[浏览器客户端](../src/lib/http-client.ts)、[页面 proxy](../src/proxy.ts)。运行配置见[开发环境与 HTTP 边界](./开发环境与HTTP边界.md)。

API 路径和方法从 [API 仓库](https://github.com/gduf-community/competition-Q-A-website)运行 `node scripts/check-docs.mjs --facts` 查询。浏览器能否访问由 [hasBrowserApiCapability](../src/lib/web-transport.ts) 判定，公开 SSR 另查 `permittedPublicServerRead`。公开预览可读取已发布通知、允许的素材和跳转，不能登录或写入。Auth.js 的 catch-all 只允许策略列出的子路径。

`[id]`、`[slug]` 等是路径占位符，实际请求须编码 ID。表中的 GET 对应 BFF 通常同时允许 HEAD；源站如何生成 HEAD 由对应 GET/框架处理，不代表新增业务操作。OPTIONS 虽由 catch-all 导出，当前策略没有允许项，返回 404。

## 请求、会话与错误约定

- 普通请求体用 `application/json`；表单上传用 `FormData`，不要手填 multipart 的 Content-Type/boundary。响应包裹按接口分别为 `data`、`application`、`competitions` 等，没有统一的 `{code,data}` 成功封装。
- 浏览器不发送服务 Bearer。Web 从运行时创建 `Authorization`，不转发浏览器自带的 Authorization；仅 trusted 转发会话 Cookie 和上游 Set-Cookie。会话签名、权限、对象归属和状态转换由 API 再次校验。
- trusted BFF 要求 Host 等于配置的 Web host；写请求要求 Origin，缺失时使用 Referer 的 origin。业务 CSRF 使用 `competition_csrf_token` Cookie 与 `x-csrf-token` 头；`fetchWithCsrf` 仅在同源写入且 Cookie 存在时补头，不负责获取缺失令牌。Auth.js 登录/退出另使用其自身 CSRF 流程。
- `requestJSON` 的请求体类型、空载荷及错误/取消行为由[客户端](../src/lib/http-client.ts)与[编译期和运行时回归](../tests/http-client.test.ts)定义；测试类型检查已接入 `pnpm typecheck`。泛型仍是消费端声明，不是运行时响应校验。
- `readAPI<T>` 使用 `no-store`、手动重定向和 15 秒超时；`readOptionalAPI` 只将 404 变成 null，详情页自行决定是否调用 `notFound()`。`getWebSession` 仅把 401 视为匿名，其余服务故障继续抛出。
- BFF 保留上游状态、流式 body、下载响应头和重定向；API 同源的 Location 改写到 Web origin。SSE、multipart 和多 Set-Cookie 按传输策略转发，不能一律调用 `response.json()`。

| 状态/来源 | 典型含义 | Web 处理 |
| --- | --- | --- |
| BFF 404 | 当前模式、路径或方法不在策略中 | 先核对调用入口，不视为业务对象不存在 |
| BFF 403 | trusted Host/Origin/Referer 不符 | 检查规范 origin 与代理配置 |
| API 400 / 422 | 参数或字段不合法 | 读取 `message`，有 `field` 时定位表单字段，保留输入 |
| API 401 / 403 | 未登录、无权限或对象范围不符 | 按页面流程登录/展示拒绝；不要重试绕过权限 |
| API 404 | 对象不存在或当前不可见 | 详情页显示不可见；素材保留文字与失败状态 |
| API 409 | 状态或版本冲突 | 保留编辑，重新读取核对；不要覆盖服务端版本 |
| API 410 | 旧社团审核/授权写入口退役 | 转向当前工作台或用户授权入口 |
| API 429 | 限流 | 尊重 `Retry-After`（若返回），给出稍后重试 |
| API 501 | 安全动作没有真实执行器 | 明确未执行，不能显示动作成功 |
| BFF 502 / API 503 / 5xx | 传输失败、服务未就绪或内部故障 | 提示服务错误及可操作重试，不伪装成空列表 |

错误体至少按实际返回检查 `message?`，部分接口只有 `code`；社团可带 `code`/`field`，搜索有专门错误码。配置解析发生在 BFF relay 的 try 之前，非法运行配置可能形成框架错误，不能全部归为 502。公开错误不输出内部日志或响应中的敏感数据。

## 账号、通知与安全

学生注册、本人资料提供的学号与报名申请人/队员表单均要求恰好 9 位 ASCII 字母/数字，拒绝前后空格、换行和特殊字符；资料空值/未提供保留原可选语义。API 是最终校验边界，教师注册、历史数据、身份和唯一性规则不变。

通知 GET `/api/notices/[id]/open` 仅检查有效性并跳转，不再保存已读或点击。显式已读继续 POST `/api/me/notices/read`，Web 复用 requestJSON 自动附加 CSRF/Origin 所需头，keepalive 保留导航时的请求机会。导航链接与公开 BFF 白名单保持原路径/方法。

密码重置后所有旧 Cookie（包括其他设备）失效，需要重新登录。安全中心 SSE 最多 60 秒并按既有客户端重连，API 持续复核权限/账号/会话版本和到期时间；每进程每用户最多 2 条、总计 50 条。统计响应保留 DTO，但不返回具名用户意向；数据规模/超时或忙碌返回 503/Retry-After，不展示截断统计。精确 API 实现和迁移见 [API 认证模块](https://github.com/gduf-community/competition-Q-A-website/blob/main/docs/modules/认证与会话.md)。

白名单表单通过 `POST /api/admin/security/actions` 创建 `{actionType:"allow_ip",targetType:"ip",targetValue,reason,ttlSeconds}`；响应 `{action}` 的 pending 仅表示待另一位管理员复核，不增加本地白名单。旧 `POST /api/admin/security/ip-whitelist` 也改为返回 `{action,pendingApproval:true}`，不再返回 `{item}` 或立即生效。默认/最大期限 24 小时，从创建时计，执行不延长；execute/rollback 仅支持 allow_ip/ip，分别要求 pending/success。本人自批 403、状态/到期冲突 409、未接执行器 501；必需审计失败不提交实际变更，JSON 正文实际流超过 1 MiB 拒绝。

## 私信

以下路径共用 `/api/me/messages` 前缀，仅 trusted 模式的已登录用户可用。Web 通过同源 BFF 转发，写操作沿用 CSRF。每次请求附带 `x-messaging-user-id` 校验标签页当前账号，实际身份和权限由服务端会话确定。收到 401 或 `409 ACCOUNT_CHANGED` 后清空当前私信视图并重新验证身份。所有私信响应强制 `private, no-store`，公开预览和公开 SSR 不提供私信读取能力。

| 方法和路径 | 请求与返回 |
| --- | --- |
| GET /unread | 返回总开关、场景开关、`readOnly`、全站联系和举报处理权限及未读数。总开关关闭时隐藏入口。只读时禁止发送和修改队长咨询偏好，服务端返回 409 `READ_ONLY` |
| POST /resolve | 传 `{source}`，返回会话预览和发送权限。尚无消息时 `thread.id` 为空 |
| POST /send | 传 `{source,text}` 或 `{threadId,text}`，正文去空白后 1 至 1000 字。使用 UUID 格式的 `Idempotency-Key`。同一次发送失败后重试保留原键及原请求体。成功返回 `threadId` 和 `message` |
| GET /threads | 可传 `kind=team` 或 `kind=admin`，后者包含报名联系。每页最多 20 条。把 `nextCursor` 原样作为下页 `before`，旧响应缺少游标时才回退到末条 ID。每条只取 `id`、`kind`、`title`、`peer`、`muted`、`unread`、`updatedAt`、`lastText` |
| GET /threads/{id} | 打开会话后读取来源、发送权限、受限原因、剩余额度、拉黑状态和双方已读进度。默认最近 50 条。早于 `before` 或晚于 `after` 的序号分页，两者互斥，按序号升序显示 |
| POST /threads/{id}/read | 用 `{seq}` 确认已读，后台标签页和列表预览不触发 |
| POST /threads/{id}/settings | 传 `{muted}` 或 `{blocked}`。免打扰会话在列表保留未读数，顶栏计数排除该会话 |
| POST /preferences | 队长用 `{teamId,acceptsMessages}` 调整本队是否接受新咨询，当前值取自队长的队伍详情 |
| POST /report | 用 `{messageId,reason}` 举报对方发来的单条消息，原因 1 至 500 字 |
| GET、POST /reports | 有权处理者读取最早 20 条待处理举报。写操作传举报 ID 和 `action`，可选 `dismiss` 或 `restrict`，后者禁言 24 小时 |

`source` 包含 `kind` 和 `id`。组队使用 `team` 对应队伍、`application` 对应入队申请、`membership` 对应队员关系。正式报名使用 `registration` 和报名编号，全站联系使用 `admin` 和用户 ID。数据字段见[会话契约](../src/lib/contracts/messages.ts)。

## 组队与报名

| 方法和路径 | 用途 |
| --- | --- |
| GET /api/teams、/api/teams/competition-options、/api/teams/{id} | 仅可招募队伍的分页摘要、含导师要求的可选赛事和详情。公开模式仅读取公开内容 |
| POST /api/teams、PATCH /api/teams/{id} | 创建时携带 registrationDraft（statement、advisors），修改招募信息不覆盖草稿 |
| GET、POST /api/teams/{id}/applications | 队长查看待审队列、本人发起申请 |
| POST /api/teams/{id}/leave 或 /dissolve | 成员退出或队长解散 |
| GET /api/me/teams、/api/me/team-applications | 工作台用 `?view=overview` 只取 `teams`、`profileComplete` 和 `enabled`，由后一接口按角色分页加载申请。前一接口无参数时仍带两组申请 |
| POST /api/team-applications/{id}/cancel 或 /leader-review | 本人取消或队长直接批准、驳回 |
| GET /api/me/team-notifications、POST /api/me/team-notifications/read | 最多 50 条当前有效的本人未读通知，含队名。按本人通知 ID 标记已读 |

登录态读写需要 trusted 模式，Public 不转发个人身份。申请和队伍命令按原对象版本提交，写操作沿用 CSRF 保护。同一提交重试复用 Idempotency-Key，输入变更生成新键。409 后刷新状态并保留本地输入，失败不得渲染为成功空列表。

可选赛事和队伍详情用 `minCapacity` 表示招募容量下限，至少为 2，且不得低于赛事最低人数。队伍详情还计入已确认人数，并返回 `minTeamSize` 和 `maxTeamSize`。赛事限额变化后，队长仍可保留原容量停止招募。

队伍的 `capacity` 保留设置值，`effectiveCapacity` 用于展示名额及判断申请和报名资格。广场按当前账号的 `isCaptain` 隐藏联系自己的入口。详情和个人申请列表仅返回待审项，计数和分页排除已结束的申请。详情不展示审核理由或操作日志。审批后工作台重取队伍、通知和当前申请页。

本人队伍和详情返回 profileComplete，表示当前用户的报名资料是否齐全。队伍详情用 inWindow 表示比赛是否在组队时间内。确认组队先按当前版本 PATCH 停止招募，成功后进入报名页。只有队长的队伍详情可以返回 registrationDraft，报名页用它预填说明和导师。公开卡片、成员和管理员不会收到草稿。

报名沿用 POST /api/applications 和 PUT /api/applications/{id}。已确认队伍使用 teamId、expectedTeamVersion 及表单内容，成员身份不可由客户端指定。区分 verified_team 和 legacy_manual 来源。报名详情、补交和管理审核看历史快照，当前账号资料修改不覆盖既有快照。

## 公开门户：SSR 读取合同

下列 JSON 路由供 Web 服务端调用，浏览器 BFF 不开放（官网跳转单列在素材节）。DTO 字段定义在 [public-portal](../src/lib/contracts/public-portal.ts)、[portal](../src/lib/contracts/portal.ts)、[profiles](../src/lib/contracts/profiles.ts)、[clubs](../src/lib/contracts/clubs.ts)、[questions](../src/lib/contracts/questions.ts)。

| GET 路径 | 参数与返回包裹 | 主要消费者 |
| --- | --- | --- |
| `/api/homepage` | 无查询；`{featuredCompetitions, awardShowcaseEntries, hallOfFameEntries}` | 首页；`getHomepagePortalData` |
| `/api/competitions` | 搜索使用 `search=1&q&mode&page&pageSize`，可加 `year/status/defaultYear=latest`；返回 `{competitions,items,total,query,years,resolvedYear,searchCapabilities}`。显式 year 优先；无 year/defaultYear 仍为全部年份。旧有界读取用 `limit/offset/sort/keyword/year/status`，响应不变 | 比赛列表一次请求返回当前页、年份桶及能力 |
| `/api/portal/competitions/[id]` | `{competition: PublicCompetitionDetail}`；含 `attachmentLinks: {id,name,href}[]`，不含 storageKey、bucket、报名表与私有行 | 公开比赛详情 |
| `/api/portal/competitions/[id]/attachments/[attachmentId]` | 公开附件字节；仅 `visibility=public` 且比赛非 draft/archived；404 统一隐藏不存在/无权限；响应不含 storageKey | 只读页附件下载，经 Web BFF 精确转发 |
| `/api/competitions/[id]/showcase` | `{posts, entries}`；posts含excerpt而非全文content | 比赛经验文章与人物展示 |
| `/api/notices/published` | `limit`、`offset`；`{notices: PublishedNoticeRecord[], total, limit, offset, hasMore}` | 通知页、导航铃铛、弹窗；导航使用最多 20 条 SSR 记录，只读通知页按 20 条分页 |
| `/api/awards` | `{awards: AwardGalleryRow[]}` | 旧兼容长廊读取；A/B/C不使用全量查询 |
| `/api/awards/years` | `{totals,years}` | A：年度/赛事聚合，无证书图片 |
| `/api/awards/years/[year]` | `{year,competitionCount,certificateCount,competitions}` | B：年度赛事与等级统计 |
| `/api/awards/years/[year]/[competitionId]` | 默认/最多24条；`{year,competitionId,competitionTitle,certificateCount,levels,awards,page}` | C：服务端分页；page/兼容cursor互斥，levels/excludeLevels互斥 |
| `/api/awards/[id]` | `{award: PublicAwardDetail}` | 单张奖状详情 |
| `/api/hall-of-fame` | 默认返回 `{entries: PublicHallOfFameEntry[]}`；开启 `HALL_OF_FAME_HIERARCHY_ENABLED` 后总览消费 `?view=names`（`PublicHallOfFameNamesOverview`）、详情页消费 `?view=level&level=1|2|3`（`PublicHallOfFameLevelDetail`） | 公开名人堂总览与等级详情页（Web #206） |
| `/api/profiles/[id]` | `{profile: PublicProfile}`（含正式展示快照 `level/memberStatus/portraitUrl/portraitThumbUrl`、稳定序 `milestones` 与含excerpt、不含content的 `experiencePosts`摘要） | 公开人物资料、进阶履历与经验展示页（Web #207） |
| `/api/profiles/[id]/experiences/[postId]` | `{post: PublicExperiencePost}` | 公开经验详情 |
| `/api/clubs/[slug]` | `{data: {contacts}}`；公开联系人仅消费 `contactType/label/value` | 社团详情 |
| `/api/clubs/[slug]/contents` | `type/limit/offset`；`{data:ClubContentSummaryRow[],pagination:{total,limit,offset}}`。显式 `overview=1` 同时增加按四类型的 `counts` 和安全联系人 `contacts` | 社团详情以 URL type/page 只取当前类型20条，切分类与翻页再取，其他分类只展示计数 |
| `/api/clubs/[slug]/contents/[id]` | `{data: PublicClubContent}` | 社团公开内容详情 |
| `/api/questions` | 必须指定 `competitionId`；搜索用 `search=1&q&mode&page&pageSize`、可选 `status=open/closed`；`{questions,items,total,query,competitionId,filters,page,pageSize,hasMore}`。旧有界列表只返回 `{questions,page,pageSize,hasMore}` | 比赛问答列表、比赛详情问答摘要 |
| `/api/questions/[id]` | `competitionId` 绑定比赛作用域。Web 显式 `paged=1`，可加 `answerPage/answerPageSize/commentPage/commentPageSize/commentAnswerId/commentParentId`；默认/最多20/50条答案和某线程的直接子评论，增加 `pagination/commentCounts/replyCounts/commentParent/commentAnswer`。无 paged 保留旧完整数组响应 | 问答详情按 URL answerPage/thread/parent/commentPage 导航，每层回复独立分页；采纳答案在首个答案页优先 |

`PublicCompetitionSummary` 只含 ID、标题、分类、年份、认定、状态、摘要、负责单位、报名模式/人数限制、四类时间、官网/推文 URL 和 CTA 字段。详情增加地点、说明、亮点、时间线、FAQ、受控附件链接和关联问答；`attachments` 文件名数组保留为兼容字段，新消费者使用 `attachmentLinks`，且不暴露 storageKey、bucket 或内部路径。报名表使用 trusted 的 `/api/competitions/[id]` 返回 `{competition: Competition}`。不要将公开详情类型当成完整报名配置。

合同中的社团/经验 `Date` 是适配后的本地类型，JSON 时间仍为字符串或 null；[发布日期适配](../src/lib/data/publication.ts)统一恢复创建、更新和发布时间，其余字段由对应领域恢复。其他 DTO 的字符串时间按各自定义消费，不能对整个响应盲目转 Date。

比赛与问答的查询参数、排序和错误码见[搜索协议](./搜索协议.md)。荣誉聚合与分页见[成果与奖状](https://github.com/gduf-community/competition-Q-A-website/blob/main/docs/modules/成果与奖状.md)。

## 登录与注册

这些请求只在 trusted 的同源 BFF 可用。客户端入口位于 [认证页面](<../src/app/(auth)>)，业务会话 DTO 在 [client-session](../src/lib/auth/client-session.ts)。

| 路径与方法 | 请求 | 成功消费/限制 |
| --- | --- | --- |
| GET `/api/auth/csrf`、`/session`、`/providers`、`/signin`、`/error` | Auth.js 协议 | 由 `next-auth/react` 等现有调用消费；不是平台通用 JSON 包裹 |
| POST `/api/auth/callback/credentials` | 由 `signIn('credentials', ...)` 发送凭据及 Auth.js CSRF | 沿用 Auth.js 登录/重定向协议，不手工保存服务 Token |
| POST `/api/auth/signout` | 由 Auth.js signOut 发送 | 退出后使用当前页面的刷新/跳转逻辑 |
| POST `/api/auth/register/send-code` | `{email}` | `{message}`；邮箱重复 409、发送限流 429；响应成功不等于真实邮箱投递已核验 |
| POST `/api/auth/register` | `{name,studentId,college,className,grade,email,password,verificationCode}` | 201 `{user:{id,name,email}}`；学号恰好 9 位 ASCII 字母或数字，验证码 6 位数字，密码至少 8 位且含字母/数字 |
| POST `/api/auth/register/teacher` | `{email,password}` | 201 `{user:{id,name,email}}`。教师注册授予只读的 `teacher_user`，学生正式报名时按指导老师邮箱自动关联有效教师账号 |
| POST `/api/auth/forgot-password` | `{email}` | `{message}`；统一成功文案不暴露账号存在性 |
| POST `/api/auth/reset-password` | `{email,password,confirmPassword,verificationCode? ,token?}` | `{message}`；要求有效 token 或 6 位验证码，密码两次一致 |
| GET `/api/me/session` | 当前会话 Cookie | `{user: ClientSessionUser}` 含本人 `studentNo: string \| null`，401 表示未登录 |

`ClientSessionUser` 包含 `id/name/email/studentNo/image/role/roles/scopedCompetitionIds/scopedClubSlugs/capabilities`。导航使用 API capability，敏感动作仍须 API 复核；不要仅用一个 role 推断所有权限。登录 callback 只保留经过 Web proxy 覆写/校验的内部路径，不能信任浏览器自带 `x-web-current-path`。

## 报名与审核

字段与校验事实源：[applications 合同](../src/lib/contracts/applications.ts)、[报名表单](../src/components/competitions/application-form.tsx)、[审核弹窗](../src/components/admin/application-review-dialog.tsx)。

| 方法/路径 | 输入 | 输出/用途 |
| --- | --- | --- |
| SSR GET `/api/competitions/[id]` | 比赛 ID，限 trusted | `competition.teamRegistration` 决定团队报名入口。`manual` 允许原表单，队长也可从符合条件的队伍详情带 `teamId` 报名。`required` 必须使用已确认队伍，`closed` 关闭新增报名 |
| POST `/api/applications` | `ApplicationSubmission` | 201 `{application}` |
| PUT `/api/applications/[id]` | `ApplicationFields`，身份/既有模式不由客户端改写 | `{application}` |
| POST `/api/applications/[id]/withdraw` | `{comment?}`，最长 300 字符 | `{application}` |
| GET `/api/me/applications` | 当前身份 | `{applications: ApplicationRecord[]}` |
| GET `/api/me/applications/[id]` | 本人或可见团队记录 | `{application,logs,editData}`；`editData` 可为 null |
| DELETE `/api/me/applications/[id]` | 无业务请求体 | `{application}`；取消记录后刷新 |
| GET `/api/admin/applications` | `competitionId?/status?/q?/keyword?/mode?/page?/pageSize?`，默认20、最多50 | `{applications,total,page,pageSize,competitionOptions}`；SQL筛选后分页，选择仅当前页 |
| GET `/api/admin/applications/[id]` | ID，独立的报名 PII 读取权限 | `{application}` |
| POST `/api/admin/applications/[id]/review` | `{action,comment}` | `{application}`；action 为 approve/reject/withdraw/cancel，comment 必填 |
| POST `/api/admin/applications` | `{ids,action,comment,competitionId?}` | `{updated: number}` 表示实际更新数。提交结果不明时可返回 `COMMIT_UNCERTAIN` 和 `confirmedUpdated` |
| GET `/api/admin/applications/export` | 必须为单个 `competitionId`；`format=csv/xlsx`，可选 q/keyword/mode/status | 文件字节与下载头；独立 PII 导出授权，禁止用 JSON 客户端解析 |

审核列表仅允许操作当前页的有效记录。批量审核遇到 409、提交结果不明、网络中断或无效成功响应时，清空选择并重读一次列表，不自动重发审核。收到明确的业务拒绝时保留错误提示。

`ApplicationSubmission` = `competitionId` + `mode=individual/team` + `ApplicationFields`。基本字段为 `applicantName/studentId/college/major/grade/phone/email`，可带 `selectedSubTrack/statement/teamName/teamMembers/advisors`。队员使用 `name/studentId/college/major/grade/phone/email`，指导老师使用 `name/college/major/phone/email`。手填队员最多 30 人，指导老师最多 5 人，还须符合比赛配置。团队报名须有团队名，人数按队长加队员计算。赛事最低人数为 1 时可以不填额外队员。补交沿用同一人数规则。个人报名不能夹带团队信息。

详情中的 `accessRole=owner/team_member`、`readOnly` 与 `editData` 决定界面可编辑范围；列表可见不代表拥有完整个人信息或导出权限。报名状态为 draft/submitted/approved/rejected/withdrawn/cancelled，不能把枚举当作任意两状态均可互转。

## 问答命令

统一 POST `/api/questions/commands`，请求是 [QuestionCommand](../src/lib/contracts/questions.ts)，成功 `{result}`。入口组件：[提问](../src/components/questions/question-list.tsx)、[详情](../src/components/questions/question-detail.tsx)、[评论](../src/components/questions/comment-tree.tsx)。

| operation | 除 operation 外的字段 |
| --- | --- |
| ask | `competitionId,title,body`；标题 4–255 字符、正文至少 10 |
| answer | `competitionId,questionId,body` |
| comment | `competitionId,questionId,body,answerId?,parentId?`；两个可选 ID 可为 null |
| accept | `competitionId,questionId,answerId` |
| moderate | `competitionId,questionId,action`；close/reopen/hide/pin/unpin |
| deleteQuestion | `competitionId,questionId` |
| deleteAnswer | `competitionId,questionId,answerId` |
| deleteComment | `competitionId,commentId` |

调用 `submitQuestionCommand(command)` 后刷新；不要调用浏览器未开放的旧 POST `/api/questions`。`canModerate/canAccept` 来自详情响应，API 仍复核对象与比赛范围；Markdown 使用现有 react-markdown/remark-gfm 配置，不开启原始 HTML。

## 个人资料、成果与通知已读

消费者：[profile 组件](../src/components/profile)、[通知组件](../src/components/notifications)、[个人 DTO](../src/lib/contracts/profiles.ts)。

个人奖状分类与上传者更正由 [API #170](https://github.com/gduf-community/competition-Q-A-website/issues/170) 追踪，配套 API #159 / Web #158；先显式数据库增量与API、再Web，生产未发布。范围为亚洲级/世界级/国家级/省级/校级/其他；奖级保留非空原文，金银铜不换算，支持自定义名称；年份1900–2100整数，历史未知为NULL。奖级/展示文案的120个UTF-16单元上限分别集中在 `src/lib/contracts/profiles.ts` 的常量，POST/PATCH一致，清洗后超长400；上传与管理弹窗共用 [LimitedInput](../src/components/ui/limited-input.tsx) 和 [awardLevelTextRule](../src/lib/award-level-text.ts)。DTO同步包含 `awardScope/awardLevel/awardLevelText/awardYear`。

| 方法/路径 | 输入 | 返回/限制 |
| --- | --- | --- |
| GET / PUT `/api/me/profile` | PUT 可更新基础信息、展示开关和公开资料 | `{data: MeProfileData,titles: TitleInfo[]}`；不在此更新邮箱/权限 |
| POST `/api/me/avatar` | multipart `file`，PNG/JPEG/WebP，最大 2 MiB | `{url}`；归属为当前账号 |
| GET `/api/me/competition-options` | `keyword` 最长 120 字符 | `{competitions:[{id,title}]}`，最多 20 项；登录/限流保护 |
| GET / POST `/api/me/award-certificates` | POST multipart必填 `file,competitionId,awardScope,awardLevel,awardYear`，选填 `awardLevelText`；图片最大5 MiB | GET `{awards}`；POST `{id,url}`，走奖状专用入口 |
| PATCH / DELETE `/api/me/award-certificates/[id]` | PATCH `{awardScope,awardLevel,awardYear,awardLevelText?}`；仅上传者 | PATCH `{success:true,changed:boolean}`：真实修改后重新审核；无变化保持原状态；DELETE `{success:true}`，成功后刷新 |
| GET `/api/me/experience-posts` | 当前身份 | `{data: ExperiencePostSummaryRow[]}`，含excerpt不含content；编辑取单条完整数据 |
| POST `/api/me/experience-posts` | 当前自助创建入口停用 | 403；管理员邀请草稿；`/me/experiences/new` 实际重定向到列表 |
| GET / PUT / DELETE `/api/me/experience-posts/[id]` | PUT `{title?,content?,awardLevel?}` | GET/PUT `{data}`；DELETE `{success:true}` |
| POST `/api/me/experience-posts/[id]/submit`、`/withdraw`、`/offline` | 对应文章动作 | 沿现有服务端状态校验，成功后刷新 |
| GET / POST / PUT / DELETE `/api/me/hall-of-fame` | 首次 `invited`/`candidate` PUT 传展示快照（`displayName/displayGrade/displayCollege/displayMajor`）、`tag/bio`、`photoKey/photoThumbKey`、`publicConsent: true` 与必填的页面版本 `expectedRevision`（含 0，缺失或 null 返回 400）。仅在候选人 GET 提供 `currentPhotoRequestId` 和本轮照片预览时，可用 `keepPhotoRequestId` 替代两个照片字段，沿用待审或已通过的申请。每次编辑重新勾选公开同意。409 时清除本次草稿并刷新，不自动重试。`active` 仅允许 `{tag, bio, expectedRevision?}` | GET `{entry}` 可为 null；POST 403；PUT 推进至 `candidate`（待审未公开）。DELETE 仅用于未公开邀请，必须发送 JSON `{expectedRevision}`（含 0），成功返回 `{success:true}`。409 后刷新并由本人重新确认。本人撤回后不可通过管理员重邀流程恢复，已公开成员需联系管理员隐藏档案 |
| GET / POST `/api/me/hall-of-fame/photo-requests` | POST `{photoKey,photoThumbKey?,expectedRevision}` | GET `{requests,currentRevision?,permissions?}`（仅会话本人，不含审核人/私有 key）；POST 201 创建待审申请，待审存在或版本冲突 409 |
| DELETE `/api/me/hall-of-fame/photo-requests/[id]` | 本人 `pending` 申请 ID（UUID） | 204/200 空或确认体；若与审批竞争返回 409 时重拉服务端终态并刷新页面 |
| GET / POST `/api/me/notices/read` | POST `{noticeIds:UUID[],expectedUserId?:UUID}`，1–100个通知；条件身份错配409无写 | GET `{noticeIds,userId}`，仅合并同身份快照；POST `{success:true}`；匿名不请求本人已读、不写 |

个人资料 PUT 可选字段：`name/studentNo/college/major/grade/phone/nickname/gender/birthday/schoolName/department/enrollmentYear/educationLevel/inSchoolStatus/publicBio/skillTags/publicShowAvatar/publicShowCollegeMajor/publicShowTitles`。`gender=male/female/other/null`，`inSchoolStatus=yes/no/graduated/null`；入学年份 1990–2100 或 null，简介最长 500，技能最多 10 个、每个最长 30。字段是否允许 null 按 DTO/现有编辑器逐项处理，不把空值泛化到所有字段。

## 社团工作台、封面与版本

当前入口为 `/admin/clubs/[slug]/contents`；`slug` 来自固定 [社团配置](../src/lib/data/clubs.ts)，页面目录中的 `[id]` 实际也是 slug。消费者：[编辑器](../src/components/clubs-admin/club-content-editor.tsx)、[列表动作](../src/components/clubs-admin/club-content-manage-list.tsx)、[封面上传](../src/components/clubs-admin/club-cover-upload-field.tsx)。

| 方法/路径 | 输入 | 返回 |
| --- | --- | --- |
| GET `/api/admin/clubs` | 当前有效授权 | `{data:[{slug,name,shortName,...,canManageContent}]}`；Web 工作台过滤可管理内容的社团 |
| GET / POST `/api/admin/clubs/[slug]/contents` | GET 可用 `type/status`；POST 为新建合同 | GET `{data: ManagedClubContentSummary[]}` 无正文；详情单条读取；POST 201创建草稿 |
| GET / PATCH `/api/admin/clubs/[slug]/contents/[id]` | PATCH 为变更字段与必填 `expectedRevision` | GET `{data,canEdit}`；PATCH `{data}`，返回新 revision |
| DELETE 同上；POST 后缀 `/publish`、`/offline`、`/archive` | `{expectedRevision: 正整数}` | `{data}`；按 API allowedActions 显示动作 |
| GET `/api/admin/clubs/contents` | `status/clubSlug` 可选，默认 published | `{data}`；治理入口只消费已发布列表，权限与内容管理不同 |
| POST `/api/admin/clubs/contents/[id]/offline`、`/archive` | `{expectedRevision}` | `{data}`；治理权限单独判定 |
| GET / PUT `/api/admin/clubs/[slug]/contacts` | PUT 顶层数组 `[{contactType,label?,value,displayOrder?}]`，最多 50 项 | `{data}`；设置仅全局管理员可用 |
| GET `/api/admin/clubs/[slug]/admins` | 有管理授权的身份 | `{data: ClubAdminRow[]}`；旧绑定 POST、解绑 DELETE 已退役 |

新建公共字段：`contentType,title,coverImage,content?,coverImages?,commandId?`。类型为 recruitment/activity/announcement/event_summary；标题 1–300 字符、正文最长 80,000、图集最多 20。Web 为新建生成 UUID `commandId` 并在失败重试中复用。招新可带 `recruitmentStartAt/recruitmentEndAt/registrationUrl`，活动可带 `eventStartAt/eventEndAt/eventLocation`；公告/回顾不能混入别的类型字段，创建成功后不可改变 contentType。

`coverImage` 必须是实际上传并经 API 对象归属/可读/解码校验的资源。PATCH 省略时保留既有有效封面，null/空串不能清空；上传进行中禁止按钮和键盘提交。可选时间用 ISO 字符串或 null，开始不得晚于结束；报名外链为 https。图集/正文中的图片也由 API 对合并后的内容校验。

保存/发布顺序：POST 创建得到 ID/revision → 必要时 PATCH 得到新 revision → POST publish 携带该 revision。已发布内容 PATCH 保持公开；已下线内容保存仍私有，重新公开须显式 publish。发布失败保留已存草稿，原样重试可只重试 publish，避免重复创建。409 `VERSION_CONFLICT` 保留用户输入并要求重新读取核对；422 可带 `field=coverImage`。

同 commandId、同请求仅在原记录仍为 revision=1 的 draft 时返回原记录；后续编辑/发布后重放返回 409，Web 用 commandId（即内容 ID）读取最新版并核对，不自动换 ID 重建。创建/保存/状态命令返回本次事务快照，不能在 COMMIT 后补读他人版本。Web 409 读取 GET 的 `{data,canEdit}`，只在可编辑、版本有效且用户明确核对后更新本地 revision；重基保留未保存修改、吸收未编辑字段，之后 PATCH 只发送差异。读取失败保留全部输入，可再读；核对后又有并发仍须 409。字段、路径和 DTO 不变，创建重放条件收紧需要配对集成。

旧 `/api/me/clubs/...` 仍有兼容读取/写路由，但 Web 新流程使用 admin 工作台。submit/withdraw 与旧治理 review 在鉴权后返回 410 `WORKFLOW_RETIRED`；旧社团管理员 POST/DELETE 绑定返回 410 `ASSIGNMENT_ENTRY_RETIRED`。`/api/me/clubs/[slug]/contents/[id]/publish` 虽在 API 存在，浏览器策略不开放；使用 admin publish。不要把 BFF 允许转发退役方法解读为功能仍可用。

## 官方获奖

[官方获奖名单](./官方获奖名单.md)列出导入、逐行核对、确认、正式名单、更正撤销、汇总、人物、本人和文件下载的逐方法白名单。进度由服务端按当页赛事 UUID 调用 `GET /api/admin/official-awards/competitions?ids=…`，展开草稿时附加 `draftsFor` 和 `page`。浏览器仅在 trusted 模式使用名单接口，公开模式不转发。预览和保存均提交同一比赛 ID，创建批次和确认需分别携带 `Idempotency-Key`。汇总及本人导出发送筛选和 `expectedVersion`，不发送分页或身份选择参数。

## 管理台其他合同

消费者：[admin 组件](../src/components/admin)、[后台页面](<../src/app/(dashboard)/admin>)；类型见 [types](../src/lib/types.ts)、[profiles](../src/lib/contracts/profiles.ts)、[analytics-types](../src/lib/admin/analytics-types.ts)。所有读取/操作均受 API 当前身份与范围控制。用户列表返回 `canReplaceRoles=false` 时禁用整组权限替换，仍允许按授权修改资料和状态。

| 方法/路径 | 输入 | 响应/使用说明 |
| --- | --- | --- |
| GET / POST `/api/admin/competitions` | GET `q/keyword/mode/page/pageSize`，普通选择器传 `projection=options`，官方名单单独传 `projection=official-awards`。POST 为比赛编辑器请求 | GET 摘要 `{competitions,total,page,pageSize}`，options 仅返回授权比赛的 id/title。POST `{competition}` |
| GET / PATCH / DELETE `/api/admin/competitions/[id]` | PATCH 编辑请求、DELETE 无业务体 | GET/PATCH `{competition}`；删除成功后重载列表 |
| GET `/api/admin/users` | `q/keyword/mode/page/pageSize`，默认20、最多50 | `users[]` 含 `studentNo: string \| null`，保留脱敏邮箱。完整邮箱搜索依赖 `permissions.canSearchExactEmail`，分页、比赛和角色信息随响应返回 |
| GET / POST `/api/admin/notices` | GET可用 `id=UUID` 取单条正文；POST `{competitionId: string|null,title,content,status}` | 列表 `{notices,competitions,canManageGlobal}` 的摘要含 `excerpt` 与对应更新时间的 `lastOperator`，仅 `kind=system` 显示系统，缺失显示未知。单条GET `{notice}`，POST 201 `{notice}` |
| GET `/api/admin/users/[id]` | 仅可编辑用户的管理员按人读取 | `{profile}` 包含姓名、昵称、性别、生日、学号、学院、专业、年级、班级和手机号。列表仍脱敏 |
| PATCH / DELETE `/api/admin/users/[id]` | PATCH `{profile?,status?,roleAssignments?}` 或独立 `{clubAssignment}` | PATCH `{user}`。仅传变更字段，资料编辑不重发赋权，邮箱保持只读。教师角色由注册入口授予 |
| PATCH / DELETE `/api/admin/notices/[id]` | PATCH 上述可选字段 | PATCH `{notice}`；DELETE `{success:true}` |
| GET `/api/admin/award-certificates` | `status=pending/approved/rejected` 可选 | `{data,permissions}` |
| POST `/api/admin/award-certificates/[id]/review` | `{action:approve/reject,comment?}` | `{success:true}`；只有待审核记录可审核 |
| PATCH / DELETE `/api/admin/award-certificates/[id]` | PATCH `{showOnHomepage?,displayOrder?}` | `{success:true}`，展示/排序与审核分别处理 |
| GET `/api/admin/experience-posts` | `status=draft/pending_review/published/offline` 可选；`id=UUID`取单条正文 | 列表 `{data,permissions}` 中data为含excerpt的摘要；单条 `{data}` |
| POST `/api/admin/experience-posts/invite` | `{userId,competitionId,awardLevel?,title?}`，前两个为 UUID | 201 `{data}`，为用户创建受邀草稿 |
| POST `/api/admin/experience-posts/[id]/review` | `{action:approve/reject/offline,comment?}` | `{success:true}` |
| GET / POST `/api/admin/hall-of-fame` | POST `{userId,level,memberStatus,achievementYear,eventYear,inductionReason,tag?}` | GET `{data,permissions}`；POST 201 `{data}`，默认 invited（API 过渡期兼容旧 email） |
| GET `/api/admin/hall-of-fame/candidates` | `?q=` 非空姓名关键词 | `{users:[{id,name,grade,college,major,alreadyInvited,maskedHint?}]}`；空白不请求 |
| GET / PUT / DELETE `/api/admin/hall-of-fame/[id]` | PUT 携带 `expectedRevision`、展示快照、memberStatus、status、tag、bio、adminBio、displayOrder（不可直接改 level），DELETE 必须发送 JSON `{expectedRevision}`，版本 0 也要传 | GET/PUT `{data}`。内部备注 `adminBio` 仅供管理端读取，值非 `null` 时公开简介和搜索不展示两段文字。409 冲突保留本地输入。DELETE 仅受控撤回未公开邀请，正式成员使用隐藏归档 |
| PUT `/api/admin/hall-of-fame/[id]` 邀请操作 | `{action:"correctLevel",expectedRevision,toLevel}` 或 `{action:"reinvite",expectedRevision,invitation}`，invitation 为新式邀请表单 | `{success:true}`。分别检查管理列表的 canCorrectLevel 和 canReinvite，服务端复核状态、原账号与版本 |
| POST `/api/admin/hall-of-fame/[id]/milestones` | `{eventType,fromLevel,toLevel,achievementYear,eventYear,reason,expectedRevision}`，首次定级另传 `memberStatus`（现役或荣誉） | 天骄、地英、人杰可双向调整，不允许同级调整。事务写入履历与等级并推进 revision；409 不静默覆盖 |
| GET `/api/admin/hall-of-fame/photo-requests` | `status?,page?,pageSize?` | `{data,total?,page?,pageSize?,permissions:{canManage,canViewPreview}}` |
| GET `/api/admin/hall-of-fame/photo-requests/[id]/preview` | 申请 ID | 授权私有待审新照二进制流，BFF 强制 `private, no-store` |
| POST `/api/admin/hall-of-fame/photo-requests/[id]/review` | `{action:"approve"|"reject",expectedRevision,reason?}` | 驳回必填 reason；409 保留意见并刷新终态，不重放批准 |
| GET `/api/admin/dashboard` | 当前管理身份 | `{stats,reviewTrend,statusDistribution}` |
| GET `/api/admin/analytics` | 当前授权作用域 | `AdminAnalyticsPayload`；generatedAt/scope/assumptions/methodology/overview/competitions/funnel/users/notifications/risk |
| GET `/api/admin/search` | `target,q/keyword,mode,page,pageSize` 与目标允许的筛选字段 | `{target,keywordType,data,pagination:{page,pageSize,total}}`；权限/敏感精确检索按目标决定，页长最多 200 |

比赛编辑器的字段与默认值由 [competition-form-model](../src/components/admin/competition-form-model.ts) 统一产生：包括标题、分类、年份、认定、摘要、单位、报名方式/团队上限、是否要求指导老师、状态、CTA/外链、报名/活动时间、地点、描述及各数组。`buildCompetitionRequest` 执行 trim、日期转换和空数组整理；不要复制另一套请求转换或从 summary 拼详情。

用户 `status=active/pending_verification/disabled`。`roleAssignments` 为 `{role,competitionId?}` 数组，比赛管理员须带比赛作用域。社团授权为单独的 `{clubAssignment:{clubSlug,action:grant/revoke,expectedAssignmentId: UUID|null,expiresAt?: ISO|null}}`；不能和 status/roleAssignments 混在一次更新中。当前有效 assignment ID 从用户响应读取，不能凭 slug 构造。

经验邀请的同名用户候选也显式按20条分页，消费服务器total并提供上一/下一页，不能把第一页当完整结果。修改关键词、关闭弹窗或选中用户均重置页码，换页/换词/卸载取消过期请求；错误与无匹配分开，并提供重试。赛事下拉继续使用完整授权options投影。

报名批审先完整预检，再按最多25项事务、逐项savepoint执行。HTTP503 `COMMIT_UNCERTAIN` 仅报告 `confirmedUpdated`，其余提交状态需要重新读取核对；Web自动刷新、清空选择并拒绝自动重放。报名列表换页/筛选清空选择，加载或错误时禁用选择和批审，批审自身同步锁防双击；读取失败展示error/retry，不把旧页显示成当前页。

竞赛分析使用独立的 competition-participation-v1 接口。GET /api/admin/analytics/competitions 返回 competitions、total、page、pageSize，GET /api/admin/analytics/competitions/:id/overview 返回相同的 competition 和独立人员读取/导出能力。列表提供 q、category、year、competitionStatus、sort、page、pageSize（默认 20，最多 100）。共享 countingBasis、registrationStatus、from、to；状态、窗口与分母均按服务端快照解释。页面只显示最新身份和请求的结果，403 清空，409 需重读，429/503 提示重试。旧 GET /api/admin/analytics 只由通知分析消费。

通用后台搜索 target 仅为 users/questions/notices/events。对应可筛选字段分别是 status；status/competition_id；status/priority/competition_id；event_type/user_id。敏感字段搜索/明文可见性仍由 API 当前权限控制，数据字段和允许筛选字段不是同一集合，不增加公共 URL 分享。

通知的创建标题 2–255 字符、正文非空，status 为 draft/published/withdrawn；priority/deliveryScope/allowPopup 是读取 DTO 字段，当前 CRUD 请求 Schema 未开放这些编辑字段。名人堂后台管理工作台（`Web #203/#205/#209`）支持姓名候选搜索、`expectedRevision` 并发版本控制、配置驱动进阶记录与私有待审照片对比审核；正式成员通过状态置 `hidden` 归档以保留履历，督导维持只读视图。

当前奖状管理、经验审核、名人堂和社团治理的部分列表在对应关系未初始化时可能返回 200 `{data:[]}`；这类兼容返回不能证明数据库已初始化或实际不存在记录，完整联调仍须 API 环境/迁移证据。其他非 2xx 故障继续按错误处理，不能在 Web 主动吞错回退空数据。

## 安全事件、动作与 SSE

类型事实源：[security/types](../src/lib/security/types.ts)，客户端：[security 组件](../src/components/security)。此处描述已有能力；GeoIP #123 的每日补全 worker 仍是计划，当前没有可调用的新接口。

| 方法/路径 | 输入 | 返回 |
| --- | --- | --- |
| GET `/api/admin/security/events`、`/alerts`、`/actions` | `page/page_size` 与该资源支持的 snake_case 筛选 | `SecurityListPayload<T>={items,total,page,pageSize}`；页长最多 200 |
| GET `/api/admin/security/events/[id]`、`/alerts/[id]` | ID | 分别 `{event}`、`{alert}` |
| GET `/api/admin/security/actions/[id]` | ID | `{action,receipts}` |
| POST `/api/admin/security/alerts/[id]/ack`、`/resolve`、`/ignore` | 无业务请求体 | `{alert}`；更新后刷新列表 |
| POST `/api/admin/security/actions` | `{sourceAlertId?,actionType,targetType,targetValue,ttlSeconds?,reason}` | 201 `{action}`；来源可为 null，TTL 0–86400 秒，reason 1–2000 |
| POST `/api/admin/security/actions/[id]/execute`、`/rollback` | `{detail?}`，最长 2000 字符 | `{action,receipt}`；当前真实执行/回滚仅 allow_ip + ip，其他动作 501 |
| GET / PATCH `/api/admin/security/access-policy` | PATCH `{enabled?,config?}` | `{policy}`；config 可含 allowProvinces/allowWhitelist/blockUnknownRegion/adminBypass/allowLocalhost |
| GET / POST `/api/admin/security/ip-whitelist` | POST `{ipCidr,remark?,enabled?,expiresAt?}` | GET `{items}`；POST 201 `{item}` |
| DELETE `/api/admin/security/ip-whitelist/[id]` | ID | 删除反馈后重载，不与安全动作回执混淆 |
| GET `/api/admin/security/situation/overview` | 无分页 | `SituationOverviewView` |
| GET `/api/admin/security/situation/map` | 无分页 | `SituationMapView` |
| GET `/api/admin/security/situation/events` | `page_size` 等当前筛选 | `SecurityListPayload<SituationAccessLogView>` |
| GET `/api/admin/security/situation/live` | `EventSource` 同源连接 | `text/event-stream`，业务事件名 `access`，data 为 JSON 访问事件 |
| POST `/api/security/events/client` | `{eventType,metadata?}` | 客户端安全辅助上报；事件仅允许 devtools_detected / sensitive_action_debug_context 的完整 security.client.* 名称 |

事件表支持 event_type/severity/source/ip/user_id/path/status/from/to；告警表支持 alert_type/severity/status/target_type/target_value/rule_id/from/to；动作表支持 action_type/target_type/target_value/status。态势事件另有 from/to/ip/risk_level/is_blocked/path。日期与 ID 的合法性由 API 验证，事件/态势事件不接受 q/keyword/mode；不能把 page_size 改成公共 pageSize，或把本地已载入样本搜索当成全库检索。

[use-situation-data](../src/components/security/use-situation-data.ts) 当前在 `access` 到达时将事件前插并保留最多 200 条；每 15 秒刷新 overview，卸载时取消请求、定时器并关闭连接。onerror 会关闭 EventSource，当前没有重新建立连接的业务循环；overview 轮询也不能补齐全部漏失事件。不要承诺断网后无缝补发或全量历史消费。

## 图片、上传、下载与跳转

| 方法/路径 | 输入 | 响应与限制 |
| --- | --- | --- |
| GET/HEAD `/api/portal/assets` | `key`、64 位小写 hex `version`，可选 `check=1` | 默认文件字节；check 返回 `{version}`；当前资格/版本失效 404，格式不符 415；按源站 Cache-Control 重新验证 |
| GET/HEAD `/api/uploads` | 单个 `key` | 历史/私有素材按 API 规则读取；public BFF 仅接受规范公开候选路径及唯一 key 参数 |
| POST `/api/uploads` | multipart `scope,files`，按范围带 `competitionId` 或 `clubSlug`；旧 clubId 仅兼容且不得与 slug 冲突 | 201 `{files:[{publicUrl,...}]}` 或 `{files:[{photoKey,photoThumbKey?,previewUrl?}]}`；scope 为 notice/competition/avatar/club/`hall_portrait`，其中 `hall_portrait`（PNG/JPEG/WebP，前端 5 MiB 预校验）仅暂存本人私有草稿。提交资料或明确提交换照申请后才送审，单独上传不改变待审照片、公开图或 `users.image` |
| GET/HEAD `/api/competitions/[id]/official-link` | 比赛 ID | 公开官网跳转，按响应 Location 导航，不解析 JSON |
| GET/HEAD `/api/notices/[id]/open` | 通知 ID | 通知目标跳转，按 Location 导航 |

社团封面 UI 接受 PNG/JPEG/WebP、最大 5 MiB；头像和奖状分别走上节专用入口，不能将其 field 名 file 与通用上传的 files 混用。API 返回的素材 URL 是可见性/版本合同的一部分，不自行拼对象桶地址或重算 version。上传图片经 [LazyFillImage](../src/components/shared/lazy-fill-image.tsx) 直接同源读取，绕过 Next 图片优化缓存；静态外部图才按 next.config 的远程域配置优化。

## 个人成果和荣誉检索（#23、#50）

`GET /api/me/award-certificates` 只读当前账号的上传记录及已核验且审核通过的团队成果。`awards[]` 新增 `competitionYear` 和 `competitionHref`，链接只指向可用的站内比赛。缺失或不可用时两者均为 `null`，保留原证书和赛名。成员只读，审核备注仅对上传者返回。

`GET /api/awards?search=1` 与 `GET /api/hall-of-fame?search=1` 采用[搜索协议](./搜索协议.md)。响应含 `items[{item, score, matchedFields}]`、`total` 和 `query`。证书另返回 `filters`，可按 `year`、`competitionId` 和多值 `levels` 或 `excludeLevels` 过滤，包含和排除不能混用。搜索结果不返回证书图片。非法参数返回 400，读取失败单独提示。未传 `search` 的名单和长廊合同不变。

## 荣誉详情与可选尺寸（#182/#64）

公开首页、C/个人当前页和D可选返回imageSources，每条为maxDimension（320/960/1920处理上限，非实际宽度）与已校验imageUrl。旧imageUrl兼容，A/B仍无图片字段。兼容地址被当前资格过滤为空时，卡片和详情仍使用 DTO 中剩余的合格候选，不从对象 key 推导地址。`/api/awards/[id]`非法UUID/无公开记录404，真实数据库异常为Guard500；Web数据错误与图片占位分别处理。

## 赛事分析

### 赛事趋势

GET /api/admin/analytics/competitions/:id/trend 只读取首次提交历史。daily 按上海日界返回新增、累计、可恢复的当前有效人数与下钻区间。lifecycle 只列已观察 τ、窗口累计 count 及可选最终比例 fraction。公开时间缺失时无法计算时滞。availableWindows 列明可选窗口，选定版本时同时传 episodeId 和 windowVersion。下钻沿用 snapshotToken 和 API 提供的 firstFrom（含）、firstTo（不含）。

### 群体分布

GET /api/admin/analytics/competitions/:id/distribution 返回 byGrade、byMajor 和 joint。构成读取 count 和 share，平台率读取 rateNumerator、populationCount 和 platformParticipationRate。当前平台总体使用 current-profile，分母为零显示不适用。只在独立读取能力有效时传递 drilldownFilter 和 snapshotToken，平台率下钻附 populationGroup=true。

### 参赛人员

以 /api/admin/analytics/competitions/:id/participants 为前缀。GET 供不含姓名的列表；页面用 POST /query 传相同平铺筛选、精确姓名和 cursor，默认每页 20 人。POST /detail 带 participantId、snapshotToken 与原筛选，POST /export 携带筛选和快照，仅下载 API 审计通过的 XLSX。姓名、参与者标识和游标不进入页面 URL。403 清除人员，409 从概况重新下钻，413 缩小范围，429、503 不自动重试。

### 多赛事比较

GET /api/admin/analytics/compare 用逗号分隔的 ids 和 countingBasis 获取 2–10 场完整授权赛事。每场含独立窗口与资格说明、相同口径的规模、已观察生命周期和三类群体分布。未提供的最终占比不补零。

### 跨赛关联

GET /api/admin/analytics/relations 接收 ids、countingBasis，最多 20 场。nodes/pairs 含对角与空并集语义，Web 利用同一份值展示对称矩阵、表格和不超过 190 条边的网络。仅在二者都获授权时点击读取 POST /api/admin/analytics/relations/participants，传矩阵完整选择 ids 数组，以及 leftId、rightId、snapshotToken、countingBasis、page、pageSize。

## 最小调用示例

服务端读取公开比赛使用 server-only helper：

```ts
import { readAPI } from '@/lib/web-api';
import type { PublicCompetitionSummary } from '@/lib/contracts/public-portal';

const result = await readAPI<{ competitions: PublicCompetitionSummary[]; total: number }>(
  '/api/competitions?search=1&q=数学&mode=fuzzy&page=1&pageSize=20',
);
```

已登录客户端提问使用现有命令 helper（competitionId 必须替换为当前真实可见的合成测试赛事 ID）：

```ts
import { submitQuestionCommand } from '@/lib/http-client';

await submitQuestionCommand({
  operation: 'ask',
  competitionId: '11111111-1111-4111-8111-111111111111',
  title: '团队报名资料要求',
  body: '请问本场比赛的团队成员需要提供哪些资料？',
});
```

社团上传使用 `FormData.set('scope','club')`、`set('clubSlug',slug)`、`set('files',file)`，传给 `fetchWithCsrf('/api/uploads',{method:'POST',body:formData})`；先检查 response.ok，再消费 files[0].publicUrl。无登录、无 CSRF Cookie、无对应社团授权或无可用 API 都不能靠示例绕过。
