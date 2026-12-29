import { z } from "zod";
import { HttpRequestError } from "@/lib/http-client";
import { awardBatchPreview, awardRowPreview, importColumnLabels } from "@/lib/official-awards/resolution-contract";

export const importSources = {
  csv: "CSV 文件", xlsx: "XLSX 工作簿", paste: "粘贴名单", manual: "手工录入", reference: "参考附件",
};
export const fileTypes = { csv: ".csv", xlsx: ".xlsx", reference: ".pdf,.docx,.jpeg,.jpg,.png" };
export const defaultColumns = {
  awardTitleRaw: "award_title_raw", levelRaw: "level_raw", awardYear: "award_year", subTrack: "sub_track",
} as const;
type Column = keyof typeof importColumnLabels;
export const previewSchema = z.object({
  sheets: z.array(z.string()).max(20), sheet: z.string().nullable(), columns: z.array(z.string()).max(32),
  columnMapping: z.array(z.object({ column: z.number().int().min(0).max(31), field: z.enum(Object.keys(importColumnLabels) as Column[]) })).max(32),
  total: z.number().int().min(0).max(1000), nextCursor: z.number().int().positive().nullable(),
  rows: z.array(awardRowPreview.pick({ rowNo: true, fields: true, errors: true, warnings: true })).max(100),
  duplicateBatchIds: z.array(z.uuid()),
});
export type ImportPreview = z.infer<typeof previewSchema>;

export function newRecipient() {
  return { officialName: "", studentNo: "", college: "", major: "", grade: "" };
}
export function newManualRow() {
  return {
    awardKind: "", awardTitleRaw: "", levelRaw: "", awardYear: "", subTrack: "", teamName: "", groupKey: "",
    awardDate: "", externalAwardNo: "", recipients: [newRecipient()], advisorNames: [] as string[],
  };
}
export function initialImport(competitionId: string) {
  return {
    competitionId, sourceLabel: "", sourceKind: "csv" as keyof typeof importSources,
    rowLayout: "award_per_row" as "award_per_row" | "member_per_row",
    file: null as File | null, text: "", rows: [newManualRow()],
    encoding: "utf-8", delimiter: ",", sheet: "", hasHeader: true, headerRow: "1",
    mapping: [] as (Column | "")[],
    defaults: { awardKind: "", awardTitleRaw: "", levelRaw: "", levelCode: "", awardYear: "", subTrack: "" },
    conflictRules: {} as Partial<Record<Column, "column" | "default" | "">>,
  };
}
export type ImportForm = ReturnType<typeof initialImport>;

export class ImportInputError extends Error {}

function values(input: Record<string, string>) {
  return Object.fromEntries(Object.entries(input).filter(([, value]) => value.trim())
    .map(([key, value]) => [key, key === "awardYear" ? Number(value) : value]));
}

