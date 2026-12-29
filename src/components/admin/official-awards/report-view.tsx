"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo, useState, useTransition } from "react";

import { ReportExport } from "@/components/admin/official-awards/report-export";
import { EmptyState } from "@/components/shared/empty-state";
import { LoadingStatus } from "@/components/shared/euler-bridge-loader";
import { ListPagination } from "@/components/shared/list-pagination";
import { PageHeader } from "@/components/shared/page-header";
import { StatsSummary } from "@/components/shared/stats-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { usePortalSession } from "@/contexts/portal-session";
import { useJSONResource } from "@/hooks/use-json-resource";
import { AWARD_LEVEL_CODES, AWARD_LEVEL_LABEL } from "@/lib/contracts/official-awards";
import {
  groupHref, mePath, parseAwardReport, parseReportQuery, reportDimensions, reportSearch, summaryPath,
  type ReportDetails, type ReportQuery, type ReportSummary, type ReportTarget,
} from "@/lib/official-awards/report-query";

const metrics = [
  ["awardCount", "奖项数"], ["memberCount", "获奖人次"],
  ["verifiedPersonCount", "已核实去重人数"], ["unverifiedMemberCount", "未知身份人次"],
] as const;

type Competition = { id: string; title: string };

export function AwardReport({ ownerId, target, competitions = [] }: {
  ownerId: string; target: ReportTarget; competitions?: Competition[];
}) {
  const { user, status } = usePortalSession();
  const search = useSearchParams().toString();
  const query = useMemo(() => parseReportQuery(target.kind, search), [target.kind, search]);
  const path = target.kind === "me" ? mePath : target.kind === "summary" ? summaryPath : "/admin/official-awards/persons/" + target.personId;
  if (status === "loading") return <LoadingStatus>正在确认身份…</LoadingStatus>;
  if (status === "error" || user?.id !== ownerId) {
    return <p role="alert">无法确认当前账号，请<a className="underline" href={path}>重新加载</a>。</p>;
  }
  const ids = user.capabilities?.officialAwardsCompetitionIds;
  if (target.kind !== "me" && (user.capabilities?.canReadOfficialAwards !== true || (ids !== null && (!Array.isArray(ids) || !ids.length)))) {
    return <p role="alert">你没有查看官方获奖数据的权限。</p>;
  }
  const allowed = ids ? competitions.filter(item => ids.includes(item.id)) : competitions;
  if (!query || (target.kind !== "me" && query.competitionId && !allowed.some(item => item.id === query.competitionId))) {
    return <p role="alert">筛选参数无效或赛事超出授权范围。<Link className="underline" href={path}>重置筛选</Link></p>;
  }
  return <ReportContent key={JSON.stringify([ownerId, path, search, ids])}
    path={path} target={target} query={query} competitions={allowed} />;
}

