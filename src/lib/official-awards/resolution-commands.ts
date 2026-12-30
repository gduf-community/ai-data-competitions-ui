import type { Advisor, AwardBatch, AwardDraft, Candidates, ImportRow, Pointer, Recipient } from "./resolution-contract";

export type Student = Recipient & {
  sourceRecipientIndex: number | null;
  studentNo?: string;
  choice?: "manual" | Pointer;
  verification?: { method: "account" | "student_no"; schoolCode?: string; reason: string };
  snapshot?: Candidates["candidates"][number];
};
export type Teacher = Advisor & { name?: string };

export function membersOf(fields: AwardDraft): Recipient[] {
  if (fields.recipients) return fields.recipients;
  const { officialName, studentNoMasked, college, major, grade } = fields;
  return officialName?.trim() ? [{ officialName, studentNoMasked, college, major, grade }] : [];
}

export function editStudents(row: ImportRow): Student[] {
  const members = membersOf(row.fields);
  if (!members.length) return [{ officialName: "", sourceRecipientIndex: null }];
  const unchanged = JSON.stringify(members) === JSON.stringify(membersOf(row.originalFields ?? row.fields));
  return members.map((member, recipientIndex) => {
    const saved = row.recipientSelections?.find(v => v.recipientIndex === recipientIndex);
    return {
      ...member, sourceRecipientIndex: saved ? saved.sourceRecipientIndex : unchanged ? recipientIndex : null,
      choice: saved ? saved.selectedCandidate ?? "manual" : undefined,
      verification: saved?.verificationMethod ? { method: saved.verificationMethod, reason: "" } : undefined,
    };
  });
}

export function candidateKey(value: Pointer) {
  return [value.registrationId, value.revisionNo, value.memberKind, value.memberPosition].join("/");
}
export function candidatePointer(value: Pointer, historyReason?: string): Pointer {
  const { registrationId, revisionNo, memberKind, memberPosition, historical } = value;
  return { registrationId, revisionNo, memberKind, memberPosition, historical, ...(historical && { historyReason }) };
}

export function rowCommand(row: ImportRow, action: "resolve" | "students" | "ignore", note: string,
  draft: AwardDraft, students: Student[], teachers: Teacher[] | undefined) {
  if (!note.trim()) throw new Error("请填写本次核对说明。");
  const base = { expectedVersion: row.version, note: note.trim() };
  if (action === "ignore") return { ...base, decision: "ignore" };
  if (action === "resolve" && teachers === undefined) throw new Error("请核实指导老师，或明确选择无老师。");
  const sources = new Set<number>();
  const recipients = students.map(({ choice, verification, sourceRecipientIndex, officialName, studentNo }, recipientIndex) => {
    const label = `学生 ${recipientIndex + 1}`;
    if (!officialName.trim() || !choice) throw new Error(`${label} 需要填写姓名并选择报名或人工核实。`);
    if (sourceRecipientIndex !== null) {
      if (sources.has(sourceRecipientIndex)) throw new Error("每个原始学生只能对应一位获奖成员。");
      sources.add(sourceRecipientIndex);
    }
    if (studentNo && /\*|shadow-/i.test(studentNo)) throw new Error(`${label} 请勿填写掩码学号。`);
    const candidate = choice === "manual" ? undefined : choice;
    if (candidate?.historical && !candidate.historyReason?.trim()) throw new Error(`${label} 请重新查询并选择历史报名，填写使用理由。`);
    if (verification && (!verification.reason.trim() || (verification.method === "student_no" && !verification.schoolCode?.trim()))) {
      throw new Error(`${label} 请补充核验依据，使用学号核验时也要填写学校代码。`);
    }
    if (verification?.method === "account" && candidate?.memberKind !== "applicant") throw new Error("仅报名申请人可以用账号核验。");
    return { recipientIndex, sourceRecipientIndex, decision: candidate ? "choose_candidate" : "manual", candidate, verification };
  });
  const { awardKind, groupKey, awardYear, awardDate, teamName, subTrack, awardTitleRaw, levelRaw, levelCode, externalAwardNo } = draft;
  if (awardYear != null && (!Number.isInteger(awardYear) || awardYear < 1950 || awardYear > 2200)) throw new Error("获奖年份应在 1950 至 2200 之间。");
  // 不修改成员字段时沿用服务器的完整数组。覆盖数组时，只有原始位置明确的学号可由 API 保留。
  const saved = editStudents(row);
  const replaceMembers = saved.length !== students.length || students.some((student, i) =>
    (["officialName", "school", "college", "major", "grade", "studentNo", "sourceRecipientIndex", "studentNoMasked"] as const)
      .some(key => student[key] !== saved[i][key]));
  if (replaceMembers && students.some(v => v.sourceRecipientIndex === null && v.studentNoMasked && v.studentNo === undefined)) {
    throw new Error("修改成员后，请重新输入新增学生的完整学号，或明确清空其已存学号。");
  }
  const fields = {
    awardKind, groupKey, awardYear, awardDate, teamName, subTrack, awardTitleRaw, levelRaw, levelCode, externalAwardNo,
    recipients: replaceMembers ? students.map(({ officialName, school, college, major, grade, studentNo }) =>
      ({ officialName: officialName.trim(), school, college, major, grade, studentNo })) : undefined,
    // 明确只保存学生时重置原有老师决议，不能无意将整行置为 ready。
    ...(action === "students" && { advisorNames: row.fields.advisorNames ?? [] }),
  };
  const advisors = action === "students" ? undefined : teachers?.map(teacher => {
    const { decision, sourceAdvisorIndex } = teacher;
    if (decision === "manual") {
      if (!teacher.displayName.trim()) throw new Error("请填写每位指导老师的姓名。");
      return { decision, sourceAdvisorIndex, displayName: teacher.displayName.trim(), college: teacher.college, major: teacher.major };
    }
    const candidate = teacher.candidate;
    const linked = recipients.find(v => v.candidate?.registrationId === candidate.registrationId
      && v.candidate.revisionNo === candidate.revisionNo && v.candidate.historical === candidate.historical);
    if (!linked) throw new Error("老师必须与已选学生来自同一报名版本，请重新核实。");
    return { decision, sourceAdvisorIndex, candidate: candidatePointer(candidate, linked.candidate?.historyReason) };
  });
  return { ...base, decision: "resolve", fields, recipients, advisors };
}

