import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/select";
import { type ImportForm, newManualRow, newRecipient } from "@/lib/official-awards/import-form";

type Rows = ImportForm["rows"];

export function ImportManualRows({ rows, layout, onChange }: {
  rows: Rows; layout: ImportForm["rowLayout"]; onChange: (rows: Rows) => void;
}) {
  return (
    <div className="space-y-4">
      {rows.map((row, index) => {
        const update = (patch: Partial<Rows[number]>) => onChange(rows.map((item, i) => i === index ? { ...item, ...patch } : item));
        const team = row.awardKind === "team" && layout === "award_per_row";
        return (
          <fieldset key={index} className="min-w-0 space-y-3 rounded-lg border p-3">
            <legend className="px-1 font-medium">第 {index + 1} 行</legend>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <label>奖项类型
                <NativeSelect required value={row.awardKind} onChange={e => update({ awardKind: e.target.value })}>
                  <option value="">请选择</option><option value="individual">个人奖</option><option value="team">团队奖</option>
                </NativeSelect>
              </label>
              {([
                ["awardTitleRaw", "奖项名称", 255], ["levelRaw", "等级原文", 160], ["subTrack", "赛道", 120],
                ["teamName", "团队名称", 255], ["groupKey", "组号", 160], ["externalAwardNo", "官方编号", 128],
              ] as const).map(([key, label, max]) => (
                <label key={key}>{label}<Input value={row[key]} maxLength={max} onChange={e => update({ [key]: e.target.value })} /></label>
              ))}
              <label>获奖年份<Input type="number" min={1950} max={2200} value={row.awardYear} onChange={e => update({ awardYear: e.target.value })} /></label>
              <label>获奖日期<Input type="date" min="1950-01-01" max="2200-12-31" value={row.awardDate} onChange={e => update({ awardDate: e.target.value })} /></label>
            </div>
            {!team && row.recipients.length > 1 && <p role="alert" className="text-destructive">每行只能有一人。请拆分成员或改用一行一个团队奖。</p>}
            {row.recipients.map((member, position) => (
              <fieldset key={position} className="min-w-0 border-t pt-2">
                <legend className="pr-2 font-medium">获奖成员 {position + 1}</legend>
                <div className="grid items-end gap-2 sm:grid-cols-3">
                  {([
                    ["officialName", "姓名", 100], ["studentNo", "学号", 64], ["college", "学院", 120],
                    ["major", "专业", 120], ["grade", "年级", 64],
                  ] as const).map(([key, label, max]) => (
                    <label key={key}>{label}
                      <Input value={member[key]} required={key === "officialName"} maxLength={max} onChange={e => update({
                        recipients: row.recipients.map((item, i) => i === position ? { ...item, [key]: e.target.value } : item),
                      })} />
                    </label>
                  ))}
                  {row.recipients.length > 1 && <Button type="button" variant="outline" aria-label={"移除成员 " + (position + 1)}
                    onClick={() => update({ recipients: row.recipients.filter((_, i) => i !== position) })}>移除成员</Button>}
                </div>
              </fieldset>
            ))}
            {row.advisorNames.map((name, position) => (
              <div key={position} className="flex items-end gap-2">
                <label className="min-w-0 flex-1">指导老师 {position + 1}
                  <Input required value={name} maxLength={100}
                    onChange={e => update({ advisorNames: row.advisorNames.map((item, i) => i === position ? e.target.value : item) })} />
                </label>
                <Button type="button" variant="outline" aria-label={"移除老师 " + (position + 1)}
                  onClick={() => update({ advisorNames: row.advisorNames.filter((_, i) => i !== position) })}>移除老师</Button>
              </div>
            ))}
            <div className="flex flex-wrap gap-2">
              {team && <Button type="button" variant="outline" disabled={row.recipients.length >= 100}
                onClick={() => update({ recipients: [...row.recipients, newRecipient()] })}>添加成员</Button>}
              <Button type="button" variant="outline" disabled={row.advisorNames.length >= 20}
                onClick={() => update({ advisorNames: [...row.advisorNames, ""] })}>添加指导老师</Button>
              {rows.length > 1 && <Button type="button" variant="ghost" aria-label={"删除第 " + (index + 1) + " 行"}
                onClick={() => onChange(rows.filter((_, i) => i !== index))}>删除此行</Button>}
            </div>
          </fieldset>
        );
      })}
      <Button type="button" variant="outline" disabled={rows.length >= 1000}
        onClick={() => onChange([...rows, newManualRow()])}>新增一行</Button>
    </div>
  );
}
