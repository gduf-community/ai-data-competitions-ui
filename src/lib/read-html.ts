import type {
  PublicReadableClubContent,
  PublicReadableCompetition,
  PublicReadableCompetitionSummary,
  PublicReadableExperience,
  PublicReadableExperienceSummary,
  PublicReadableNotice,
} from "@/lib/contracts/public-readable";
import { formatCompetitionWindow } from "@/lib/competition-date";
import { competitionStatusLabelMap } from "@/lib/competition-status";
import { formatAppDate } from "@/lib/date-time";
import { formatNoticeDate } from "@/lib/notice-format";
import { escapeHtml } from "@/lib/read-status-page";

const NOTICE_PRIORITY_LABELS = {
  normal: "普通",
  important: "重要",
  critical: "紧急",
} as const;

const NOTICE_SCOPE_LABELS = {
  global: "全站",
  competition: "比赛",
} as const;

const CLUB_CONTENT_TYPE_LABELS = {
  recruitment: "招新信息",
  activity: "近期活动",
  announcement: "社团公告",
  event_summary: "往期回顾",
} as const;

function formatReadableDate(value: string | null, empty = "未设置"): string {
  if (!value) return empty;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? empty : formatAppDate(date, empty);
}

function pageHref(page: number): string {
  return page <= 1 ? "/read/competitions" : `/read/competitions?page=${page}`;
}

function safeSection(label: string, render: () => string): string {
  try {
    return render();
  } catch {
    return `<p class="read-empty">${escapeHtml(label)}暂不可用。</p>`;
  }
}

export function renderCompetitionRead(
  content: PublicReadableCompetition,
): string {
  const status = competitionStatusLabelMap[content.status] ?? content.status;
  const timeline = safeSection("时间安排", () =>
    content.timeline
      .map(
        (item) =>
          `<li><strong>${escapeHtml(item.date)}</strong> ${escapeHtml(item.label)}${
            item.description ? `<p>${escapeHtml(item.description)}</p>` : ""
          }</li>`,
      )
      .join(""),
  );
  const faqs = safeSection("常见问题", () =>
    content.faqs
      .map(
        (item) =>
          `<div><h3>${escapeHtml(item.question)}</h3><p>${escapeHtml(item.answer)}</p></div>`,
      )
      .join(""),
  );
  const attachments = content.attachments
    .map(
      (item) =>
        `<li><a href="${escapeHtml(item.href)}" data-read-download>${escapeHtml(item.name)}</a></li>`,
    )
    .join("");

  return `<article class="read-article">
<p class="read-kicker">公开比赛 · ${escapeHtml(String(content.competitionYear))} 年 · ${escapeHtml(content.category)}</p>
<h1>${escapeHtml(content.title)}</h1>
<ul class="read-meta">
<li><strong>状态：</strong>${escapeHtml(status)}</li>
<li><strong>报名方式：</strong>${content.registrationMode === "team" ? "团队报名" : "个人报名"}</li>
<li><strong>报名时间：</strong>${escapeHtml(
    formatCompetitionWindow(
      content.registrationStartAt,
      content.registrationEndAt,
    ),
  )}</li>
<li><strong>比赛时间：</strong>${escapeHtml(
    formatCompetitionWindow(content.eventStartAt, content.eventEndAt),
  )}</li>
<li><strong>院系与地点：</strong>${escapeHtml(content.department)} · ${escapeHtml(
    content.location,
  )}</li>
</ul>
${content.summary ? `<p class="read-summary">${escapeHtml(content.summary)}</p>` : ""}
<section class="read-section">
<h2>比赛介绍</h2>
${
  content.descriptionHtml
    ? `<div class="read-rich">${content.descriptionHtml}</div>`
    : '<p class="read-empty">暂无详细内容。</p>'
}
</section>
${timeline ? `<section class="read-section"><h2>时间安排</h2><ol class="read-timeline">${timeline}</ol></section>` : ""}
${faqs ? `<section class="read-section"><h2>常见问题</h2><div class="read-faq">${faqs}</div></section>` : ""}
${
  attachments
    ? `<section class="read-section"><h2>公开附件</h2><ul class="read-attachments">${attachments}</ul><p class="read-copy-status" data-read-download-status role="status" aria-live="polite"></p><p class="read-muted">若下载失败，请重试或返回标准页面。</p></section>`
    : ""
}
<nav class="read-actions" aria-label="页面操作">
<a href="${escapeHtml(content.canonicalHref)}">查看标准页面</a>
<a href="/read/competitions">返回公开比赛列表</a>
<a href="/">返回首页</a>
</nav>
</article>`;
}

