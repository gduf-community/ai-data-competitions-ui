import type { ParticipationBasis, ParticipationPair, TrendObservation } from "./analytics-types";

export const participationTabs = ["overview", "trend", "distribution", "participants"] as const;
export type ParticipationTab = typeof participationTabs[number];
export const participationBasisLabels: Record<ParticipationBasis, string> = {
  "current-effective": "当前有效（已提交 / 已通过）", "ever-submitted": "累计曾提交", approved: "当前审核通过", record: "指定报名状态",
};
const sharedKeys = ["countingBasis", "registrationStatus", "from", "to", "snapshotToken", "episodeId", "windowVersion"];
const listKeys = ["q", "category", "year", "competitionStatus", "page", "pageSize", "sort"];
export function participationQuery(input: URLSearchParams, list = false) {
  const result = new URLSearchParams();
  for (const key of [...sharedKeys, ...(list ? listKeys : [])]) {
    const value = input.get(key)?.trim();
    if (value) result.set(key, value);
  }
  if (!Object.prototype.hasOwnProperty.call(participationBasisLabels, result.get("countingBasis") ?? "")) result.set("countingBasis", "current-effective");
  return result;
}
export function participationTab(value: string | null): ParticipationTab {
  return participationTabs.includes(value as ParticipationTab) ? value as ParticipationTab : "overview";
}
export function analyticsErrorMessage(status?: number) {
  if (status === 400) return "筛选条件无效，请检查日期、状态或赛事范围。";
  if (status === 401) return "会话已失效，请重新登录。";
  if (status === 403) return "当前授权不能读取这些数据，旧结果已清除。";
  if (status === 404) return "没有找到该比赛。";
  if (status === 409) return "统计快照已变化，请刷新图表后重新下钻。";
  if (status === 413) return "请求超过允许的结果或资源上限，请缩小范围。";
  if (status === 429) return "请求过于频繁，请稍后重试。";
  if (status === 503) return "统计服务暂不可用，请稍后重试；这不表示报名人数为零。";
  return "读取失败或请求超时，请重试。";
}
export function analyticsNumber(value: number | null | undefined) { return value == null ? "未知" : value.toLocaleString("zh-CN"); }
export function analyticsRate(value: number | null | undefined) { return value == null ? "不适用" : `${(value * 100).toFixed(1)}%`; }
export function analyticsDateInput(value: string | null) {
  if (!value || !Number.isFinite(Date.parse(value))) return "";
  return new Date(Date.parse(value) + 8 * 3_600_000).toISOString().slice(0, 16);
}
export function analyticsDuration(start: string | null, end: string | null) {
  if (!start || !end) return "周期未知";
  const hours = (Date.parse(end) - Date.parse(start)) / 3_600_000;
  return Number.isFinite(hours) && hours > 0 ? (hours >= 24 ? (hours / 24).toLocaleString("zh-CN", { maximumFractionDigits: 1 }) + " 天" : hours.toLocaleString("zh-CN", { maximumFractionDigits: 1 }) + " 小时") : "周期不适用";
}
export const registrationLabels: Record<string, string> = { draft: "草稿", submitted: "已提交", approved: "已通过", rejected: "已驳回", withdrawn: "已撤回", cancelled: "已取消" };
export function analyticsDate(value: string | null | undefined) {
  if (!value) return "未知";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "未知" : date.toLocaleString("zh-CN", { timeZone: "Asia/Shanghai", hour12: false });
}

export function trendObservation(item: TrendObservation) {
  if (item.status === "unavailable") return "不可计算";
  if (item.status === "incomplete") return item.value == null ? "观察未完成" : "观察未完成，已观察 " + item.value + " 人";
  return item.value == null ? "未知" : item.value + " 人";
}

export function participantDrilldown(query: URLSearchParams, filter: Record<string, string>, token: string) {
  const target = participationQuery(query);
  for (const key of ["countingBasis", "grade", "major", "college", "firstFrom", "firstTo", "registrationStatus", "populationGroup"]) {
    if (typeof filter[key] === "string" && filter[key]) target.set(key, filter[key]);
  }
  target.set("tab", "participants");
  target.set("snapshotToken", token);
  return "?" + target;
}

export function groupLabel(value?: string | null) {
  return !value || value === "unknown" ? "未知" : value;
}

export function rosterQuery(input: URLSearchParams) {
  const query = participationQuery(input);
  for (const key of ["grade", "major", "college", "firstFrom", "firstTo", "populationGroup"]) {
    const value = input.get(key);
    if (value) query.set(key, value);
  }
  return query;
}

export function competitionSelection(input: Pick<URLSearchParams, "get">, max: number) {
  const ids = input.get("ids")?.split(",").filter(Boolean) ?? [];
  const query = new URLSearchParams();
  const basis = input.get("countingBasis");
  query.set("countingBasis", basis === "approved" || basis === "ever-submitted" ? basis : "current-effective");
  if (ids.length) query.set("ids", ids.join(","));
  const invalidId = ids.some(id => !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id));
  const error = invalidId ? "赛事标识无效。" : ids.length > max ? "最多选择 " + max + " 场比赛。" :
    new Set(ids.map(id => id.toLowerCase())).size !== ids.length ? "已选择重复赛事。" : null;
  return { ids, query, error, ready: !error && ids.length >= 2 };
}

export function pairKey(left: string, right: string) {
  return left < right ? left + ":" + right : right + ":" + left;
}
export function visibleNetworkPairs(pairs: ParticipationPair[], threshold: number) {
  return pairs.filter(pair => pair.leftId !== pair.rightId && pair.intersection >= threshold);
}
