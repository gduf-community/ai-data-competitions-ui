// 社团模块：club-errors.ts 默认错误信息 + 常用提示，统一登记以便 toast/tt() 翻译。
export const defaultLocale = "zh-CN" as const;

export const supportedLocales = ["zh-CN", "en-US"] as const;

export type AppLocale = (typeof supportedLocales)[number];

type MessageMap = {
  "zh-CN": string;
  "en-US": string;
};

const exactMessages: Record<string, MessageMap> = {
  "Forbidden.": {
    "zh-CN": "无权访问。",
    "en-US": "Forbidden.",
  },
  "Unauthorized.": {
    "zh-CN": "未登录或登录状态已失效。",
    "en-US": "Unauthorized.",
  },
  "Invalid request origin.": {
    "zh-CN": "请求来源不合法。",
    "en-US": "Invalid request origin.",
  },
};

const chineseToEnglish = {
  "登录成功": "Signed in successfully.",
  "登录失败": "Sign-in failed.",
  "邮箱或密码错误": "Incorrect email or password.",
  "请输入有效的邮箱地址": "Enter a valid email address.",
  "密码至少需要8个字符": "Password must be at least 8 characters.",
  "密码至少需要 8 位": "Password must be at least 8 characters.",
  "密码需包含字母": "Password must include letters.",
  "密码需包含数字": "Password must include numbers.",
  "注册失败": "Sign-up failed.",
  "注册中...": "Creating account...",
  "注册": "Sign up",
  "注册成功，请登录": "Account created. Please sign in.",
  "注册成功，已自动登录": "Account created and signed in automatically.",
  "发送验证码失败": "Failed to send verification code.",
  "验证码已发送": "Verification code sent.",
  "发送中...": "Sending...",
  "发送验证码": "Send code",
  "请输入姓名": "Enter your name.",
  "请输入学院": "Enter your college.",
  "请输入班级": "Enter your class.",
  "请输入年级": "Enter your grade.",
  "请输入有效邮箱": "Enter a valid email address.",
  "请输入有效邮箱地址": "Enter a valid email address.",
  "请输入 6 位邮箱验证码": "Enter the 6-digit email verification code.",
  "请再次输入密码": "Enter the password again.",
  "请同意平台使用条款": "Accept the platform terms to continue.",
  "两次输入的密码不一致": "The two passwords do not match.",
  "学号格式不正确（6-12位字母或数字）": "Student ID format is invalid. Use 6-12 letters or digits.",
  "请输入学号": "Enter your student ID.",
  "请输入 6 位验证码": "Enter the 6-digit verification code.",
  "登录": "Sign in",
  "使用您的账号访问竞赛申报和管理平台": "Use your account to access the competition submission and management platform.",
  "登录中...": "Signing in...",
  "忘记密码？": "Forgot password?",
  "还没有账号？": "Don't have an account?",
  "立即注册": "Sign up now",
  "注册账号": "Create account",
  "注册学生账号以提交和跟踪竞赛申报": "Create a student account to submit and track competition applications.",
  "姓名": "Name",
  "学号": "Student ID",
  "学院": "College",
  "班级": "Class",
  "年级": "Grade",
  "邮箱": "Email",
  "邮箱验证码": "Email verification code",
  "密码": "Password",
  "确认密码": "Confirm password",
  "如：2024级": "Example: Class of 2024",
  "我确认提交的信息真实有效，并同意平台使用条款": "I confirm the submitted information is accurate and agree to the platform terms.",
  "已有账号？": "Already have an account?",
  "立即登录": "Sign in now",
  "教师注册通道": "Teacher sign-up",
  "发送失败，请稍后重试。": "Sending failed. Please try again later.",
  "如果该邮箱已注册，我们已发送重置链接，请注意查收。": "If this email is registered, a reset link has been sent.",
  "重置链接缺失或无效，请重新申请。": "The reset link is missing or invalid. Request a new one.",
  "重置密码失败，请稍后再试。": "Failed to reset password. Please try again later.",
  "密码已重置，请重新登录。": "Password reset. Please sign in again.",
  "请输入内容": "Enter content.",
  "当前浏览器暂不支持该编辑功能": "This browser does not support this editing feature.",
  "请输入链接地址（https://...）": "Enter the link URL (https://...).",
  "仅支持 http、https 或 mailto 链接": "Only http, https, or mailto links are supported.",
  "请输入队员姓名": "Enter the team member's name.",
  "请输入队长姓名": "Enter the team leader's name.",
  "请输入学院名称": "Enter the college name.",
  "请输入专业名称": "Enter the major name.",
  "如：2023 级": "Example: Class of 2023",
  "请选择子赛道（可选）": "Select a sub-track (optional).",
  "暂不选择子赛道": "Do not select a sub-track for now",
  "请输入团队名称": "Enter the team name.",
  "请说明参赛动机、基础能力与项目方向。": "Describe your motivation, baseline skills, and project direction.",
  "请输入有效学号": "Enter a valid student ID.",
  "请输入专业": "Enter the major.",
  "请输入有效手机号": "Enter a valid phone number.",
  "已恢复本地草稿": "Local draft restored.",
  "当前浏览器不支持本地草稿暂存": "This browser does not support local draft saving.",
  "当前浏览器不支持本地草稿暂存，本次不会保存到本机": "This browser does not support local draft saving; this draft will not be saved on this device.",
  "草稿已暂存": "Draft saved locally.",
  "本地草稿已清除": "Local draft cleared.",
  "无法确认本地草稿清除结果": "Could not confirm that the local draft was cleared.",
  "没有可恢复的本地草稿": "No local draft is available to restore.",
  "当前浏览器无法读取本地存储，不能恢复草稿": "Local storage is unavailable, so the draft cannot be restored.",
  "草稿数据异常，已清除": "The draft data is corrupted and has been cleared.",
  "草稿数据异常，无法确认是否清除": "The draft data is corrupted and could not be confirmed as cleared.",
  "团队报名必须填写团队名称": "A team name is required for team registration.",
  "操作失败": "Operation failed.",
  "已新增新的子赛项报名，原报名记录已保留。": "A new sub-track registration has been created, and the original record was kept.",
  "报名信息修改成功，已提交审核。": "Registration updated and resubmitted for review.",
  "报名提交成功": "Registration submitted successfully.",
  "修改报名信息": "Edit registration",
  "收集校内报名信息": "Collect internal registration details",
  "提交中...": "Submitting...",
  "保存修改": "Save changes",
  "提交报名": "Submit registration",
  "暂存草稿": "Save draft",
  "恢复草稿": "Restore draft",
  "清除草稿": "Clear draft",
  "加载报名数据失败": "Failed to load registrations.",
  "请先选择单个比赛，再导出报名数据": "Select a single competition before exporting registrations.",
  "导出将记录到审计日志，是否继续？": "This export will be recorded in the audit log. Continue?",
  "请先选择要处理的报名记录": "Select the registration records to process first.",
  "请输入批量处理备注": "Enter a note for the bulk action.",
  "批量审核通过": "Bulk approved",
  "批量驳回，请补充材料": "Bulk rejected. Please provide additional materials.",
  "批量取消报名": "Bulk registration cancellation",
  "批量处理失败": "Bulk action failed.",
  "按比赛、申请人、学院筛选": "Filter by competition, applicant, or college",
  "状态筛选": "Filter by status",
  "比赛筛选": "Filter by competition",
  "搜索比赛、申请人或学院": "Search by competition, applicant, or college",
  "暂无报名申请": "No registration applications yet.",
  "加载比赛数据失败": "Failed to load competitions.",
  "请填写所有必填字段": "Fill in all required fields.",
  "所属年份需在 2000 到 2100 之间": "Competition year must be between 2000 and 2100.",
  "团队报名比赛的每队最大人数不能小于 2": "For team registration, max team size cannot be smaller than 2.",
  "报名开始时间必须早于报名截止时间": "Registration start time must be earlier than the registration deadline.",
  "比赛开始时间必须早于比赛结束时间": "Competition start time must be earlier than the end time.",
  "保存比赛失败": "Failed to save competition.",
  "比赛已更新": "Competition updated.",
  "比赛已创建": "Competition created.",
  "删除比赛失败": "Failed to delete competition.",
  "比赛已删除": "Competition deleted.",
  "如：学院楼B201": "Example: College Building B201",
  "直接复用通知富文本样板，支持段落、列表、链接和空行。": "Reuse the notice rich-text editor with paragraphs, lists, links, and blank lines.",
  "详细描述比赛要求、评审标准、奖项设置等...": "Describe requirements, judging criteria, awards, and more...",
  "如：国家级 · A类": "Example: National Level · Class A",
  "输入子赛道后按回车添加，如：视觉导航": "Type a sub-track and press Enter to add it, for example: Visual Navigation",
  "https://": "https://",
  "https://mp.weixin.qq.com/...": "https://mp.weixin.qq.com/...",
  "如：官网报名并填写资料": "Example: Register on the official site and fill in profile details",
  "阶段名（如：初赛）": "Stage name (for example: Preliminary Round)",
  "日期（如：2025-03-15）": "Date (for example: 2025-03-15)",
  "说明": "Description",
  "问题": "Question",
  "答案": "Answer",
  "附件名称（如：报名表模板）": "Attachment name (for example: Registration Form Template)",
  "按比赛标题、分类或院系搜索": "Search by competition title, category, or department",
  "比赛数据加载中...": "Loading competitions...",
  "暂无比赛记录": "No competition records yet.",
  "加载通知失败": "Failed to load notices.",
  "草稿已暂存到本地浏览器": "Draft saved to local browser storage.",
  "没有可恢复的草稿": "No draft is available to restore.",
  "草稿已恢复": "Draft restored.",
  "草稿内容损坏，恢复失败": "The draft content is corrupted and could not be restored.",
  "请选择归属比赛或全站通知": "Select a competition scope or a site-wide notice.",
  "通知标题至少 2 个字符": "Notice title must be at least 2 characters.",
  "通知内容至少 2 个字符": "Notice content must be at least 2 characters.",
  "保存通知失败": "Failed to save notice.",
  "通知已更新": "Notice updated.",
  "通知已创建": "Notice created.",
  "删除通知失败": "Failed to delete notice.",
  "通知已删除": "Notice deleted.",
  "请选择比赛或全站通知": "Select a competition or site-wide notice",
  "支持加粗、斜体、列表和链接": "Supports bold, italic, lists, and links",
  "搜索通知标题或归属范围": "Search notice titles or scopes",
  "加载通知中...": "Loading notices...",
  "暂无通知记录": "No notice records yet.",
  "加载用户数据失败": "Failed to load users.",
  "比赛管理员必须至少指定一个比赛作用域": "Competition admins must be assigned at least one competition scope.",
  "更新用户失败": "Failed to update user.",
  "用户信息已更新": "User updated.",
  "删除用户失败": "Failed to delete user.",
  "用户已删除": "User deleted.",
  "请至少选择一个比赛": "Select at least one competition.",
  "按姓名、脱敏邮箱、院系、状态或权限搜索": "Search by name, masked email, department, status, or role",
  "用户数据加载中...": "Loading users...",
  "暂无用户记录": "No user records yet.",
  "读取动作失败": "Failed to load actions.",
  "读取动作详情失败": "Failed to load action details.",
  "请填写处置目标。": "Enter the action target.",
  "请填写处置原因。": "Enter the action reason.",
  "创建动作失败": "Failed to create action.",
  "处置动作已创建。": "Action created.",
  "执行失败": "Execution failed.",
  "处置动作已执行。": "Action executed.",
  "回滚失败": "Rollback failed.",
  "处置动作已回滚。": "Action rolled back.",
  "用于回溯是哪条告警触发了本次处置": "Used to trace which alert triggered this action",
  "例如具体 IP、用户账号或访问路径": "For example: a specific IP, user account, or access path",
  "例如 1800 表示 30 分钟": "For example, 1800 means 30 minutes",
  "说明为什么要执行这次处置，便于后续审计和回滚。": "Explain why this action is needed for future auditing and rollback.",
  // 社团模块：club-errors.ts 默认错误信息 + 常用提示，统一登记以便 toast/tt() 翻译。
  // 社团内容标签页标题
  "招新信息": "Recruitment",
  "近期活动": "Recent Activities",
  "社团公告": "Announcements",
  "往期活动": "Past Events",
  "请先登录。": "Please sign in first.",
  "无权执行该操作。": "You do not have permission to perform this action.",
  "资源不存在。": "The resource does not exist.",
  "内容状态已变更，请刷新后重试。": "The content status has changed. Please refresh and try again.",
  "无权管理该社团内容。": "You do not have permission to manage this club's content.",
  "当前角色无权审核社团内容。": "Your current role cannot review club content.",
  "当前角色无权管理社团管理员。": "Your current role cannot manage club admins.",
  "内容不属于该社团。": "This content does not belong to this club.",
  "当前状态不可编辑。": "This content cannot be edited in its current status.",
  "招新开始时间不能晚于结束时间。": "The recruitment start time cannot be later than the end time.",
  "活动开始时间不能晚于结束时间。": "The event start time cannot be later than the end time.",
  "没有可更新的字段。": "No fields to update.",
  "社团功能尚未就绪，请联系管理员执行数据库迁移。": "The club feature is not ready yet. Please ask an admin to run the database migration.",
  "暂无招新信息": "No recruitment posts yet",
  "请关注社团后续发布。": "Check back for upcoming posts from this club.",
  "暂无近期活动": "No upcoming activities yet",
  "敬请期待。": "Stay tuned.",
  "暂无社团公告": "No announcements yet",
  "社团发布公告后将在此展示。": "Announcements will appear here once the club publishes one.",
  "暂无往期活动回顾": "No past activity recaps yet",
  "社团发布活动总结后将在此展示。": "Recaps will appear here once the club publishes one.",
};

