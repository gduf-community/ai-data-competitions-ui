import { PageHeader } from "@/components/shared/page-header";
import { MyAwardList } from "@/components/profile/my-award-list";
import { listMyAwards } from "@/lib/data/honors";

export default async function MyAchievementsPage() {
  const awards = await listMyAwards();

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="个人中心"
        title="我的证书"
        description="管理上传的证书，查看已核验的团队成果。审核通过的证书可在荣誉展示中查看，首页展示由管理员另行选择。"
      />
      <MyAwardList awards={awards} />
    </div>
  );
}
