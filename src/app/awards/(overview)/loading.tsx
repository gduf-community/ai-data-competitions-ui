import { LoadingStatus } from "@/components/shared/euler-bridge-loader";
import { PageMain } from "@/components/shared/page-header";

export default function AwardsLoading() {
  return <PageMain><LoadingStatus>正在加载荣誉数据…</LoadingStatus></PageMain>;
}