for (const [chinese, english] of Object.entries(chineseToEnglish)) {
  exactMessages[chinese] = { "zh-CN": chinese, "en-US": english };
}

const patternMessages: Array<{
  pattern: RegExp;
  translate: (locale: AppLocale, match: RegExpMatchArray) => string;
}> = [
  {
    pattern: /^批量处理完成：(\d+) 条$/,
    translate: (locale, match) =>
      locale === "zh-CN"
        ? `批量处理完成：${match[1]} 条`
        : `Bulk action completed: ${match[1]} item(s).`,
  },
  {
    pattern: /^报名编号：(.+)$/,
    translate: (locale, match) =>
      locale === "zh-CN" ? `报名编号：${match[1]}` : `Registration ID: ${match[1]}`,
  },
  {
    pattern: /^新报名编号：(.+)$/,
    translate: (locale, match) =>
      locale === "zh-CN" ? `新报名编号：${match[1]}` : `New registration ID: ${match[1]}`,
  },
  {
    pattern: /^确认删除比赛「(.+)」吗？$/,
    translate: (locale, match) =>
      locale === "zh-CN"
        ? `确认删除比赛「${match[1]}」吗？`
        : `Delete competition "${match[1]}"?`,
  },
  {
    pattern: /^确认删除通知《(.+)》吗？$/,
    translate: (locale, match) =>
      locale === "zh-CN"
        ? `确认删除通知《${match[1]}》吗？`
        : `Delete notice "${match[1]}"?`,
  },
  {
    pattern:
      /^确定删除用户“(.+)”吗？这会清理该用户的报名、会话、日志和个人资料数据，且不可恢复。$/,
    translate: (locale, match) =>
      locale === "zh-CN"
        ? `确定删除用户“${match[1]}”吗？这会清理该用户的报名、会话、日志和个人资料数据，且不可恢复。`
        : `Delete user "${match[1]}"? This will permanently remove the user's registrations, sessions, logs, and profile data.`,
  },
  {
    pattern: /^队伍总人数不能超过 (\d+) 人$/,
    translate: (locale, match) =>
      locale === "zh-CN"
        ? `队伍总人数不能超过 ${match[1]} 人`
        : `Total team size cannot exceed ${match[1]} member(s).`,
  },
  {
    pattern: /^亮点 #(\d+)$/,
    translate: (locale, match) =>
      locale === "zh-CN" ? `亮点 #${match[1]}` : `Highlight #${match[1]}`,
  },
  {
    pattern: /^问题 #(\d+)$/,
    translate: (locale, match) =>
      locale === "zh-CN" ? `问题 #${match[1]}` : `Question #${match[1]}`,
  },
  {
    pattern: /^检测到调试环境，敏感动作前必须输入“(.+)”。$/,
    translate: (locale, match) =>
      locale === "zh-CN"
        ? `检测到调试环境，敏感动作前必须输入“${match[1]}”。`
        : `Debug activity detected. Enter "${match[1]}" before performing sensitive actions.`,
  },
  {
    pattern: /^检测到当前环境存在调试行为。请输入“(.+)”以继续执行动作。$/,
    translate: (locale, match) =>
      locale === "zh-CN"
        ? `检测到当前环境存在调试行为。请输入“${match[1]}”以继续执行动作。`
        : `Debug activity detected in the current environment. Enter "${match[1]}" to continue.`,
  },
  {
    pattern: /^已选 (\d+) 条$/,
    translate: (locale, match) =>
      locale === "zh-CN" ? `已选 ${match[1]} 条` : `${match[1]} item(s) selected`,
  },
  {
    pattern: /^请输入“(.+)”后再继续$/,
    translate: (locale, match) =>
      locale === "zh-CN"
        ? `请输入“${match[1]}”后再继续`
        : `Enter "${match[1]}" to continue`,
  },
];

export function normalizeLocale(input?: string | null): AppLocale {
  if (!input) return defaultLocale;
  const value = input.toLowerCase();
  if (value.startsWith("en")) return "en-US";
  return "zh-CN";
}

export function getClientLocale(): AppLocale {
  if (typeof document !== "undefined") {
    const htmlLang = document.documentElement.lang;
    if (htmlLang) return normalizeLocale(htmlLang);
  }

  if (typeof navigator !== "undefined") {
    return normalizeLocale(navigator.language);
  }

  return defaultLocale;
}

export function translateText(
  value: string,
  locale: AppLocale = defaultLocale,
): string {
  const exact = exactMessages[value];
  if (exact) {
    return exact[locale];
  }

  for (const item of patternMessages) {
    const match = value.match(item.pattern);
    if (match) {
      return item.translate(locale, match);
    }
  }

  return value;
}
