export type NoticeOperatorKind = "user" | "system" | "unknown";

export interface NoticeLastOperator {
  id: string | null;
  name: string;
  kind?: NoticeOperatorKind;
}

export function formatNoticeLastOperator(
  operator: NoticeLastOperator | null | undefined,
): string {
  if (!operator) return "未知";
  if (operator.kind === "system") return "系统";
  if (operator.kind === "unknown") return "未知";
  const name = typeof operator.name === "string" ? operator.name.trim() : "";
  return name || "未知";
}
