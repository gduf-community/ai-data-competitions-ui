import { AwardReport } from "@/components/admin/official-awards/report-view";
import { getWebSession } from "@/lib/web-session";

export default async function MyOfficialAwardsPage() {
  const session = await getWebSession();
  if (!session) return null; // 个人工作台布局处理登录跳转。
  return <AwardReport target={{ kind: "me" }} ownerId={session.user.id} />;
}
