import { AdminAnalyticsDataProvider } from "@/components/admin/analytics-dashboard-view";

export default function AnalyticsLayout({ children }: { children: React.ReactNode }) {
  return <AdminAnalyticsDataProvider>{children}</AdminAnalyticsDataProvider>;
}