const commonFields = ["awardYear", "awardDate", "subTrack", "teamName", "awardTitleRaw", "levelRaw", "levelCode", "externalAwardNo", "awardKind"] as const;

export function reviewAwards(batch: AwardBatch, selectedRowIds: string[], independentReason?: string) {
  const selected = new Set(selectedRowIds);
  const groups = new Map<string, ImportRow[]>();
  const byGroup = batch.rowLayout === "member_per_row";
  for (const row of batch.rows) {
    if (!selected.has(row.rowId)) continue;
    if (row.rowStatus !== "ready") throw new Error(`第 ${row.rowNo} 行尚未核实，暂不能确认。`);
    const key = byGroup ? row.groupKey : row.rowId;
    if (!key?.trim()) throw new Error(`第 ${row.rowNo} 行需要手工填写组号。`);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(row);
    selected.delete(row.rowId);
  }
  if (selected.size || !groups.size || new Set(selectedRowIds).size !== selectedRowIds.length) throw new Error("请重新勾选当前批次的待确认行。");
  let memberCount = 0, advisorCount = 0;
  const grouping = Array.from(groups, ([key, rows]) => {
    const fields = rows[0].fields;
    const label = byGroup ? `组号 ${key}` : `第 ${rows[0].rowNo} 行`;
    if (byGroup && batch.rows.some(row => row.rowStatus !== "ignored" && row.groupKey === key && !rows.includes(row))) {
      throw new Error(`${label} 需要一次确认同组全部有效行。请核对筛选外的行。`);
    }
    if (rows.some(row => commonFields.some(k => (row.fields[k] ?? null) !== (fields[k] ?? null)))) {
      throw new Error(`${label} 的奖项字段不一致，请核对类型、名称、编号、等级、日期、赛道和团队。`);
    }
    const kind = fields.awardKind;
    if (!kind || (!fields.levelRaw?.trim() && !fields.awardTitleRaw?.trim() && (!fields.levelCode || fields.levelCode === "unclassified"))) {
      throw new Error(`${label} 请先核实奖项类型和名称或等级。`);
    }
    const n = rows.reduce((count, row) => count + membersOf(row.fields).length, 0);
    if (!n || n > 100 || (kind === "individual" && n !== 1)) throw new Error(`${label} 个人奖须恰好 1 人，团队奖最多 100 人。`);
    const students = new Set<string>(), teachers = new Set<string>();
    const revisions = new Map<string, number>();
    let manualTeachers = 0;
    for (const row of rows) {
      if (!row.advisorSelections) throw new Error("缺少老师核实结果，请重新加载批次。");
      for (const { selectedCandidate: candidate } of row.recipientSelections ?? []) {
        if (!candidate) continue;
        if (students.has(candidateKey(candidate))) throw new Error(`${label} 重复选择了同一位报名学生。`);
        students.add(candidateKey(candidate));
        const previous = revisions.get(candidate.registrationId);
        if (previous && previous !== candidate.revisionNo) throw new Error(`${label} 同一报名不能混用不同版本。`);
        revisions.set(candidate.registrationId, candidate.revisionNo);
      }
      for (const teacher of row.advisorSelections) {
        if (teacher.decision === "manual") manualTeachers++;
        else {
          const { registrationId, revisionNo, memberPosition } = teacher.candidate;
          teachers.add([registrationId, revisionNo, memberPosition].join("/"));
        }
      }
    }
    const teacherCount = teachers.size + manualTeachers;
    if (teacherCount > 20) throw new Error(`${label} 每项最多 20 位指导老师。`);
    memberCount += n;
    advisorCount += teacherCount;
    return { kind, rowIds: rows.map(row => row.rowId), levelRaw: fields.levelRaw ?? null };
  });
  return {
    memberCount, advisorCount,
    body: { expectedBatchVersion: batch.version, selectedRowIds, grouping, independentReason: independentReason?.trim() || undefined },
  };
}