function clubContentTypeLabel(
  type: PublicReadableClubContent["contentType"],
): string {
  return escapeHtml(CLUB_CONTENT_TYPE_LABELS[type] ?? String(type));
}

export function renderClubContentRead(
  content: PublicReadableClubContent,
): string {
  const recruitment =
    content.contentType === "recruitment"
      ? `<li><strong>报名时间：</strong>${escapeHtml(
          formatReadableDate(content.recruitmentStartAt, "即日起"),
        )} ~ ${escapeHtml(
          formatReadableDate(content.recruitmentEndAt, "截止另行通知"),
        )}</li>`
      : "";
  const activity =
    content.contentType === "activity"
      ? `<li><strong>活动时间：</strong>${escapeHtml(
          formatReadableDate(content.eventStartAt, "时间待定"),
        )}${
          content.eventEndAt
            ? ` ~ ${escapeHtml(formatReadableDate(content.eventEndAt))}`
            : ""
        }</li>`
      : "";
  const location = content.eventLocation
    ? `<li><strong>活动地点：</strong>${escapeHtml(content.eventLocation)}</li>`
    : "";

  return `<article class="read-article">
<p class="read-kicker">${escapeHtml(content.clubName)} · ${clubContentTypeLabel(
    content.contentType,
  )}</p>
<h1>${escapeHtml(content.title)}</h1>
<ul class="read-meta">
<li><strong>发布时间：</strong>${escapeHtml(formatReadableDate(content.publishedAt))}</li>
${recruitment}${activity}${location}
</ul>
<section class="read-section">
<h2>正文</h2>
${
  content.contentHtml
    ? `<div class="read-rich">${content.contentHtml}</div>`
    : '<p class="read-empty">暂无详细内容。</p>'
}
</section>
<nav class="read-actions" aria-label="页面操作">
<a href="${escapeHtml(content.canonicalHref)}">查看标准页面</a>
<a href="/clubs/${encodeURIComponent(content.clubSlug)}">返回社团页面</a>
<a href="/read/competitions">公开比赛列表</a>
<a href="/">返回首页</a>
</nav>
</article>`;
}

export function renderCompetitionList({
  items,
  page,
  pages,
  total,
}: {
  items: PublicReadableCompetitionSummary[];
  page: number;
  pages: number;
  total: number;
}): string {
  const cards = items
    .map(
      (item) => `<li class="read-card">
<p class="read-kicker">${escapeHtml(String(item.competitionYear))} 年 · ${escapeHtml(
        item.category,
      )} · ${escapeHtml(
        competitionStatusLabelMap[item.status] ?? item.status,
      )}</p>
<h2><a href="${escapeHtml(item.readHref)}">${escapeHtml(item.title)}</a></h2>
${item.summary ? `<p>${escapeHtml(item.summary)}</p>` : ""}
<p class="read-muted">报名时间：${escapeHtml(
        formatCompetitionWindow(
          item.registrationStartAt,
          item.registrationEndAt,
        ),
      )}</p>
<p><a href="${escapeHtml(item.readHref)}">阅读全文</a> · <a href="${escapeHtml(
        item.canonicalHref,
      )}">标准页面</a></p>
</li>`,
    )
    .join("");

  return `<div class="read-intro">
<h1>公开比赛</h1>
<p>这是公开比赛的只读文本版，不包含报名或管理入口；有公开附件的比赛会在详情页提供受控下载。需要完整功能请返回标准页面。</p>
</div>
${
  cards
    ? `<ul class="read-list">${cards}</ul>`
    : '<p class="read-empty">暂无公开比赛。</p>'
}
<nav class="read-pager" aria-label="分页">
${page > 1 ? `<a href="${pageHref(page - 1)}">上一页</a>` : ""}
${page < pages ? `<a href="${pageHref(page + 1)}">下一页</a>` : ""}
<span class="read-muted">共 ${total} 场 · 第 ${page} / ${pages} 页</span>
</nav>
<p><a href="/competitions">返回标准比赛列表</a></p>`;
}

function noticePageHref(page: number): string {
  return page <= 1 ? "/read/notifications" : `/read/notifications?page=${page}`;
}

