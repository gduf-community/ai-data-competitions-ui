import Link from "next/link";
export default function RetiredAnalyticsPage() {
  return <div className="space-y-4 p-6"><h1 className="text-2xl font-semibold">旧统计入口已退役</h1><p>竞赛分析已改为以单场比赛为单位。旧漏斗、评分与全站月度统计不再作为报名事实。</p><Link className="underline" href="/admin/analytics">前往赛事报名分析</Link></div>;
}
