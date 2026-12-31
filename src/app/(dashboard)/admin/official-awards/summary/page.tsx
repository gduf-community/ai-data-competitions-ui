import { AdminAwardReport } from "@/components/admin/official-awards/report-admin";

export default function OfficialAwardsSummaryPage() {
  return <AdminAwardReport target={{ kind: "summary" }} />;
}