// 只序列化当前来源的原始输入。服务端预览（包括掩码学号）不能用作下次写入的正文。
export function importRequest(form: ImportForm, discover = false) {
  const { competitionId, sourceLabel, sourceKind, rowLayout, text, file, mapping, defaults } = form;
  if (!competitionId || !sourceLabel.trim()) throw new ImportInputError("请选择赛事并填写来源说明。");
  const metadata: Record<string, unknown> = { competitionId, sourceLabel: sourceLabel.trim(), sourceKind, rowLayout };
  if (sourceKind === "manual") {
    if (!form.rows.length || form.rows.length > 1000) throw new ImportInputError("手工录入每批需要 1 至 1000 行。");
    metadata.rows = form.rows.map(({ recipients, advisorNames, ...fields }, index) => {
      const row = "第 " + (index + 1) + " 行";
      if (!fields.awardKind) throw new ImportInputError(row + "请选择个人奖或团队奖。");
      if (!recipients.length || recipients.some(item => !item.officialName.trim()) || advisorNames.some(name => !name.trim())) {
        throw new ImportInputError(row + "请补全姓名或删除空白成员和老师。");
      }
      const team = rowLayout === "award_per_row" && fields.awardKind === "team";
      if (!team && recipients.length !== 1) throw new ImportInputError(row + "只能包含一人，请拆分行或选择一行一个团队奖。");
      return { ...values(fields), ...(team ? { recipients: recipients.map(values) } : values(recipients[0])), advisorNames };
    });
  } else {
    metadata.hasHeader = form.hasHeader;
    if (form.hasHeader) metadata.headerRow = Number(form.headerRow);
    if (sourceKind === "csv") Object.assign(metadata, { encoding: form.encoding, delimiter: form.delimiter });
    if (sourceKind === "xlsx" && form.sheet) metadata.sheet = form.sheet;
    if (sourceKind === "paste" || sourceKind === "reference") {
      if (!text.trim()) throw new ImportInputError("请粘贴名单或填写附件的人工转录内容。");
      metadata.text = text;
    }
    if (!discover) {
      const fields = mapping.filter(Boolean);
      if (new Set(fields).size !== fields.length) throw new ImportInputError("同一字段只能映射一次，请忽略多余列。");
      if (rowLayout === "member_per_row" && fields.includes("recipients")) throw new ImportInputError("一行一个成员时不能映射成员数组。");
      if (!fields.includes("official_name") && !fields.includes("recipients")) throw new ImportInputError("请指定姓名列或获奖成员列。");
      metadata.columnMapping = mapping.flatMap((field, column) => field ? [{ column, field }] : []);
    }
  }
  if (!discover) {
    metadata.defaults = values({ ...defaults, awardKind: sourceKind === "manual" ? "" : defaults.awardKind });
    const rules: Record<string, string> = {};
    for (const [key, field] of Object.entries(defaultColumns)) {
      const rule = form.conflictRules[field];
      if (rule && defaults[key as keyof typeof defaultColumns] && (sourceKind === "manual" || mapping.includes(field))) rules[field] = rule;
    }
    metadata.conflictRules = rules;
  }
  const serialized = JSON.stringify(metadata);
  const size = new TextEncoder().encode(serialized).length;
  if (sourceKind === "paste" || sourceKind === "manual") {
    if (size > 5 * 1024 * 1024 + 64 * 1024) throw new ImportInputError("正文超出 5 MiB + 64 KiB，请拆分批次。");
    return { json: metadata };
  }
  if (!file?.size) throw new ImportInputError("请选择非空文件。");
  if (file.size > 5 * 1024 * 1024) throw new ImportInputError("文件超过 5 MiB，请拆分后重试。");
  if (!fileTypes[sourceKind].split(",").some(ext => file.name.toLowerCase().endsWith(ext))) {
    throw new ImportInputError("文件类型不符，请选择 " + fileTypes[sourceKind] + " 文件。");
  }
  if (size > 32 * 1024) throw new ImportInputError("转录和导入设置合计超过 32 KiB，请缩短内容或拆分批次。");
  const body = new FormData();
  body.set("metadata", serialized);
  body.set("file", file);
  return { body };
}

export function savedBatchPath(raw: unknown, competitionId: string) {
  const result = awardBatchPreview.pick({ batchId: true, competitionId: true }).parse(raw);
  if (result.competitionId !== competitionId) throw new ImportInputError("服务返回的赛事不一致，请核对赛事和已保存的批次。");
  return "/admin/official-awards/imports/" + result.batchId;
}

const inputMessages: Record<string, string> = {
  INVALID_ENCODING: "无法读取文件，请检查 CSV 编码。", INVALID_CSV: "CSV 引号或分隔符有误，请核对文件。",
  SHEET_REQUIRED: "请指定要导入的工作表。", HEADER_REQUIRED: "找不到表头，请检查表头所在行。",
  DUPLICATE_HEADER: "表头不能留空或重复，请修改文件，或改用无表头映射。",
  MAPPING_REQUIRED: "请先指定列映射。", NAME_COLUMN_REQUIRED: "请指定姓名列或获奖成员列。",
  FILE_TYPE_MISMATCH: "文件类型与内容不符，请重新导出文件。", EMPTY_IMPORT: "没有可导入的数据，请检查表头和内容。",
  UNSAFE_CELL: "请移除公式、链接和错误单元格。", UNSAFE_OFFICE_FILE: "请移除公式、宏、外部链接或嵌入对象。",
  FORMATTED_NUMBER: "工作簿包含格式化数字，请将学号等内容转换为文本。", PARSER_TIMEOUT: "工作簿解析超时，请拆分文件。",
};
const statusMessages: Record<number, string> = {
  400: "导入格式有误，请核对文件和填写内容。", 401: "登录已过期，请在新标签页登录后重试。",
  403: "没有该赛事的导入权限或会话已失效，请核对权限和登录状态。", 409: "本次保存与已有请求冲突，请先核对已保存的批次。",
  413: "超出导入限额，请检查文件大小、工作表、行数和列数后拆分批次。",
  422: "无法解析，请检查来源格式、表头和列映射。", 429: "请求过于频繁，请稍后重试。",
  503: "导入服务暂不可用，请稍后重试。",
};

export function importErrorMessage(error: unknown) {
  if (error instanceof ImportInputError) return error.message;
  if (error instanceof HttpRequestError) {
    const code = z.object({ code: z.string() }).safeParse(error.payload);
    if (code.success && Object.prototype.hasOwnProperty.call(inputMessages, code.data.code)) return inputMessages[code.data.code];
    if (statusMessages[error.status]) return statusMessages[error.status];
  }
  return "暂时无法核实请求结果，输入已保留，请重试原操作。";
}