export function renderNoticeList(
  notices: PublicReadableNotice[],
  pagination?: { page: number; pages: number; total: number },
): string {
  const cards = notices
    .map(
      (notice) => `<article class="read-card" id="notice-${escapeHtml(notice.id)}">
<p class="read-kicker">${escapeHtml(NOTICE_PRIORITY_LABELS[notice.priority] ?? "其他")} · ${escapeHtml(
        NOTICE_SCOPE_LABELS[notice.deliveryScope] ?? "其他",
      )} · ${escapeHtml(formatNoticeDate(notice.publishedAt))}${
        notice.competitionTitle
          ? ` · ${escapeHtml(notice.competitionTitle)}`
          : ""
      }</p>
<h2>${escapeHtml(notice.title)}</h2>
${
  notice.contentHtml
    ? `<div class="read-rich">${notice.contentHtml}</div>`
    : '<p class="read-empty">暂无正文。</p>'
}
<p><a href="/notifications">标准通知中心</a></p>
</article>`,
    )
    .join("");

  return `<div class="read-intro">
<h1>通知公告</h1>
<p>这是公开通知的只读文本版，不显示已读状态、弹窗设置或管理入口。</p>
${
  pagination
    ? `<p class="read-muted">当前第 ${pagination.page} / ${pagination.pages} 页，共 ${pagination.total} 条公开通知。</p>`
    : ""
}
</div>
${cards ? `<div class="read-list">${cards}</div>` : '<p class="read-empty">暂无公开通知。</p>'}
${
  pagination && pagination.pages > 1
    ? `<nav class="read-nav" aria-label="通知分页">
${pagination.page > 1 ? `<a rel="prev" href="${noticePageHref(pagination.page - 1)}">上一页</a>` : ""}
${pagination.page < pagination.pages ? `<a rel="next" href="${noticePageHref(pagination.page + 1)}">下一页</a>` : ""}
<span class="read-muted">共 ${pagination.total} 条 · 第 ${pagination.page} / ${pagination.pages} 页</span>
</nav>`
    : ""
}
<p><a href="/notifications">返回标准通知中心</a> · <a href="/read/competitions">公开比赛列表</a></p>`;
}

export function renderExperienceRead(
  experience: PublicReadableExperience,
): string {
  return `<article class="read-article">
<p class="read-kicker">经验分享${
    experience.awardLevel ? ` · ${escapeHtml(experience.awardLevel)}` : ""
  }${
    experience.competitionTitle
      ? ` · ${escapeHtml(experience.competitionTitle)}`
      : ""
  }</p>
<h1>${escapeHtml(experience.title)}</h1>
<ul class="read-meta">
<li><strong>作者：</strong>${escapeHtml(experience.userName)}</li>
<li><strong>发布时间：</strong>${escapeHtml(
    formatNoticeDate(experience.publishedAt),
  ) || "未设置"}</li>
</ul>
<section class="read-section">
<h2>正文</h2>
${
  experience.contentHtml
    ? `<div class="read-rich">${experience.contentHtml}</div>`
    : '<p class="read-empty">暂无详细内容。</p>'
}
</section>
<nav class="read-actions" aria-label="页面操作">
<a href="${escapeHtml(experience.canonicalHref)}">查看标准页面</a>
<a href="/profile/${encodeURIComponent(experience.userId)}">返回个人主页</a>
<a href="/read/notifications">通知公告</a>
<a href="/read/competitions">公开比赛列表</a>
<a href="/">返回首页</a>
</nav>
</article>`;
}

export function renderExperienceList({
  userId,
  userName,
  posts,
}: {
  userId: string;
  userName: string;
  posts: PublicReadableExperienceSummary[];
}): string {
  const cards = posts
    .map(
      (post) => `<article class="read-card">
<p class="read-kicker">经验分享${
        post.awardLevel ? ` · ${escapeHtml(post.awardLevel)}` : ""
      }${
        post.competitionTitle
          ? ` · ${escapeHtml(post.competitionTitle)}`
          : ""
      }</p>
<h2><a href="${escapeHtml(post.readHref)}">${escapeHtml(post.title)}</a></h2>
${post.excerpt ? `<p>${escapeHtml(post.excerpt)}</p>` : ""}
<p class="read-muted">发布时间：${escapeHtml(
        formatNoticeDate(post.publishedAt),
      ) || "未设置"} · <a href="${escapeHtml(post.canonicalHref)}">标准页面</a></p>
</article>`,
    )
    .join("");

  return `<div class="read-intro">
<p class="read-kicker">公开经验</p>
<h1>${escapeHtml(userName)} 的经验分享</h1>
<p>这是公开经验文章的只读文本版，不显示作者联系方式或管理入口。</p>
</div>
${cards ? `<div class="read-list">${cards}</div>` : '<p class="read-empty">暂无公开经验文章。</p>'}
<p><a href="/profile/${encodeURIComponent(userId)}">返回个人主页</a> · <a href="/read/competitions">公开比赛列表</a></p>`;
}