function ReportContent({ path, target, query, competitions }: {
  path: string; target: ReportTarget; query: ReportQuery; competitions: Competition[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [dirty, setDirty] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const parse = useCallback((raw: unknown) => parseAwardReport(raw, target, query), [target, query]);
  const { data, loading, error, reload } = useJSONResource("/api" + path + reportSearch(query), parse);
  const personal = target.kind === "me";
  const summary = target.kind === "summary";
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const pageHref = (page: number) => path + reportSearch({ ...query, page });
  const personSummary = summaryPath + reportSearch({ ...query, dimension: "person", page: 1 });
  const titleCounts = new Map<string, number>();
  for (const { title } of competitions) titleCounts.set(title, (titleCounts.get(title) ?? 0) + 1);

  return <div className="min-w-0 space-y-4 sm:space-y-6">
    <PageHeader
      title={personal ? "我的官方获奖" : summary ? "跨赛事获奖汇总" : "个人获奖档案"}
      description={personal ? "仅展示与当前账号绑定、已核实的官方获奖记录。" : summary
        ? "仅统计授权赛事中已确认且未撤销的奖项。团队奖计一项，指导老师不计入学生人数。"
        : "仅展示此人在授权赛事中的记录。姓名、学院、专业和年级均按获奖时的记录显示。"}
      actions={!personal && <Button variant="outline" asChild>
        <Link href={summary ? "/admin/official-awards" : personSummary}>{summary ? "返回赛事列表" : "返回个人汇总"}</Link>
      </Button>}
    />
    {summary && <nav aria-label="汇总维度" className="flex flex-wrap gap-2">
      {Object.entries(reportDimensions).map(([dimension, label]) => {
        const active = query.dimension === dimension;
        return <Button key={dimension} asChild variant={active ? "default" : "outline"}>
          <Link href={path + reportSearch({ ...query, page: 1, dimension: dimension as ReportQuery["dimension"] })}
            aria-current={active ? "page" : undefined} scroll={false}>{label}</Link>
        </Button>;
      })}
    </nav>}
    <form className="space-y-3 rounded-xl border bg-card p-4 text-sm" aria-label="筛选获奖记录" aria-busy={pending}
      onChange={() => { setDirty(true); setInvalid(false); }}
      onSubmit={event => {
        event.preventDefault();
        const params = new URLSearchParams();
        if (query.dimension) params.set("dimension", query.dimension);
        if (query.pageSize !== 50) params.set("pageSize", String(query.pageSize));
        for (const [key, value] of new FormData(event.currentTarget)) {
          if (typeof value === "string" && value.trim()) params.set(key, value.trim());
        }
        const next = parseReportQuery(target.kind, params.toString());
        if (!next) { setInvalid(true); return; }
        if (reportSearch(next) === reportSearch(query)) {
          setDirty(false);
          reload();
        } else startTransition(() => router.push(path + reportSearch(next), { scroll: false }));
      }}>
      {personal && query.competitionId && <div className="flex flex-wrap gap-2">
        <input type="hidden" name="competitionId" value={query.competitionId} />
        已限定单场赛事
        <Link className="underline" href={path + reportSearch({ ...query, competitionId: undefined, page: 1 })}>查看全部赛事</Link>
      </div>}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4 [&_label]:min-w-0 [&_label]:space-y-1">
        {!personal && <label>赛事
          <NativeSelect name="competitionId" defaultValue={query.competitionId ?? ""}>
            <option value="">全部授权赛事</option>
            {competitions.map(item => <option key={item.id} value={item.id}>
              {item.title}{(titleCounts.get(item.title) ?? 0) > 1 && ` · ${item.id}`}
            </option>)}
          </NativeSelect>
        </label>}
        <label>赛道<Input name="subTrack" maxLength={120} placeholder="全部赛道" defaultValue={query.subTrack} /></label>
        <label>奖项等级
          <NativeSelect name="levelCode" defaultValue={query.levelCode ?? ""}>
            <option value="">全部等级</option>
            {AWARD_LEVEL_CODES.map(code => <option key={code} value={code}>{AWARD_LEVEL_LABEL[code]}</option>)}
          </NativeSelect>
        </label>
        <label>获奖年份<Input name="awardYear" type="number" min={1950} max={2200} placeholder="全部年份" defaultValue={query.awardYear} /></label>
        {(["college", "major", "grade"] as const).map(field => <label key={field}>{reportDimensions[field]}
          <Input name={field} list="unknown-filter" maxLength={field === "grade" ? 64 : 120}
            defaultValue={query[field]} placeholder={`全部${reportDimensions[field]}`} />
        </label>)}
        <label>关键词<Input name="q" type="search" maxLength={100} defaultValue={query.q} placeholder="姓名、奖项或赛事" /></label>
      </div>
      <datalist id="unknown-filter"><option value="unknown">未知</option></datalist>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" disabled={pending} loading={pending}>应用筛选</Button>
        <Button type="button" variant="outline" disabled={pending} onClick={event => {
          event.currentTarget.form?.reset();
          setDirty(false);
          setInvalid(false);
          router.push(path + reportSearch({ page: 1, pageSize: query.pageSize, dimension: query.dimension }), { scroll: false });
        }}>重置筛选</Button>
        <span className="text-xs text-muted-foreground">学院、专业或年级填入 unknown 可单独查看未知分组。</span>
      </div>
      {invalid ? <p role="alert">筛选条件无效，请检查获奖年份是否为 1950 至 2200 之间的四位数字。</p>
        : dirty && <p role="status">筛选有改动，请应用后查看新结果。</p>}
    </form>
    {loading || pending ? <LoadingStatus>正在加载获奖数据…</LoadingStatus>
      : error || !data ? <p role="alert">{error || "无法加载获奖数据。"} <Button variant="outline" onClick={reload}>重试</Button></p>
      : <>
        <StatsSummary title="当前筛选总计" items={metrics.map(([key, label]) => ({ label, value: data.totals[key] }))} />
        {summary && <p className="text-sm leading-6 text-muted-foreground">
          跨学院、跨专业的团队奖在每个参与分组各计一次，分组奖项数不能相加作为总数。个人按已核实身份去重，未知身份仅计人次。
        </p>}
        {target.kind !== "person" && !dirty && data.total > 0 && <ReportExport data={data} query={query} reload={reload} />}
        {summary && query.competitionId && <Link className="block text-sm underline"
          href={"/admin/official-awards/competitions/" + query.competitionId}>查看该赛事获奖名单</Link>}
        {data.page > pages ? <EmptyState title="当前页已超出范围" action={<Link className="underline" href={pageHref(1)}>回到第一页</Link>} />
          : data.total === 0 ? <EmptyState title="暂无获奖记录" description={personal
            ? "当前筛选下没有与此账号绑定的已核实记录。" : "请调整筛选，或确认授权赛事中已有正式获奖名单。"} />
          : <>
            {"dimension" in data ? <ReportGroups data={data} query={query} /> : <ReportRows data={data} personal={personal} query={query} />}
            <ListPagination label="获奖数据分页" totalLabel={`共 ${data.total} ${summary ? "组" : "条记录"}`}
              page={data.page} pages={pages} href={pageHref} />
          </>}
      </>}
  </div>;
}

export function ReportGroups({ data, query }: { data: ReportSummary; query: ReportQuery }) {
  const title = data.dimension === "major" ? "学院 / 专业" : reportDimensions[data.dimension];
  return <Table containerClassName="rounded-xl border" containerProps={{ tabIndex: 0, role: "region", "aria-label": "分组数据，可横向滚动" }}
    aria-label={title + "获奖汇总"} className="min-w-[36rem] tabular-nums">
    <TableHeader><TableRow>
      <TableHead scope="col">{title}</TableHead>
      {metrics.map(([key, label]) => <TableHead scope="col" className="text-right" key={key}>{key === "awardCount" ? "参与奖项数" : label}</TableHead>)}
    </TableRow></TableHeader>
    <TableBody>{data.items.map(row => {
      const href = groupHref(query, row);
      const person = data.dimension === "person";
      return <TableRow key={JSON.stringify(row.key)}>
        <TableHead scope="row" className="max-w-80 min-w-36 py-3 whitespace-normal wrap-anywhere">
          {href ? <Link href={href} prefetch={false} className="underline underline-offset-4">{row.label}
            {person && <span className="block text-xs font-normal text-muted-foreground">身份 ID · {row.key[0]}</span>}
          </Link> : person ? "未知身份" : row.label}
        </TableHead>
        {metrics.map(([key]) => <TableCell key={key} className="text-right">{row[key]}</TableCell>)}
      </TableRow>;
    })}</TableBody>
  </Table>;
}

export function ReportRows({ data, personal, query }: { data: ReportDetails; personal: boolean; query: ReportQuery }) {
  return <ul aria-label="获奖记录" className="divide-y rounded-xl border bg-card text-sm">
    {data.items.map(row => <li key={row.memberId} className="space-y-2 p-4 wrap-anywhere">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold">{row.competitionTitle}</h2>
        <span>{row.awardYear ? `${row.awardYear} 年` : "年份未知"}{row.awardDate && ` · ${row.awardDate}`}</span>
      </div>
      <p>{[row.awardTitle, AWARD_LEVEL_LABEL[row.levelCode], row.subTrack, row.awardKind === "team" ? "团队奖" : "个人奖", row.teamName].filter(Boolean).join(" · ")}</p>
      <p className="text-muted-foreground">{row.displayName} · {row.college ?? "学院未知"} / {row.major ?? "专业未知"} / {row.grade ?? "年级未知"}</p>
      {!personal && <Link className="underline" prefetch={false}
        href={`/admin/official-awards/competitions/${row.competitionId}?q=${row.awardId}`}>查看来源奖项</Link>}
      {personal && !query.competitionId && <Link className="underline"
        href={mePath + reportSearch({ ...query, competitionId: row.competitionId, page: 1 })}>只看该赛事</Link>}
    </li>)}
  </ul>;
}
